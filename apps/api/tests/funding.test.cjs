require('reflect-metadata');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createServer } = require('node:http');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, dirname, resolve } = require('node:path');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { PrismaService } = require('../dist/prisma.service');
const { mapFundingProject } = require('../dist/funding/funding-project');
const { validateAgreement } = require('../dist/funding/funding-contract');
const { seedCapture } = require('../scripts/seed-funding-demo.cjs');
const capture = require('../demo/les-voix-de-carthage.json');

const project = 'les-voix-de-carthage';
const prefix = '/api/projects/' + project;
const legacy = 'prisma/migrations/20261115000000_legacy/migration.sql';
const terminal = new Set(['COMPLETED', 'PARTIAL_SUCCESS', 'FAILED']);

function prisma(env, args, input) {
  const result = spawnSync(process.execPath, ['scripts/prisma.cjs', ...args], {
    cwd: resolve(__dirname, '..'), env: { ...process.env, ...env }, encoding: 'utf8', input,
  });
  assert.equal(result.status, 0, (result.error ?? result.stdout + result.stderr).toString());
  return result.stdout;
}

function fixture() {
  const runId = randomUUID();
  const checkedAt = new Date().toISOString();
  const cases = [
    ['review', 'NEEDS_REVIEW', 'OPEN', 'UNKNOWN'],
    ['eligible', 'ELIGIBLE', 'CLOSED', 'PASS'],
    ['ineligible', 'INELIGIBLE', 'UPCOMING', 'FAIL'],
  ];
  const analysis = { runId, status: 'PARTIAL_SUCCESS', mode: 'ANALYZE', demo: false, warnings: [], documents: [], results: [] };
  const evaluation = { runId, demo: false, evaluatedAt: checkedAt, evaluations: [] };
  for (const [name, eligibility, callStatus, status] of cases) {
    const programKey = 'fixture:' + name;
    const sourceUrl = 'https://funding-fixtures.org/' + name + '.pdf';
    const documentApplicability = {
      status: 'CURRENT', edition: '1.0', cycle: '2027-' + name, officialUrl: sourceUrl, retrievedAt: checkedAt,
    };
    const sha256 = 'a'.repeat(64);
    const cite = { sourceUrl, excerpt: 'Minimum running time: 50 minutes.', page: 12, retrievedAt: checkedAt, documentApplicability };
    analysis.documents.push({ programKey, sourceRegistryId: 'fixture', requestedUrl: sourceUrl, finalUrl: sourceUrl,
      status: 'COLLECTED', sha256, retrievedAt: checkedAt, applicability: documentApplicability });
    analysis.results.push({ programKey, sourceRegistryId: 'fixture', registeredOrganization: 'Fixture fund', officialProgramUrl: null,
      sourceQuality: 'OFFICIAL', demo: false, editionConflict: false, callStatus, facts: { name }, currentFacts: { runtimeMin: 50 },
      evidence: { runtimeMin: [cite] } });
    evaluation.evaluations.push({ programKey, eligibility, callStatus, score: eligibility === 'ELIGIBLE' ? 70 : null,
      rulesetComplete: eligibility === 'ELIGIBLE', rulesVersion: 'funding-rules-v1', scoringVersion: 'funding-score-v1',
      explanation: 'Fixture', rules: [{ id: 'runtime', field: 'runtimeMinutes', status,
        applicability: status === 'UNKNOWN' ? 'UNRESOLVED' : 'APPLICABLE', explanation: 'Fixture', evidence: [{ ...cite, sha256 }] }],
      missingInformation: ['primaryExploitation'], evidenceGaps: [], recommendedActions: [{ action: 'VERIFY_APPLICATION_WINDOW' }] });
  }
  return { analysis, evaluation };
}

test('la conversion du projet normalise les pays et conserve devise, zéro et données absentes', () => {
  const row = { country: ' تـونس ', format: 'documentary', stage: 'development', budgetEur: 0, runtimeMinutes: 72, synopsis: 'private' };
  for (const country of ['tn', 'Tunisie', 'Tunisia', 'تونس']) {
    const mapped = mapFundingProject({ ...row, country });
    assert.deepEqual(mapped.publicSearch, { country: 'TN', format: 'DOCUMENTARY', stage: 'DEVELOPMENT' });
    assert.deepEqual(JSON.parse(JSON.stringify(mapped.evaluation)), { projectCountry: 'TN', format: 'DOCUMENTARY',
      stage: 'DEVELOPMENT', budget: { amount: 0, currency: 'EUR' }, runtimeMinutes: 72 });
  }
  const unknown = mapFundingProject({ ...row, country: 'Private string', format: '', stage: '', runtimeMinutes: null, budgetEur: null });
  assert.equal(unknown.publicSearch.country, 'UNKNOWN');
  assert.deepEqual(JSON.parse(JSON.stringify(unknown.evaluation)), {});
});

test('le backend rejette un score, un statut d’appel ou une citation historique décisive incohérents', () => {
  let { analysis, evaluation } = fixture();
  assert.equal(validateAgreement(analysis, evaluation), true);
  evaluation.evaluations[0].score = 0;
  assert.equal(validateAgreement(analysis, evaluation), false);
  ({ analysis, evaluation } = fixture());
  evaluation.evaluations[0].callStatus = 'CLOSED';
  assert.equal(validateAgreement(analysis, evaluation), false);
  ({ analysis, evaluation } = fixture());
  analysis.documents[1].applicability.status = 'HISTORICAL';
  assert.equal(validateAgreement(analysis, evaluation), false);
});

test('HTTP des financements, service Intelligence simulé et migrations SQLite', { timeout: 90_000 }, async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'cine-funding-test-'));
  const env = { DATABASE_URL: 'file:' + join(directory, 'upgrade.db').replaceAll('\\', '/') };
  const previous = Object.fromEntries(['DATABASE_URL', 'INTELLIGENCE_URL', 'FUNDING_ANALYSIS_TIMEOUT_MS', 'HOST', 'CINE_WRITE_TOKEN']
    .map((key) => [key, process.env[key]]));
  Object.assign(process.env, env, { HOST: '127.0.0.1' });
  delete process.env.CINE_WRITE_TOKEN;
  delete process.env.FUNDING_ANALYSIS_TIMEOUT_MS;
  let app;
  let prismaClient;
  let listenUrl;
  const calls = [];
  let mode = 'success';
  let latest;
  let release;
  let expiredOnce = false;
  const engine = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const payload = JSON.parse(Buffer.concat(chunks).toString());
    calls.push({ url: request.url, payload });
    const analyze = request.url.endsWith('/analyze');
    if (mode === 'timeout') return;
    if (analyze) {
      latest = fixture();
      if (mode === 'blocked') await new Promise((resolve) => { release = resolve; });
      if (mode === 'model-down' || mode === 'search-down') {
        latest.analysis.results = [];
        if (mode === 'model-down') latest.analysis.documents[0].extractionErrors = [{ code: 'MODEL_UNAVAILABLE' }];
        else latest.analysis.warnings.push({ code: 'SEARCH_UNAVAILABLE' });
      }
    }
    response.setHeader('content-type', 'application/json');
    if (!analyze && mode === 'expire' && !expiredOnce) {
      expiredOnce = true;
      response.writeHead(404).end(JSON.stringify({ error: 'FUNDING_RUN_NOT_FOUND' }));
    } else {
      response.end(JSON.stringify(analyze ? latest.analysis : latest.evaluation));
    }
  });
  t.after(async () => {
    release?.();
    await app?.close();
    await new Promise((resolve) => engine.close(resolve));
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    assert.equal(dirname(directory), tmpdir());
    rmSync(directory, { recursive: true, force: true });
  });
  await new Promise((resolve) => engine.listen(0, '127.0.0.1', resolve));
  process.env.INTELLIGENCE_URL = 'http://127.0.0.1:' + engine.address().port;

  // Mettre à niveau une base créée par db:push contenant une vraie ligne Match historique.
  prisma(env, ['db', 'execute', '--schema', 'prisma/schema.prisma', '--file', legacy]);
  prisma(env, ['db', 'execute', '--schema', 'prisma/schema.prisma', '--stdin'], `
    INSERT INTO FilmProject (id,title,format,stage,country,languages,runtimeMinutes,budgetEur,synopsis,themes,premiereStatus,updatedAt)
      VALUES ('${project}','Les Voix de Carthage','DOCUMENTARY','DEVELOPMENT','Tunisie','[]',72,120000,'PRIVATE SYNOPSIS','[]','UNPREMIERED',CURRENT_TIMESTAMP);
    INSERT INTO Opportunity (id,type,name,summary,tags,updatedAt)
      VALUES ('legacy-festival','FESTIVAL','Legacy festival','existing data','[]',CURRENT_TIMESTAMP);
    INSERT INTO Match (id,projectId,opportunityId,eligible,score,reasons,warnings,updatedAt)
      VALUES ('existing-match','${project}','legacy-festival',1,82,'[]','[]',CURRENT_TIMESTAMP);
    INSERT INTO Evidence (id,opportunityId,sourceUrl,sourceLabel,confidence)
      VALUES ('existing-evidence','legacy-festival','https://funding-fixtures.org/legacy','Legacy source',1);
  `);
  prisma(env, ['migrate', 'resolve', '--applied', '20261115000000_legacy']);
  prisma(env, ['migrate', 'deploy']);
  prisma(env, ['migrate', 'status']);
  prisma(env, ['migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma',
    '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code']);

  async function startApi() {
    app = await NestFactory.create(AppModule, { logger: false });
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    prismaClient = app.get(PrismaService);
    listenUrl = 'http://127.0.0.1:' + app.getHttpServer().address().port;
  }
  await startApi();

  async function call(path, init) {
    const response = await fetch(listenUrl + path, init);
    return { status: response.status, body: await response.json() };
  }
  const start = (key, body = '{}', headers = {}) => call(prefix + '/funding-runs', {
    method: 'POST', body, headers: { 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}), ...headers },
  });
  async function finish(id) {
    const until = performance.now() + 12_000;
    while (performance.now() < until) {
      const response = await call(prefix + '/funding-runs/' + id);
      assert.equal(response.status, 200);
      if (terminal.has(response.body.status)) return response.body;
      await delay(50);
    }
    assert.fail('Funding job did not finish');
  }
  let reviewed;
  await t.test('returns 202 before the engine finishes and persists distinct states, provenance and historical evaluations', async () => {
    mode = 'blocked';
    const first = await start('first');
    assert.equal(first.status, 202);
    assert.equal(first.body.status, 'QUEUED');
    assert.equal((await start('first')).body.id, first.body.id);
    assert.equal((await start()).body.id, first.body.id);
    assert.equal((await start('different')).status, 409);
    assert.equal((await start(undefined, '{"budget":10}')).status, 400);
    assert.equal((await start(undefined, '{}', { origin: 'https://outside.example.org' })).status, 403);
    while (!release) await delay(20);
    mode = 'success';
    release();
    assert.equal((await finish(first.body.id)).status, 'PARTIAL_SUCCESS');
    assert.deepEqual(calls[0].payload, { project: { country: 'TN', format: 'DOCUMENTARY', stage: 'DEVELOPMENT' } });
    assert.deepEqual(calls[1].payload.project, { projectCountry: 'TN', format: 'DOCUMENTARY', stage: 'DEVELOPMENT',
      budget: { amount: 120000, currency: 'EUR' }, runtimeMinutes: 72 });
    const list = (await call(prefix + '/funding-opportunities')).body;
    assert.deepEqual(new Set(list.map(({ eligibility }) => eligibility)), new Set(['NEEDS_REVIEW', 'ELIGIBLE', 'INELIGIBLE']));
    reviewed = list.find(({ eligibility }) => eligibility === 'NEEDS_REVIEW');
    assert.equal(reviewed.callStatus, 'OPEN');
    assert.equal(reviewed.score, null);
    assert.equal(reviewed.cycle, '2027-review');
    assert.equal(reviewed.rules[0].evidence[0].documentApplicability.edition, '1.0');
    assert.equal(reviewed.evidence.runtimeMin[0].page, 12);
    const detail = (await call(prefix + '/funding-opportunities/' + reviewed.id)).body;
    assert.equal(detail.documents[0].sha256, 'a'.repeat(64));
    assert.equal(detail.program.officialUrl, detail.documents[0].finalUrl);
    assert.equal((await call('/api/projects/another/funding-opportunities/' + reviewed.id)).status, 404);
    assert.equal((await call('/api/projects/another/funding-runs/' + first.body.id)).status, 404);
    assert.equal((await start('first')).body.id, first.body.id);
    await finish((await start('repeat', JSON.stringify({ eligibilityProfile: {
      primaryExploitation: 'TV', directorNationality: 'tn', creativeDocumentary: false, hasCoproduction: true,
    } }))).body.id);
    assert.deepEqual(calls[2].payload, calls[0].payload);
    assert.equal(calls[3].payload.project.directorNationality, 'TN');
    assert.equal(calls[3].payload.project.mandatoryRestrictions['creative-documentary'], false);
    assert.equal(calls[3].payload.project.productionRequirements['has-coproduction'], true);
    assert.equal((await start('invalid', '{"eligibilityProfile":{"fullName":"Private"}}')).status, 400);
    assert.equal(await prismaClient.fundingProgram.count(), 3);
    assert.equal(await prismaClient.fundingCall.count(), 3);
    assert.equal(await prismaClient.fundingEvaluation.count(), 6);
    assert.equal(await prismaClient.fundingDocument.count({ where: { applicability: 'CURRENT', edition: '1.0' } }), 6);
    assert.equal(await prismaClient.match.count(), 1);
    const legacyMatches = (await call('/api/opportunities?projectId=' + project)).body;
    assert.equal(legacyMatches[0].score, 82);
    assert.equal((await call('/api/locations')).status, 200);
    assert.equal((await call('/api/network')).status, 200);
  });

  await t.test('recovers an interrupted lease after restart and serves completed snapshots without inference', async () => {
    const current = await prismaClient.filmProject.findUniqueOrThrow({ where: { id: project } });
    const interrupted = await prismaClient.fundingRun.create({ data: {
      projectId: project, activeProjectId: project, status: 'RUNNING', attempts: 1, leaseToken: 'crashed',
      leaseUntil: new Date(0), input: JSON.parse(JSON.stringify(mapFundingProject(current))),
    } });
    await app.close();
    app = undefined;
    const before = calls.length;
    await startApi();
    assert.equal((await call(prefix + '/funding-opportunities/' + reviewed.id)).body.eligibility, 'NEEDS_REVIEW');
    assert.equal(calls.length, before);
    const recovered = await finish(interrupted.id);
    assert.equal(recovered.status, 'PARTIAL_SUCCESS');
    assert.equal(recovered.attempts, 2);
  });

  await t.test('records Ollama, SearXNG and transport timeouts distinctly and retries expired engine runs', async () => {
    for (const [scenario, code] of [
      ['model-down', 'MODEL_UNAVAILABLE'], ['search-down', 'SEARCH_UNAVAILABLE'], ['timeout', 'FUNDING_ENGINE_TIMEOUT'],
    ]) {
      mode = scenario;
      if (mode === 'timeout') process.env.FUNDING_ANALYSIS_TIMEOUT_MS = '120';
      const failed = await finish((await start(scenario)).body.id);
      assert.equal(failed.status, 'FAILED');
      assert.equal(failed.errorCode, code);
      delete process.env.FUNDING_ANALYSIS_TIMEOUT_MS;
    }
    mode = 'expire';
    const retried = await finish((await start('retry')).body.id);
    assert.equal(retried.status, 'PARTIAL_SUCCESS');
    assert.equal(retried.attempts, 2);
  });

  await t.test('re-evaluates a recent official SQLite capture without contacting Intelligence and rejects stale evidence', async (test) => {
    const now = new Date(capture.evaluatedAt).getTime() + 1_000;
    test.mock.timers.enable({ apis: ['Date'], now });
    const archive = await seedCapture(prismaClient);
    const eacea = 'eacea:tv-online-documentary';
    const originalId = archive.original.evaluations[eacea];
    const original = await call(prefix + '/funding-opportunities/' + originalId);
    assert.equal(original.body.rules.find(({ id }) => id === 'documentary-runtime').status, 'UNKNOWN');
    assert.equal(original.body.questions.length, 3);
    assert.equal(original.body.score, null);
    assert.equal((await start('unknown-source', JSON.stringify({ reuseRunId: randomUUID() }))).status, 404);

    const before = calls.length;
    const submitted = await start('offline-replay', JSON.stringify({
      reuseRunId: archive.original.runId,
      eligibilityProfile: { primaryExploitation: 'TV', creativeDocumentary: true, fundingForProduction: true },
    }));
    assert.equal(submitted.status, 202);
    const done = await finish(submitted.body.id);
    assert.equal(done.status, 'PARTIAL_SUCCESS');
    assert.equal(done.diagnostics.reuseRunId, archive.original.runId);
    assert.equal(done.diagnostics.metrics, undefined);
    assert.equal(calls.length, before);
    const updated = (await call(prefix + '/funding-opportunities')).body.find(({ program }) => program.id === eacea);
    assert.notEqual(updated.id, originalId);
    const runtime = updated.rules.find(({ id }) => id === 'documentary-runtime');
    assert.equal(runtime.status, 'PASS');
    assert.equal(runtime.actual, 72);
    assert.equal(runtime.evidence[0].page, 12);
    assert.equal(updated.eligibility, 'NEEDS_REVIEW');
    assert.equal(updated.score, null);
    assert.ok(updated.reviewBlockers.includes('MANDATORY_INVENTORY_INCOMPLETE'));
    assert.deepEqual(await call(prefix + '/funding-opportunities/' + originalId), original);

    test.mock.timers.setTime(now + 25 * 60 * 60_000);
    const stale = await start('stale', JSON.stringify({ reuseRunId: done.id }));
    assert.equal(stale.status, 409);
    assert.equal(stale.body.message, 'funding_evidence_stale');
    assert.equal(calls.length, before);
  });

  await t.test('also deploys a clean database from migrations', () => {
    const fresh = { DATABASE_URL: 'file:' + join(directory, 'fresh.db').replaceAll('\\', '/') };
    prisma(fresh, ['migrate', 'deploy']);
    prisma(fresh, ['migrate', 'status']);
  });
});
