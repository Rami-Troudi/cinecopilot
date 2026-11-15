import { ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, type FundingRun } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import { analysisSchema, type FundingAnalysis, type FundingEngineEvaluation } from './funding-contract';
import { mapFundingProject, type EligibilityProfile } from './funding-project';

export const maxAttempts = 3;
export const maxEvidenceAge = 24 * 60 * 60_000;
const leaseMs = 45_000;
const maxActive = 16;
const jobFields = {
  id: true, projectId: true, status: true, attempts: true, engineRunId: true, errorCode: true,
  diagnostics: true, createdAt: true, startedAt: true, completedAt: true,
} satisfies Prisma.FundingRunSelect;
const callInclude = {
  call: { include: { program: true } },
  run: { select: { diagnostics: true } },
} satisfies Prisma.FundingEvaluationInclude;
type StoredEvaluation = Prisma.FundingEvaluationGetPayload<{ include: typeof callInclude }>;
const label = (value: unknown) => typeof value === 'string' && value.trim() ? value : null;
const json = (value: object) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonObject;
export type FundingJobInput = ReturnType<typeof mapFundingProject> & {
  reuseRunId?: string;
  archive?: { capturedAt: string; sourceAuditSha256: string; scenario: 'ORIGINAL' | 'HYPOTHETICAL_ANSWERS' };
};

async function loadEvidence(db: Prisma.TransactionClient, projectId: string, id: string, now = Date.now()) {
  const run = await db.fundingRun.findFirst({
    where: { id, projectId },
    select: { status: true, engineRunId: true, diagnostics: true,
      documents: { select: { snapshot: true } }, evaluations: { select: { snapshot: true } } },
  });
  if (!run) throw new NotFoundException('funding_source_run_not_found');
  const metadata = run.diagnostics as { analysisStatus?: string; demo?: boolean; warnings?: string[] } | null;
  if (!['COMPLETED', 'PARTIAL_SUCCESS'].includes(run.status) || !run.evaluations.length || !metadata) {
    throw new ConflictException('funding_evidence_unavailable');
  }
  const program = (snapshot: Prisma.JsonValue) => (snapshot as { program?: unknown } | null)?.program;
  const analysis = analysisSchema.safeParse({
    mode: 'ANALYZE', runId: run.engineRunId, status: metadata.analysisStatus, demo: metadata.demo,
    documents: run.documents.map(({ snapshot }) => snapshot),
    results: run.evaluations.map(({ snapshot }) => program(snapshot)),
    warnings: (metadata.warnings ?? []).map((code) => ({ code })),
  });
  if (!analysis.success) throw new ConflictException('funding_evidence_unavailable');
  const collected = analysis.data.documents.filter(({ status }) => status === 'COLLECTED');
  if (!collected.length || collected.some(({ retrievedAt }) => {
    const retrieved = Date.parse(retrievedAt ?? '');
    return !Number.isFinite(retrieved) || retrieved > now || now - retrieved >= maxEvidenceAge;
  })) throw new ConflictException('funding_evidence_stale');
  return analysis.data;
}

function publicEvaluation(projectId: string, row: StoredEvaluation) {
  const { call, snapshot } = row;
  const archived = snapshot as unknown as {
    evaluation: FundingEngineEvaluation['evaluations'][number];
    program: FundingAnalysis['results'][number];
    name: string;
    officialUrl?: string;
  };
  const archive = (row.run.diagnostics as { archive?: FundingJobInput['archive'] } | null)?.archive;
  return {
    ...archived.evaluation,
    ...(archive ? { archive: { capturedAt: archive.capturedAt, scenario: archive.scenario } } : {}),
    id: row.id, projectId, runId: row.runId, callId: row.callId,
    eligibility: row.eligibility, callStatus: row.callStatus, score: row.score, evaluatedAt: row.evaluatedAt,
    demo: call.program.demo, cycle: call.cycle,
    program: {
      id: call.program.programKey, name: archived.name, organization: archived.program.registeredOrganization,
      officialUrl: archived.program.officialProgramUrl ?? archived.officialUrl ?? null, sourceQuality: archived.program.sourceQuality,
    },
    evidence: archived.program.evidence,
  };
}

@Injectable()
export class FundingStore {
  constructor(private readonly prisma: PrismaService) {}

  async enqueue(projectId: string, idempotencyKey?: string, eligibilityProfile?: EligibilityProfile, reuseRunId?: string) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const prior = idempotencyKey ? await tx.fundingRun.findUnique({
            where: { projectId_idempotencyKey: { projectId, idempotencyKey } }, select: jobFields,
          }) : null;
          if (prior) return prior;
          const active = await tx.fundingRun.findUnique({ where: { activeProjectId: projectId }, select: jobFields });
          if (active) {
            if (idempotencyKey) throw new ConflictException({ error: 'funding_run_already_active', runId: active.id });
            return active;
          }
          const project = await tx.filmProject.findUnique({ where: { id: projectId } });
          if (!project) throw new NotFoundException('funding_project_not_found');
          if (reuseRunId) await loadEvidence(tx, projectId, reuseRunId);
          const count = await tx.fundingRun.count({ where: { activeProjectId: { not: null } } });
          if (count >= maxActive) throw new ServiceUnavailableException('funding_queue_full');
          return tx.fundingRun.create({
            data: { projectId, activeProjectId: projectId, idempotencyKey, availableAt: new Date(),
              input: json({ ...mapFundingProject(project, eligibilityProfile), reuseRunId }),
              ...(reuseRunId ? { diagnostics: { reuseRunId } } : {}) }, select: jobFields,
          });
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) ||
            !['P2002', 'P2034', 'P1008', 'P2028'].includes(error.code)) throw error;
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 30 * (attempt + 1)));
      }
    }
    throw new ServiceUnavailableException('funding_queue_busy');
  }

  reusableAnalysis(projectId: string, runId: string) {
    return loadEvidence(this.prisma, projectId, runId);
  }

  async job(projectId: string, id: string) {
    const job = await this.prisma.fundingRun.findFirst({ where: { id, projectId }, select: jobFields });
    if (!job) throw new NotFoundException('funding_run_not_found');
    return job;
  }

  async list(projectId: string, callId?: string) {
    const project = await this.prisma.filmProject.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) throw new NotFoundException('funding_project_not_found');
    const items = await this.prisma.fundingEvaluation.findMany({
      where: { run: { projectId }, callId },
      ...(callId ? {} : { distinct: ['callId'] }),
      take: 100, include: callInclude,
      orderBy: [{ evaluatedAt: 'desc' }, { id: 'desc' }],
    });
    return items.map((row) => publicEvaluation(projectId, row));
  }

  async detail(projectId: string, id: string) {
    const row = await this.prisma.fundingEvaluation.findFirst({ where: { id, run: { projectId } }, include: callInclude });
    if (!row) throw new NotFoundException('funding_evaluation_not_found');
    const documents = await this.prisma.fundingDocument.findMany({
      where: { runId: row.runId, programKey: row.call.program.programKey }, select: { snapshot: true },
    });
    return { ...publicEvaluation(projectId, row), documents: documents.map(({ snapshot }) => snapshot) };
  }

  async claim() {
    const now = new Date();
    const expired = { status: 'RUNNING' as const, leaseUntil: { lte: now } };
    await this.prisma.fundingRun.updateMany({
      where: { ...expired, attempts: { gte: maxAttempts } },
      data: { status: 'FAILED', activeProjectId: null, leaseToken: null, leaseUntil: null, completedAt: now, errorCode: 'FUNDING_RUN_INTERRUPTED' },
    });
    await this.prisma.fundingRun.updateMany({
      where: { ...expired, attempts: { lt: maxAttempts } },
      data: { status: 'QUEUED', leaseToken: null, leaseUntil: null, availableAt: now, errorCode: 'FUNDING_RUN_INTERRUPTED' },
    });
    const ready = { status: 'QUEUED' as const, availableAt: { lte: now } };
    const job = await this.prisma.fundingRun.findFirst({ where: ready, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    if (!job) return null;
    const leaseToken = randomUUID();
    const claimed = await this.prisma.fundingRun.updateMany({
      where: { id: job.id, ...ready },
      data: { status: 'RUNNING', startedAt: now, attempts: { increment: 1 }, leaseToken, leaseUntil: new Date(Date.now() + leaseMs), errorCode: null },
    });
    return claimed.count ? { ...job, attempts: job.attempts + 1, leaseToken } : null;
  }

  renew(run: FundingRun) {
    return this.prisma.fundingRun.updateMany({
      where: this.owned(run), data: { leaseUntil: new Date(Date.now() + leaseMs) },
    });
  }

  private owned(run: FundingRun) {
    return { id: run.id, status: 'RUNNING' as const, leaseToken: run.leaseToken, leaseUntil: { gt: new Date() } };
  }

  requeue(run: FundingRun, errorCode: string, backoffMs: number) {
    return this.prisma.fundingRun.updateMany({
      where: this.owned(run),
      data: { status: 'QUEUED', leaseToken: null, leaseUntil: null, errorCode, availableAt: new Date(Date.now() + backoffMs) },
    });
  }

  async finish(run: FundingRun, analysis: FundingAnalysis | undefined, result: FundingEngineEvaluation | undefined, errorCode: string | null) {
    const { reuseRunId, archive } = run.input as unknown as FundingJobInput;
    const diagnostics = analysis ? json({
      analysisStatus: analysis.status, demo: analysis.demo, programs: analysis.results.length,
      warnings: analysis.warnings.map(({ code }) => code),
      extractionErrors: [...new Set(analysis.documents.flatMap((doc) => (doc.extractionErrors ?? []).map(({ code }) => code)))],
      metrics: analysis.metrics,
      reuseRunId,
      archive,
    }) : undefined;
    const status = errorCode ? 'FAILED' : analysis?.status === 'PARTIAL_SUCCESS' ? 'PARTIAL_SUCCESS' : 'COMPLETED';
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.fundingRun.updateMany({
        where: this.owned(run),
        data: { status, activeProjectId: null, leaseToken: null, leaseUntil: null, completedAt: new Date(),
          engineRunId: analysis?.runId, diagnostics, errorCode },
      });
      if (!updated.count || !analysis) return;
      if (analysis.documents.length) await tx.fundingDocument.createMany({
        data: analysis.documents.map((doc) => ({
          runId: run.id, programKey: doc.programKey, sourceUrl: doc.finalUrl ?? doc.requestedUrl,
          sha256: doc.sha256, retrievedAt: doc.retrievedAt, edition: doc.applicability?.edition,
          cycle: doc.applicability?.cycle, applicability: doc.applicability?.status ?? 'UNKNOWN', snapshot: json(doc),
        })),
      });
      if (!result) return;
      for (const evaluation of result.evaluations) {
        const program = analysis.results.find(({ programKey }) => programKey === evaluation.programKey)!;
        const currentDocs = analysis.documents.filter((doc) => doc.status === 'COLLECTED' &&
          doc.programKey === program.programKey && doc.applicability?.status === 'CURRENT');
        const cycles = [...new Set(currentDocs.flatMap((doc) => doc.applicability?.cycle ? [doc.applicability.cycle] : []))];
        const cycle = !program.editionConflict && cycles.length === 1 ? cycles[0] : null;
        const identity = { programKey: program.programKey, demo: analysis.demo };
        const canonical = await tx.fundingProgram.upsert({
          where: { programKey_demo: identity }, create: { ...identity, sourceRegistryId: program.sourceRegistryId }, update: {},
        });
        const callIdentity = { programId: canonical.id, cycleKey: cycle === null ? 'unknown' : 'cycle:' + cycle };
        const call = await tx.fundingCall.upsert({
          where: { programId_cycleKey: callIdentity }, create: { ...callIdentity, cycle }, update: {},
        });
        await tx.fundingEvaluation.create({
          data: { runId: run.id, callId: call.id, eligibility: evaluation.eligibility, callStatus: evaluation.callStatus,
            score: evaluation.score, rulesVersion: evaluation.rulesVersion, evaluatedAt: new Date(result.evaluatedAt),
            snapshot: json({ evaluation, program, officialUrl: currentDocs[0]?.finalUrl, name: label(program.facts.name) ??
              label(currentDocs[0]?.applicability?.program) ?? program.programKey }) },
        });
      }
    }, { timeout: 15_000 });
  }
}
