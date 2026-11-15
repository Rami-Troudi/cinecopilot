import { z } from 'zod';

const text = z.string().min(1).max(2048);
const scopeKey = z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/).max(160);
const sourceId = z.string().regex(/^[a-z0-9-]+$/).max(80);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const dateTime = z.iso.datetime({ offset: true });
const callStatus = z.enum(['OPEN', 'CLOSED', 'UPCOMING', 'UNKNOWN']);
const applicability = z.looseObject({
  status: z.enum(['CURRENT', 'HISTORICAL', 'UNKNOWN']),
  edition: text.nullish(),
  cycle: text.nullish(),
  officialUrl: z.url({ protocol: /^https?$/ }).optional(),
  retrievedAt: dateTime.optional(),
});
const sourceUrl = z.url({ protocol: /^https?$/ });
const evidence = z.looseObject({
  sourceUrl, excerpt: text, page: z.number().int().positive().nullable(),
  section: text.nullish(), retrievedAt: dateTime, documentApplicability: applicability, sha256: hash.optional(),
});
const rule = z.looseObject({
  id: text, field: text, status: z.enum(['PASS', 'FAIL', 'UNKNOWN']),
  applicability: z.enum(['APPLICABLE', 'NOT_APPLICABLE', 'UNRESOLVED', 'UNVERIFIED', 'CONFLICT']),
  explanation: text, evidence: z.array(evidence),
});
const program = z.looseObject({
  programKey: scopeKey, sourceRegistryId: sourceId, registeredOrganization: text,
  officialProgramUrl: sourceUrl.nullable(), sourceQuality: z.enum(['OFFICIAL', 'DEMO']), demo: z.boolean(),
  facts: z.record(z.string(), z.unknown()),
  currentFacts: z.record(z.string(), z.unknown()),
  evidence: z.record(z.string(), z.array(evidence)),
  callStatus,
  editionConflict: z.boolean(),
});
export const analysisSchema = z.looseObject({
  runId: z.uuid(), mode: z.literal('ANALYZE'), demo: z.boolean(),
  status: z.enum(['FAILED', 'PARTIAL_SUCCESS', 'NO_EXTRACTED_OPPORTUNITIES', 'SUCCESS']),
  warnings: z.array(z.looseObject({ code: text })),
  documents: z.array(z.looseObject({
    programKey: scopeKey.nullish(), sourceRegistryId: sourceId, status: z.enum(['COLLECTED', 'DUPLICATE', 'FAILED']),
    requestedUrl: sourceUrl, finalUrl: sourceUrl.optional(), sha256: hash.optional(), retrievedAt: dateTime.optional(),
    applicability: applicability.optional(),
    extractionErrors: z.array(z.looseObject({ code: text })).optional(),
  })).max(24),
  results: z.array(program).max(24),
  metrics: z.strictObject({
    totalMs: z.number().int().nonnegative(), searchMs: z.number().int().nonnegative(),
    collectionMs: z.number().int().nonnegative(), modelMs: z.number().int().nonnegative(),
    modelRequests: z.number().int().nonnegative(), cacheHits: z.number().int().nonnegative(),
    discoveredPrograms: z.array(scopeKey), evaluatedCandidates: z.number().int().nonnegative(),
  }).optional(),
});

const evaluation = z.looseObject({
  programKey: scopeKey, eligibility: z.enum(['ELIGIBLE', 'INELIGIBLE', 'NEEDS_REVIEW']), callStatus,
  score: z.number().int().min(0).max(100).nullable(),
  rulesetComplete: z.boolean(), rulesVersion: text, scoringVersion: text, explanation: text,
  rules: z.array(rule), missingInformation: z.array(text),
  evidenceGaps: z.array(z.looseObject({ code: text })),
  recommendedActions: z.array(z.looseObject({ action: text })),
  reviewBlockers: z.array(text).optional(),
  questions: z.array(z.looseObject({
    field: text, type: z.enum(['COUNTRY_CODE', 'BOOLEAN', 'SELECT', 'PROJECT_FIELD']), prompt: text,
    profileField: text.optional(), options: z.array(text).optional(), ruleIds: z.array(text),
  })).optional(),
});
export const evaluationSchema = z.looseObject({
  runId: z.uuid(), demo: z.boolean(), evaluatedAt: dateTime,
  evaluations: z.array(evaluation).max(24),
});

export type FundingAnalysis = z.infer<typeof analysisSchema>;
export type FundingEngineEvaluation = z.infer<typeof evaluationSchema>;

export function validateAgreement(analysis: FundingAnalysis, result: FundingEngineEvaluation) {
  if (analysis.runId !== result.runId || analysis.demo !== result.demo) return false;
  const programs = new Map(analysis.results.map((item) => [item.programKey, item]));
  const checked = new Set(result.evaluations.map(({ programKey }) => programKey));
  if (programs.size !== analysis.results.length || checked.size !== result.evaluations.length ||
      checked.size !== programs.size || [...checked].some((key) => !programs.has(key))) return false;
  if (analysis.results.some((item) => item.demo !== analysis.demo ||
      item.sourceQuality !== (analysis.demo ? 'DEMO' : 'OFFICIAL') ||
      item.programKey.split(':')[0] !== item.sourceRegistryId)) return false;
  return result.evaluations.every((item) => {
    const program = programs.get(item.programKey)!;
    if (program.callStatus !== item.callStatus) return false;
    const decisive = item.rules.filter(({ status }) => status !== 'UNKNOWN');
    if (decisive.length && (analysis.demo || program.editionConflict)) return false;
    if (decisive.some((rule) => rule.applicability !== 'APPLICABLE' || !rule.evidence.some((citation) => {
      const edition = citation.documentApplicability;
      return edition.status === 'CURRENT' && !!edition.cycle && !!edition.edition && !!citation.sha256 &&
        analysis.documents.some((doc) => doc.status === 'COLLECTED' && doc.programKey === item.programKey &&
          doc.finalUrl === citation.sourceUrl && doc.sha256 === citation.sha256 && doc.retrievedAt === citation.retrievedAt &&
          doc.applicability?.status === 'CURRENT' && doc.applicability.cycle === edition.cycle &&
          doc.applicability.edition === edition.edition);
    }))) return false;
    if (item.eligibility !== 'ELIGIBLE' && item.score !== null) return false;
    if (item.eligibility === 'INELIGIBLE') return !analysis.demo && decisive.some(({ status }) => status === 'FAIL');
    if (item.eligibility === 'ELIGIBLE') return !analysis.demo && item.rulesetComplete &&
      decisive.some(({ status }) => status === 'PASS') && !decisive.some(({ status }) => status === 'FAIL') &&
      item.rules.every(({ status, applicability }) => status === 'PASS' || applicability === 'NOT_APPLICABLE');
    return !decisive.some(({ status }) => status === 'FAIL');
  });
}
