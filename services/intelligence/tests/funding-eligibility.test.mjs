import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { createServer } from '../server.mjs';
import { fundingSources } from '../src/config/funding-sources.mjs';
import { documentApplicability } from '../src/funding/document-applicability.mjs';
import { createFundingEvaluator } from '../src/funding/eligibility/funding-eligibility.mjs';
import { rankEligible } from '../src/funding/eligibility/funding-score.mjs';
import { policySchema } from '../src/funding/eligibility/eligibility-schema.mjs';
import { reviewedPolicies } from '../src/funding/eligibility/reviewed-rules.mjs';

const clock = () => new Date('2026-11-15T16:00:00Z');
const demoProject = { format: 'DOCUMENTARY', projectCountry: 'TN', stage: 'DEVELOPMENT', runtimeMinutes: 72 };
const tvProject = {
  ...demoProject,
  primaryExploitation: 'TV',
  mandatoryRestrictions: { 'creative-documentary': true },
  productionRequirements: { 'funding-for-production': true },
};

function snapshot(source, review, observations) {
  const programKey = source.id + ':' + review.program;
  const document = {
    programKey, finalUrl: review.url, sha256: review.sha256 ?? 'a'.repeat(64),
    contentType: review.contentReview ? 'text/html' : 'application/pdf',
    status: 'COLLECTED', sourceQuality: 'OFFICIAL', demo: false, retrievedAt: '2026-11-15T15:18:56.462Z',
    sections: review.evidence.map(({ page, excerpt }) => ({ page, text: excerpt })),
  };
  document.applicability = documentApplicability(document, source, review.program, clock(), review.contentReview?.sha256);
  const evidence = Object.fromEntries(Object.entries(observations).map(([key, observation]) => [key, [{
    ...observation, sourceUrl: review.url, retrievedAt: document.retrievedAt,
    verifiedAt: '2026-11-15T15:19:14.231Z', documentApplicability: document.applicability,
  }]]));
  const currentFacts = Object.fromEntries(Object.entries(observations).map(([key, { value }]) => [key, value]));
  return {
    runId: randomUUID(), mode: 'ANALYZE', demo: false, documents: [document],
    results: [{ programKey, callStatus: 'UNKNOWN', currentFacts, evidence, conflicts: [], editionConflict: false }],
  };
}

function eaceaSnapshot() {
  const source = fundingSources.find(({ id }) => id === 'eacea');
  const [review] = source.documentEditions;
  const { page, context, rule } = review.extractionScope;
  const scopeContext = { page, excerpt: context, rule };
  return snapshot(source, review, {
    allowedFormats: { value: ['DOCUMENTARY'], excerpt: 'creative documentaries (one - off or series)', page, scopeContext },
    runtimeMin: { value: 50, excerpt: 'of a total duration of minimum 50 minutes.', page, scopeContext },
  });
}

function completeFixture({ conflicting = false } = {}) {
  const conditions = ['The total production budget must be at most 250000 EUR.'];
  if (conflicting) conditions.push('The total production budget must be at least 300000 EUR.');
  const excerpt = conditions.join(' ');
  const review = {
    url: 'https://funding-fixtures.org/rules.pdf', sha256: '8'.repeat(64),
    program: 'fictional-call', cycle: '2027', edition: '1.0',
    application: { opensOn: '2026-11-01', closesOn: '2027-02-01', timezone: 'Europe/Paris' },
    evidence: [{ page: 2, excerpt }],
  };
  const source = { id: 'fixture', organization: 'Test fixture', documentEditions: [review] };
  const run = snapshot(source, review, { otherRequirements: { value: conditions, page: 2, excerpt } });
  const [program] = run.results;
  const pin = { sourceUrl: review.url, sha256: review.sha256, cycle: review.cycle, edition: review.edition };
  const proof = { ...pin, factField: 'otherRequirements', factValue: conditions, page: 2, excerpt };
  const policy = {
    rules: [{
      id: 'budget-ceiling', check: { field: 'budget', operator: 'MAX', expected: 250_000, currency: 'EUR' },
      proof,
    }],
    completeness: { mandatoryRuleIds: ['budget-ceiling'], documents: [pin] },
    themes: ['Mémoire'], applicationDocuments: ['budget-plan', 'treatment'],
  };
  if (conflicting) {
    policy.rules.push({ id: 'budget-floor', check: { field: 'budget', operator: 'MIN', expected: 300_000, currency: 'EUR' }, proof });
    policy.completeness.mandatoryRuleIds.push('budget-floor');
  }
  const registry = [source];
  const evaluate = (project) => createFundingEvaluator({
    policies: { [program.programKey]: policy }, registry, clock,
  })(project, run);
  return { run, program, policy, evaluate };
}

test('toutes les règles obligatoires applicables passent avec un inventaire complet revu et la notation est transparente', () => {
  const { evaluate, program } = completeFixture();
  program.callStatus = 'CLOSED';
  const result = evaluate({
    budget: { amount: 250_000, currency: 'EUR' }, themes: ['Mémoire', 'Patrimoine'], availableDocuments: ['budget-plan'],
  });
  const [match] = result.evaluations;
  assert.equal(match.eligibility, 'ELIGIBLE');
  assert.equal(match.callStatus, 'CLOSED');
  assert.equal(match.rules[0].status, 'PASS');
  assert.equal(match.score, 61);
  assert.deepEqual(match.scoreBreakdown, {
    semanticRelevance: 50, fundingSuitability: null, applicationReadiness: 50, evidenceConfidence: 100,
    weights: { semanticRelevance: 35, fundingSuitability: 30, applicationReadiness: 20, evidenceConfidence: 15 },
    observedWeight: 70,
  });
  assert.equal(result.ranking[0].programKey, program.programKey);
});

test('un échec ferme vérifié et applicable prime sur les règles manquantes', () => {
  const { evaluate, policy } = completeFixture();
  delete policy.completeness;
  const result = evaluate({ budget: { amount: 250_001, currency: 'EUR' } });
  const [match] = result.evaluations;
  assert.equal(match.eligibility, 'INELIGIBLE');
  assert.equal(match.failedRules[0].id, 'budget-ceiling');
  assert.equal(match.score, null);
  assert.deepEqual(result.ranking, []);
});

test('des bornes de budget vérifiées mais contradictoires ne peuvent pas causer un échec définitif', () => {
  const { evaluate } = completeFixture({ conflicting: true });
  const [match] = evaluate({ budget: { amount: 270_000, currency: 'EUR' } }).evaluations;
  assert.equal(match.eligibility, 'NEEDS_REVIEW');
  assert.deepEqual(match.failedRules, []);
  assert.ok(match.rules.every(({ status, reason }) => status === 'UNKNOWN' && reason === 'CONFLICTING_EVIDENCE'));
  assert.ok(match.evidenceGaps.some(({ code }) => code === 'CONFLICTING_EVIDENCE'));
});

test('le classement privilégie la disponibilité et exclut les opportunités non résolues ou inéligibles', () => {
  const evaluation = (programKey, eligibility, callStatus, score) => ({ programKey, eligibility, callStatus, score });
  const result = rankEligible([
    evaluation('a', 'ELIGIBLE', 'CLOSED', 100),
    evaluation('b', 'ELIGIBLE', 'UPCOMING', 90),
    evaluation('c', 'ELIGIBLE', 'OPEN', null),
    evaluation('d', 'ELIGIBLE', 'OPEN', 50),
    evaluation('e', 'NEEDS_REVIEW', 'OPEN', null),
    evaluation('f', 'INELIGIBLE', 'OPEN', null),
  ]);
  assert.deepEqual(result.map(({ programKey }) => programKey), ['d', 'c', 'b', 'a']);
});

test('données candidat absentes, budgets incomparables et inventaires manquants exigent une revue', () => {
  const { evaluate, policy } = completeFixture();
  const [missing] = evaluate({}).evaluations;
  assert.equal(missing.eligibility, 'NEEDS_REVIEW');
  assert.deepEqual(missing.missingInformation, ['budget']);
  const [currency] = evaluate({ budget: { amount: 0, currency: 'TND' } }).evaluations;
  assert.equal(currency.rules[0].reason, 'BUDGET_CURRENCY_MISMATCH');
  delete policy.completeness;
  policy.rules = [];
  const [empty] = evaluate({}).evaluations;
  assert.equal(empty.eligibility, 'NEEDS_REVIEW');
  assert.equal(empty.score, null);
  assert.ok(empty.evidenceGaps.some(({ code }) => code === 'MANDATORY_RULESET_INCOMPLETE'));
});

test('Les Voix de Carthage demande une revue ; 72 minutes passe seulement dans le périmètre EACEA vérifié', () => {
  const run = eaceaSnapshot();
  const evaluate = createFundingEvaluator({ clock });
  const [base] = evaluate(demoProject, run).evaluations;
  assert.equal(base.eligibility, 'NEEDS_REVIEW');
  assert.equal(base.rules.find(({ id }) => id === 'documentary-runtime').reason, 'RULE_SCOPE_UNRESOLVED');
  assert.ok(base.missingInformation.includes('primaryExploitation'));
  assert.deepEqual(new Set(base.questions.map(({ profileField }) => profileField)),
    new Set(['primaryExploitation', 'creativeDocumentary', 'fundingForProduction']));
  assert.ok(base.reviewBlockers.includes('RULE_SCOPE_UNRESOLVED'));
  const [scoped] = evaluate(tvProject, run).evaluations;
  const duration = scoped.rules.find(({ id }) => id === 'documentary-runtime');
  assert.equal(duration.status, 'PASS');
  assert.equal(duration.expected, 50);
  assert.equal(duration.actual, 72);
  assert.equal(duration.evidence[0].page, 12);
  assert.equal(duration.evidence[0].documentApplicability.edition, '1.0');
  assert.equal(scoped.eligibility, 'NEEDS_REVIEW');
  assert.equal(scoped.rulesetComplete, false);
  assert.equal(scoped.callStatus, 'UNKNOWN');
  assert.equal(scoped.score, null);
  const [below] = evaluate({ ...tvProject, runtimeMinutes: 49 }, run).evaluations;
  assert.equal(below.eligibility, 'INELIGIBLE');
  assert.deepEqual(below.failedRules.map(({ id }) => id), ['documentary-runtime']);
});

test('applique la session IBF Europe de janvier 2027 au développement et garde l’inventaire incomplet', () => {
  const source = fundingSources.find(({ id }) => id === 'idfa');
  const review = source.documentEditions.find(({ documentRole }) => documentRole === 'CALL_ANNOUNCEMENT');
  const { page, context, rule } = review.extractionScope;
  const run = snapshot(source, review, { allowedStages: { value: ['POST_PRODUCTION'], page,
    excerpt: rule, scopeContext: { page, excerpt: context, rule } } });
  const evaluate = createFundingEvaluator({ clock });
  const [development] = evaluate(demoProject, run).evaluations;
  assert.equal(development.eligibility, 'INELIGIBLE');
  assert.equal(development.failedRules[0].evidence[0].excerpt, rule);
  const [postProduction] = evaluate({ ...demoProject, stage: 'POST_PRODUCTION' }, run).evaluations;
  assert.equal(postProduction.eligibility, 'NEEDS_REVIEW');
  assert.equal(postProduction.rulesetComplete, false);
});

test('hors du périmètre de durée revu, aucun échec de durée n’est produit', () => {
  const evaluate = createFundingEvaluator({ clock });
  const run = eaceaSnapshot();
  const project = { ...tvProject, primaryExploitation: 'THEATRICAL', runtimeMinutes: 30 };
  const [match] = evaluate(project, run).evaluations;
  assert.equal(match.rules.find(({ id }) => id === 'documentary-runtime').applicability, 'NOT_APPLICABLE');
  assert.equal(match.failedRules[0].id, 'primary-tv-online');
  assert.equal(match.eligibility, 'INELIGIBLE');
  const [ambiguous] = evaluate({ ...tvProject, format: 'SERIES', runtimeMinutes: 30 }, run).evaluations;
  assert.equal(ambiguous.eligibility, 'NEEDS_REVIEW');
  assert.equal(ambiguous.rules[0].reason, 'PROJECT_CLASSIFICATION_AMBIGUOUS');
});

test('des éditions historiques, chevauchantes ou contradictoires ne produisent pas d’échec définitif', () => {
  const evaluate = createFundingEvaluator({ clock });
  for (const change of [
    (run) => { run.documents[0].applicability.status = 'HISTORICAL'; },
    (run) => { run.results[0].editionConflict = true; },
    (run) => { run.results[0].conflicts.push('runtimeMin'); },
    (run) => { run.documents[0].sha256 = 'f'.repeat(64); },
    (run) => { run.demo = true; },
  ]) {
    const run = eaceaSnapshot();
    change(run);
    const [result] = evaluate({ ...tvProject, runtimeMinutes: 40 }, run).evaluations;
    assert.equal(result.eligibility, 'NEEDS_REVIEW');
    assert.equal(result.rules.find(({ id }) => id === 'documentary-runtime').status, 'UNKNOWN');
  }
  const later = createFundingEvaluator({ clock: () => new Date('2028-01-01T00:00:00Z') });
  assert.equal(later({ ...tvProject, runtimeMinutes: 40 }, eaceaSnapshot()).evaluations[0].eligibility, 'NEEDS_REVIEW');
});

test('une citation inventée n’établit pas de règle et un HTML non revu reste une observation', () => {
  const run = eaceaSnapshot();
  const evaluate = createFundingEvaluator({ clock });
  run.results[0].evidence.runtimeMin[0].excerpt = 'Minimum 100 minutes.';
  const [result] = evaluate(tvProject, run).evaluations;
  assert.equal(result.rules.find(({ id }) => id === 'documentary-runtime').reason, 'CURRENT_RULE_EVIDENCE_MISSING');
  run.results[0].programKey = 'sundance:documentary-fund';
  const [observed] = evaluate(tvProject, run).evaluations;
  assert.equal(observed.eligibility, 'NEEDS_REVIEW');
  assert.ok(observed.rules.every(({ status }) => status === 'UNKNOWN'));
  const key = Object.keys(reviewedPolicies)[0];
  assert.equal(policySchema.safeParse({ ...reviewedPolicies[key], completeness: { mandatoryRuleIds: ['missing'], documents: [] } }).success, false);
});

test('l’évaluation HTTP interne fonctionne sans Ollama et n’accepte que les analyses du serveur', async (t) => {
  const run = eaceaSnapshot();
  const unavailable = () => assert.fail('Unexpected dependency call for deterministic evaluation');
  const server = createServer({
    localModel: { generate: unavailable, chatStructured: unavailable, health: unavailable },
    search: unavailable, analyzeFunding: async () => run,
    evaluateFunding: createFundingEvaluator({ clock }),
  }).listen(0, '127.0.0.1');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, 'listening');
  const post = (route, body) => fetch('http://127.0.0.1:' + server.address().port + '/research/funding/' + route, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const payload = { runId: run.runId, project: tvProject };
  assert.equal((await post('evaluate', payload)).status, 404);
  assert.equal((await post('analyze', { project: demoProject })).status, 200);
  assert.equal((await post('evaluate', { ...payload, rules: [] })).status, 400);
  assert.equal((await post('evaluate', { ...payload, programKey: 'unknown:call' })).status, 404);
  const response = await post('evaluate', payload);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).evaluations[0].eligibility, 'NEEDS_REVIEW');
});
