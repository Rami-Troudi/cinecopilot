import { evaluationSchema, validateAgreement, type FundingAnalysis } from './funding-contract';
import { FundingEngineError } from './funding-engine.client';
import type { FundingJobInput } from './funding-store';

type EvaluateSnapshot = (
  project: FundingJobInput['evaluation'], analysis: FundingAnalysis, now: Date,
) => Promise<{ analysis: FundingAnalysis; result: unknown }>;

// The native ESM import goes through the workspace bridge. The input is loaded from
// SQLite by FundingStore and is never accepted as evidence in an HTTP request.
const evaluateSnapshot = require('@cine/intelligence/evaluate-snapshot') as EvaluateSnapshot;

export async function evaluatePersistedFunding(project: FundingJobInput['evaluation'], saved: FundingAnalysis, now = new Date()) {
  const { analysis, result } = await evaluateSnapshot(project, saved, now);
  const parsed = evaluationSchema.safeParse(result);
  if (!parsed.success || !validateAgreement(analysis, parsed.data)) {
    throw new FundingEngineError('FUNDING_ENGINE_INVALID_EVALUATION');
  }
  return { analysis, evaluation: parsed.data };
}
