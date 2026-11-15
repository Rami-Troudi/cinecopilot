require('reflect-metadata');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const { mkdtempSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const capture = require('../demo/les-voix-de-carthage.json');
const { DomainService, DEFAULT_PROJECT_ID } = require('../dist/domain.service');
const { PrismaService } = require('../dist/prisma.service');
const { analysisSchema } = require('../dist/funding/funding-contract');
const { mapFundingProject } = require('../dist/funding/funding-project');
const { evaluatePersistedFunding } = require('../dist/funding/funding-replay');
const { FundingStore } = require('../dist/funding/funding-store');

const answers = { primaryExploitation: 'TV', creativeDocumentary: true, fundingForProduction: true };

async function seedCapture(prisma, includeAnswered = false) {
  const project = await prisma.filmProject.findUniqueOrThrow({ where: { id: DEFAULT_PROJECT_ID } });
  const store = new FundingStore(prisma);
  const analysis = analysisSchema.parse(capture.analysis);
  assert.equal(analysis.demo, false);
  const timestamp = new Date(capture.evaluatedAt).getTime();

  async function save(scenario, profile, evaluatedAt, reuseRunId) {
    const input = mapFundingProject(project, profile);
    const { analysis: replayed, evaluation } = await evaluatePersistedFunding(input.evaluation, analysis, evaluatedAt);
    assert.deepEqual(Object.fromEntries(evaluation.evaluations.map(({ programKey, eligibility }) =>
      [programKey, eligibility])), capture.expected);
    const id = randomUUID();
    const run = await prisma.fundingRun.create({
      data: {
        id, projectId: project.id, activeProjectId: project.id, status: 'RUNNING', attempts: 1, startedAt: new Date(),
        leaseToken: randomUUID(), leaseUntil: new Date(Date.now() + 45_000),
        input: JSON.parse(JSON.stringify({
          ...input, reuseRunId, archive: { capturedAt: capture.capturedAt, sourceAuditSha256: capture.sourceAuditSha256, scenario },
        })),
      },
    });
    await store.finish(run, replayed, evaluation, null);
    const items = await prisma.fundingEvaluation.findMany({
      where: { runId: id }, select: { id: true, call: { select: { program: { select: { programKey: true } } } } },
    });
    assert.equal(items.length, 5);
    return { runId: id, evaluations: Object.fromEntries(items.map(({ id, call }) => [call.program.programKey, id])) };
  }

  const original = await save('ORIGINAL', {}, new Date(timestamp));
  const hypothetical = includeAnswered ? await save('HYPOTHETICAL_ANSWERS', answers, new Date(timestamp + 1), original.runId) : undefined;
  return { projectId: project.id, capturedAt: capture.capturedAt, original, hypothetical };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.some((flag) => flag !== '--answered')) throw new Error('Expected only --answered.');
  // Toujours créer une base jetable neuve. Le DATABASE_URL de l’appelant est ignoré.
  const directory = mkdtempSync(join(tmpdir(), 'cine-funding-demo-'));
  const databaseUrl = 'file:' + join(directory, 'capture.db').replaceAll('\\', '/');
  process.env.DATABASE_URL = databaseUrl;
  const migration = spawnSync(process.execPath, ['scripts/prisma.cjs', 'migrate', 'deploy'], {
    cwd: resolve(__dirname, '..'), env: process.env, encoding: 'utf8',
  });
  if (migration.status !== 0) throw new Error(migration.error?.message ?? migration.stderr);
  const prisma = new PrismaService();
  try {
    await prisma.$connect();
    await new DomainService(prisma).onModuleInit();
    console.log(JSON.stringify({ databaseUrl, ...await seedCapture(prisma, args.includes('--answered')) }, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { seedCapture };
if (require.main === module) main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
