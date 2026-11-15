import { evaluationSchema, validateAgreement, type FundingAnalysis } from './funding-contract';
import { FundingEngineError } from './funding-engine.client';
import type { FundingJobInput } from './funding-store';

type EvaluateSnapshot = (
  project: FundingJobInput['evaluation'], analysis: FundingAnalysis, now: Date,
) => Promise<{ analysis: FundingAnalysis; result: unknown }>;

// L’import ESM natif passe par le pont du workspace. L’entrée est chargée depuis
// SQLite par FundingStore et n’est jamais acceptée comme preuve dans une requête HTTP.
const evaluateSnapshot = require('@cine/intelligence/evaluate-snapshot') as EvaluateSnapshot;

export async function evaluatePersistedFunding(project: FundingJobInput['evaluation'], saved: FundingAnalysis, now = new Date()) {
  const { analysis, result } = await evaluateSnapshot(project, saved, now);
  const parsed = evaluationSchema.safeParse(result);
  if (!parsed.success || !validateAgreement(analysis, parsed.data)) {
    throw new FundingEngineError('FUNDING_ENGINE_INVALID_EVALUATION');
  }
  return { analysis, evaluation: parsed.data };
}
