import { fundingSources } from '../../config/funding-sources.mjs';
import { matchingDocument, observedConditions, observedFundingFacts, verifiedRuleEvidence } from './eligibility-evidence.mjs';
import { policySchema, projectSchema } from './eligibility-schema.mjs';
import { rankEligible, scoreFunding } from './funding-score.mjs';
import { reviewedPolicies } from './reviewed-rules.mjs';
import { fundingQuestions, reviewBlockers } from './review-questions.mjs';

const callStatuses = new Set(['OPEN', 'UPCOMING', 'CLOSED', 'UNKNOWN']);
const ruleExplanations = {
  CONDITION_MET: 'La valeur du projet satisfait la condition officielle applicable.',
  CONDITION_NOT_MET: 'La valeur du projet échoue à une condition officielle applicable.',
  CURRENT_RULE_EVIDENCE_MISSING: 'La condition manque de preuve vérifiée pour cette édition.',
  OUTSIDE_RULE_SCOPE: 'Les informations du projet placent ce dossier hors du périmètre de la condition.',
  RULE_SCOPE_UNRESOLVED: 'Il manque une information pour établir le périmètre de la condition.',
  MISSING_PROJECT_INFORMATION: 'La donnée du projet nécessaire à la comparaison est absente.',
  BUDGET_CURRENCY_MISMATCH: 'Le budget doit être renseigné dans la devise de la condition.',
  PROJECT_CLASSIFICATION_AMBIGUOUS: 'Cette catégorie ne permet pas de déterminer le genre de l’œuvre.',
  CONFLICTING_EVIDENCE: 'Les preuves officielles divergent sur cette condition.',
  RULE_REVIEW_REQUIRED: 'Ce passage doit être rattaché à une édition et traduit en règle vérifiée.',
};
const decisionExplanations = {
  ELIGIBLE: 'Toutes les conditions obligatoires applicables de l’inventaire vérifié sont satisfaites.',
  INELIGIBLE: 'Au moins une condition obligatoire vérifiée et applicable échoue.',
  NEEDS_REVIEW: 'Des informations ou des preuves officielles restent à vérifier.',
};

function compare(project, check) {
  const { field, operator, expected } = check;
  let actual = project[field];
  if (operator === 'EQUALS') actual = actual?.[check.key];
  if (actual == null) return { status: 'UNKNOWN', actual: null, reason: 'MISSING_PROJECT_INFORMATION' };
  if (field === 'budget') {
    if (actual.currency !== check.currency) return { status: 'UNKNOWN', actual, reason: 'BUDGET_CURRENCY_MISMATCH' };
  }
  const measure = field === 'budget' ? actual.amount : actual;
  if (check.ambiguous?.includes(measure)) return { status: 'UNKNOWN', actual, reason: 'PROJECT_CLASSIFICATION_AMBIGUOUS' };
  const passes = {
    IN: () => expected.includes(measure),
    MIN: () => measure >= expected,
    MAX: () => measure <= expected,
    EQUALS: () => measure === expected,
  }[operator]();
  return { status: passes ? 'PASS' : 'FAIL', actual, reason: passes ? 'CONDITION_MET' : 'CONDITION_NOT_MET' };
}

function evaluateRule(rule, project, program, run, registry, now) {
  const { id, check, proof } = rule;
  const evidence = verifiedRuleEvidence(proof, program, run, registry, now);
  const summary = {
    id, ...check, mandatory: true, evidence, originalCondition: proof.excerpt,
    ...(proof.context ? { originalContext: proof.context } : {}),
  };
  if (!evidence.length) return {
    ...summary, status: 'UNKNOWN', applicability: 'UNVERIFIED', reason: 'CURRENT_RULE_EVIDENCE_MISSING',
    unverifiedEvidence: program.evidence?.[proof.factField] ?? [],
  };
  const scope = rule.scope.map((condition) => ({ ...condition, ...compare(project, condition) }));
  if (scope.some(({ status }) => status === 'FAIL')) return {
    ...summary, scope, status: 'UNKNOWN', applicability: 'NOT_APPLICABLE', reason: 'OUTSIDE_RULE_SCOPE',
  };
  if (scope.some(({ status }) => status === 'UNKNOWN')) return {
    ...summary, scope, status: 'UNKNOWN', applicability: 'UNRESOLVED', reason: 'RULE_SCOPE_UNRESOLVED',
  };
  return { ...summary, scope, applicability: 'APPLICABLE', ...compare(project, check) };
}

function flagContradictions(rules) {
  const byField = new Map();
  for (const rule of rules) {
    if (rule.applicability !== 'APPLICABLE') continue;
    const key = JSON.stringify([rule.field, rule.key, rule.currency]);
    if (!byField.has(key)) byField.set(key, []);
    byField.get(key).push(rule);
  }
  for (const group of byField.values()) {
    const [first] = group;
    const conflicting = first.operator === 'IN' ?
      !first.expected.some((value) => group.every(({ expected }) => expected.includes(value))) :
      first.operator === 'EQUALS' ? group.some(({ expected }) => expected !== first.expected) :
        group.some((min) => min.operator === 'MIN' &&
          group.some((max) => max.operator === 'MAX' && max.expected < min.expected));
    if (conflicting) {
      for (const rule of group) Object.assign(rule, {
        status: 'UNKNOWN', applicability: 'CONFLICT', reason: 'CONFLICTING_EVIDENCE',
      });
    }
  }
}

function evaluateProgram(project, program, run, policy, registry, now) {
  const rules = policy.rules.map((rule) => evaluateRule(rule, project, program, run, registry, now));
  flagContradictions(rules);
  rules.push(...observedConditions(program, project, new Set(policy.rules.map(({ proof }) => proof.factField))));
  for (const rule of rules) rule.explanation = ruleExplanations[rule.reason];
  const verifiedRules = rules.filter(({ applicability }) => ['APPLICABLE', 'NOT_APPLICABLE', 'UNRESOLVED'].includes(applicability));
  const failedRules = rules.filter(({ status }) => status === 'FAIL');
  const unresolved = rules.filter(({ status, applicability }) => status === 'UNKNOWN' && applicability !== 'NOT_APPLICABLE');
  const rulesetComplete = run.demo === false && !program.editionConflict && Boolean(policy.completeness?.documents.every(
    (pin) => matchingDocument(pin, program.programKey, run.documents, registry, now),
  ));
  const eligibility = failedRules.length ? 'INELIGIBLE' :
    rulesetComplete && !unresolved.length && rules.some(({ status }) => status === 'PASS') ? 'ELIGIBLE' : 'NEEDS_REVIEW';
  const callStatus = callStatuses.has(program.callStatus) ? program.callStatus : 'UNKNOWN';
  const questions = fundingQuestions(unresolved);
  const missingInformation = questions.map(({ field }) => field);
  const evidenceGaps = [
    ...(!rulesetComplete ? [{ code: 'MANDATORY_RULESET_INCOMPLETE' }] : []),
    ...(!policy.rules.length ? [{ code: 'OFFICIAL_RULE_EVIDENCE_MISSING' }] : []),
    ...(program.editionConflict ? [{ code: 'CONFLICTING_DOCUMENT_EDITIONS' }] : []),
    ...unresolved.filter(({ applicability }) => ['UNVERIFIED', 'CONFLICT'].includes(applicability))
      .map(({ id, reason }) => ({ code: reason, ruleId: id })),
    ...run.documents.filter(({ programKey, applicability }) => programKey === program.programKey &&
      applicability && applicability.status !== 'CURRENT')
      .map(({ finalUrl, applicability }) => ({ code: 'DOCUMENT_' + applicability.status, sourceUrl: finalUrl, documentApplicability: applicability })),
  ];
  const recommendedActions = [
    ...missingInformation.map((field) => ({ action: 'COMPLETE_PROJECT_INFORMATION', field })),
    ...failedRules.map(({ id }) => ({ action: 'REVIEW_FAILED_CONDITION', ruleId: id })),
    ...(evidenceGaps.length ? [{ action: 'VERIFY_CURRENT_OFFICIAL_RULESET' }] : []),
    ...(callStatus === 'UNKNOWN' ? [{ action: 'VERIFY_APPLICATION_WINDOW' }] : []),
    ...(eligibility === 'ELIGIBLE' && callStatus === 'OPEN' ? [{ action: 'PREPARE_APPLICATION' }] : []),
  ];
  const verifiedSources = verifiedRules.flatMap(({ evidence }) => evidence);
  const fundingType = program.currentFacts?.fundingType;
  const verifiedFundingType = program.evidence?.fundingType?.some((item) =>
    item.value === fundingType && verifiedSources.some(({ sourceUrl, retrievedAt }) =>
      sourceUrl === item.sourceUrl && retrievedAt === item.retrievedAt));
  return {
    programKey: program.programKey, eligibility, callStatus, rulesetComplete, explanation: decisionExplanations[eligibility],
    rulesVersion: 'funding-rules-v2', rules, verifiedRules, failedRules, missingInformation, evidenceGaps, recommendedActions,
    questions, reviewBlockers: reviewBlockers({ unresolved, evidenceGaps, questions, rulesetComplete }),
    observedFundingFacts: observedFundingFacts(program),
    ...scoreFunding({
      project, policy, eligibility, fundingType: verifiedFundingType ? fundingType : null,
      verifiedRules: verifiedRules.length, rulesetComplete,
    }),
  };
}

// The run is supplied by the trusted collector or an operator-controlled audit, never by the HTTP caller.
export function createFundingEvaluator({ policies = reviewedPolicies, registry = fundingSources, clock = () => new Date() } = {}) {
  const reviewed = new Map(Object.entries(policies).map(([key, policy]) => [key, policySchema.parse(policy)]));
  return function evaluateFunding(projectInput, run, programKey) {
    const project = projectSchema.parse(projectInput);
    const now = clock();
    const evaluations = run.results
      .filter((program) => !programKey || program.programKey === programKey)
      .map((program) => evaluateProgram(project, program, run, reviewed.get(program.programKey) ?? { rules: [] }, registry, now));
    return { runId: run.runId, evaluatedAt: now.toISOString(), demo: run.demo, evaluations, ranking: rankEligible(evaluations) };
  };
}
