import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import { test } from 'node:test';
import { createServer } from '../server.mjs';
import { fundingSources } from '../src/config/funding-sources.mjs';
import { createExtractionCache } from '../src/funding/extraction-cache.mjs';
import { fundingFactsSchema } from '../src/funding/funding-schema.mjs';
import { createFundingExtractor } from '../src/funding/extract-funding.mjs';
import { createOllamaClient } from '../src/llm/ollama-client.mjs';
import { createFundingWorkflow } from '../src/funding/funding-workflow.mjs';
import { getCallStatus } from '../src/funding/call-status.mjs';
import { createCollector } from '../src/research/web-collector.mjs';
import { createPublicHttp, requestPinned } from '../src/research/public-http.mjs';
import { canonicalUrl } from '../src/research/url-policy.mjs';

const now = () => new Date('2026-11-14T12:00:00Z');
const fixture = (name) => readFile(new URL('./fixtures/funding/' + name, import.meta.url));
const afac = 'https://www.arabculturefund.org/Programs/7/';
const idfa = 'https://professionals.idfa.nl/en/training-funding/funding/fonds-idfa-bertha-classic/';
const pdf = 'https://cdn2.assets-servd.host/idfa-cms/production/uploads/Professionals-Training-and-Funding/IBF-Classic-Demo.pdf';
const iffr = 'https://iffr.com/en/hubert-bals-fund/funding-schemes';
const nullFacts = Object.fromEntries(Object.keys(fundingFactsSchema.shape).map((key) => [key, null]));
const cited = (value, excerpt = value) => ({ value, excerpt });

function qwenFixture(text) {
  if (text.includes('Programme documentaire')) return {
    name: cited('Programme documentaire de démonstration AFAC'),
    allowedFormats: cited(['DOCUMENTARY'], 'Les films documentaires sont admissibles.'),
    deadline: cited('2026-04-15', 'La date limite est le 15 avril 2026.'),
  };
  if (text.includes('IBF Classic Demo')) return {
    name: cited('IBF Classic Demo'),
    deadline: cited('2026-12-31', 'The deadline is December 31, 2026.'),
  };
  if (text.includes('The deadline is December 15, 2026.')) return {
    deadline: cited('2026-12-15', 'The deadline is December 15, 2026.'),
  };
  if (text.includes('Tunisian residents are eligible.')) return {
    requiredResidence: cited('Tunisia', 'Tunisian residents are eligible.'),
  };
  if (text.includes('Hubert Bals Development Demo')) return {
    name: cited('Hubert Bals Development Demo'),
    allowedStages: cited(['DEVELOPMENT'], 'Development projects can apply.'),
    requiredDocuments: cited(['project treatment'], 'Applications require a project treatment.'),
  };
  if (text.includes('Additional film programme demo')) return {
    name: cited('Additional film programme demo'),
    allowedFormats: cited(['DOCUMENTARY'], 'Documentary films can apply.'),
  };
  return {};
}

async function environment({ searchFails = false, modelFails = false, singleModelError = false, inventQuote = false, extraDiscovery = false } = {}) {
  const responses = new Map([
    [afac, ['text/html; charset=utf-8', await fixture('afac-demo.html')]],
    [idfa, ['text/html', await fixture('idfa-demo.html')]],
    [pdf, ['application/pdf', await fixture('ibf-demo.pdf')]],
    [pdf.replace('Demo.pdf', 'Copy.pdf'), ['application/pdf', await fixture('ibf-demo.pdf')]],
    [iffr, ['text/html', await fixture('iffr-demo.html')]],
    [iffr + '/demo-development', ['text/html', await fixture('iffr-development-demo.html')]],
    ['https://iffr.com/media/demo-invalid.pdf', ['application/pdf', Buffer.from('%PDF-1.7\nbroken')]],
    ['https://www.arabculturefund.org/Programs/99/', ['text/html',
      Buffer.from('<h1>Additional film programme demo</h1><p>Documentary films can apply.</p>')]],
  ]);
  const registry = fundingSources.filter(({ id }) => ['afac', 'idfa', 'iffr'].includes(id));
  const requests = [];
  const queries = [];
  let modelCalls = 0;
  const http = createPublicHttp({
    resolve: async () => [{ address: '93.184.215.14', family: 4 }],
    request: async (url, pinned) => {
      assert.equal(pinned.address, '93.184.215.14');
      requests.push(url.href);
      const item = responses.get(url.href);
      if (!item) return { status: 404, headers: {}, body: Buffer.alloc(0) };
      return { status: 200, headers: { 'content-type': item[0] }, body: item[1] };
    },
  });
  const extract = createFundingExtractor(createOllamaClient({
    fetchImpl: async (url, request) => {
      assert.equal(url.pathname, '/api/chat');
      modelCalls++;
      if (modelFails) throw new Error('Ollama offline');
      if (singleModelError && modelCalls === 1) return Response.json({ error: 'Generation failed' }, { status: 500 });
      const payload = JSON.parse(request.body);
      const text = payload.messages[1].content;
      assert.doesNotMatch(text, /PRIVATE_|fake script content|Private navigation slogan/);
      const facts = { ...nullFacts, ...qwenFixture(text) };
      if (inventQuote && facts.name?.value.includes('AFAC')) {
        facts.allowedFormats.excerpt = 'This sentence was never published.';
      }
      return Response.json({ done: true, message: { content: JSON.stringify(facts) } });
    },
  }));
  const analyze = createFundingWorkflow({
    registry, collect: createCollector({ http, clock: now, minIntervalMs: 0 }), extract, clock: now,
    demo: true,
    search: async (query) => {
      queries.push(query);
      if (searchFails) throw new Error('offline');
      return [
        { url: afac + '?utm_source=test#apply', title: 'same program' },
        { url: 'https://another-film-fund.org/open-call', title: 'pending official review' },
        ...(extraDiscovery ? [{ url: 'https://www.arabculturefund.org/Programs/99/', title: 'New candidate' }] : []),
      ];
    },
  });
  return { analyze, requests, queries, modelCalls: () => modelCalls };
}

const project = {
  format: 'DOCUMENTARY', stage: 'DEVELOPMENT', country: 'Tunisie',
  title: 'PRIVATE_TITLE', synopsis: 'PRIVATE_SYNOPSIS', budgetEur: 123456,
};

test('collecte des sources HTML et PDF distinctes pour un documentaire tunisien en gardant preuves et incertitudes', async () => {
  const { analyze, requests, queries } = await environment();
  const run = await analyze({ project });
  assert.equal(run.status, 'PARTIAL_SUCCESS');
  assert.equal(run.demo, true);
  assert.equal(run.results.length, 3);
  assert.equal(run.collectedDomains.length, 4);
  assert.ok(run.results.every((item) => item.demo && item.eligibilityStatus === 'NEEDS_REVIEW'));
  assert.doesNotMatch(queries.join(' '), /PRIVATE_|123456/);
  assert.match(queries[0], /Tunisie DOCUMENTARY DEVELOPMENT/);
  assert.equal(requests.filter((url) => url === afac).length, 1);
  assert.equal(requests.filter((url) => url === iffr + '/demo-development').length, 1);
  assert.ok(!requests.some((url) => url.includes('another-film-fund')));
  assert.equal(run.discovery.find(({ sourceRegistryId }) => !sourceRegistryId).status, 'PENDING_SOURCE_REVIEW');

  const bySource = new Map(run.results.map((result) => [result.sourceRegistryId, result]));
  assert.equal(bySource.get('afac').callStatus, 'CLOSED');
  assert.equal(bySource.get('afac').facts.requiredDirectorNationality, null);
  assert.equal(bySource.get('afac').evidence.allowedFormats[0].section, 'Admissibilité');
  assert.equal(bySource.get('afac').evidence.allowedFormats[0].verifiedAt, now().toISOString());
  const idfaResult = bySource.get('idfa');
  assert.equal(idfaResult.callStatus, 'UNKNOWN');
  assert.equal(idfaResult.evidenceStatus, 'EXCERPTS_MATCHED');
  assert.equal(idfaResult.facts.deadline, '2026-12-31');
  assert.equal(idfaResult.currentFacts.deadline, null);
  assert.equal(idfaResult.evidence.deadline.length, 2);
  assert.equal(idfaResult.evidence.deadline.find(({ page }) => page !== null).page, 1);
  assert.equal(idfaResult.evidence.requiredResidence[0].page, 2);
  assert.equal(idfaResult.evidence.requiredResidence[0].sourceUrl, pdf);
  assert.equal(idfaResult.evidence.requiredResidence[0].documentApplicability.status, 'UNKNOWN');
  assert.equal(idfaResult.facts.requiredResidence, null);
  assert.equal(run.documents.find(({ requestedUrl }) => requestedUrl.endsWith('Classic-Copy.pdf')).status, 'DUPLICATE');
  assert.equal(run.documents.find(({ requestedUrl }) => requestedUrl.endsWith('/demo-closed')).error.code, 'SOURCE_UNAVAILABLE');
  assert.equal(run.documents.find(({ requestedUrl }) => requestedUrl.endsWith('demo-invalid.pdf')).error.code, 'SOURCE_UNREADABLE');
});

test('réutilise les documents en cache à la collecte suivante tout en revalidant l’applicabilité', async () => {
  const { analyze, requests } = await environment();
  const input = { project, options: { collectOnly: true } };
  const first = await analyze(input);
  const second = await analyze(input);
  const firstPdf = first.documents.find(({ finalUrl }) => finalUrl === pdf);
  const secondPdf = second.documents.find(({ finalUrl }) => finalUrl === pdf);
  assert.equal(requests.filter((url) => url === pdf).length, 1);
  assert.equal(secondPdf.cached, true);
  assert.equal(secondPdf.sha256, firstPdf.sha256);
  assert.deepEqual(secondPdf.applicability, firstPdf.applicability);
});

test('réutilise une extraction validée à preuves identiques et économise des requêtes au modèle', async () => {
  const { analyze, modelCalls } = await environment();
  const first = await analyze({ project });
  const before = modelCalls();
  const second = await analyze({ project });
  assert.ok(first.metrics.modelRequests > 0);
  assert.equal(second.metrics.modelRequests, modelCalls() - before);
  assert.ok(second.metrics.cacheHits > 0);
  assert.ok(second.metrics.modelRequests < first.metrics.modelRequests);
  assert.deepEqual(second.results.map(({ facts, evidence }) => ({ facts, evidence })),
    first.results.map(({ facts, evidence }) => ({ facts, evidence })));
});

test('le cache d’extraction expire et distingue les documents modifiés et les consignes de périmètre', () => {
  let time = 100;
  const cache = createExtractionCache({ ttlMs: 1000, clock: () => time });
  const document = { finalUrl: afac, sha256: 'original' };
  const chunk = { page: null, text: 'Documentary films can apply.' };
  const key = cache.key(document, chunk);
  const payload = { facts: { ...nullFacts, allowedFormats: cited(['DOCUMENTARY'], chunk.text) } };
  cache.set(key, payload);
  assert.equal(cache.get(key), payload);
  assert.equal(cache.get(cache.key({ ...document, sha256: 'revised' }, chunk)), undefined);
  assert.equal(cache.get(cache.key(document, chunk, { limitPrompt: true, fields: { allowedFormats: [] } })), undefined);
  time += 1000;
  assert.equal(cache.get(key), undefined);
  cache.set(key, { facts: nullFacts });
  assert.equal(cache.get(key), undefined);
});

test('collecte les archives et références officielles sans les compter comme opportunités', async () => {
  const real = fundingSources.filter(({ id }) => ['cnc', 'oif'].includes(id));
  const registry = real.map((source) => ({ ...source, entries: source.entries.filter((url) =>
    source.classify(new URL(url)).archiveNotice || source.classify(new URL(url)).reference) }));
  const analyze = createFundingWorkflow({
    registry, search: async () => [],
    collect: async (url) => ({
      finalUrl: url, retrievedAt: now().toISOString(), sha256: 'f'.repeat(64), links: [], contentType: 'text/html',
      sections: [{ page: null, section: 'Prochaines Commissions', text: 'Le fonds est désormais clos.' }],
    }),
    extract: async () => assert.fail('Archive and reference documents should skip Qwen'),
  });
  const run = await analyze({ project });
  assert.deepEqual(run.metrics.discoveredPrograms, []);
  assert.deepEqual(run.results, []);
  assert.equal(run.documents.find(({ documentKind }) => documentKind === 'ARCHIVED_CALL').callStatus, 'CLOSED');
  assert.equal(run.documents.find(({ documentKind }) => documentKind === 'REFERENCE').extractionStatus, 'SKIPPED_REFERENCE');
});

test('découvre un programme audiovisuel supplémentaire sur un périmètre enregistré grâce à SearXNG', async () => {
  const { analyze } = await environment({ extraDiscovery: true });
  const run = await analyze({ project });
  const result = run.results.find(({ programKey }) => programKey === 'afac:program-99');
  assert.equal(result.facts.name, 'Additional film programme demo');
  assert.equal(run.documents.find(({ programKey }) => programKey === result.programKey).discoveryPath.kind, 'SEARXNG');
});

test('consigne une preuve inventée et traite quand même les autres sources', async () => {
  const { analyze } = await environment({ inventQuote: true });
  const run = await analyze({ project });
  assert.equal(run.results.length, 3);
  const afacResult = run.results.find(({ sourceRegistryId }) => sourceRegistryId === 'afac');
  assert.equal(afacResult.facts.allowedFormats, null);
  assert.equal(afacResult.extractionCoverage, 'PARTIAL');
  assert.equal(run.documents.find(({ requestedUrl }) => requestedUrl === afac).extractionErrors[0].code, 'EVIDENCE_MISMATCH');
});

test('sans Ollama ni SearXNG, la collecte réelle se fait sans faits inférés', async () => {
  const { analyze, modelCalls } = await environment({ modelFails: true, searchFails: true });
  const run = await analyze({ project });
  assert.equal(run.status, 'PARTIAL_SUCCESS');
  assert.equal(modelCalls(), 1);
  assert.equal(run.results.length, 0);
  assert.equal(run.warnings[0].code, 'SEARCH_UNAVAILABLE');
  assert.equal(run.documents.find(({ requestedUrl }) => requestedUrl === idfa).extractionErrors[0].code, 'MODEL_UNAVAILABLE');
  assert.ok(run.succeeded >= 3);
});

test('continue avec les autres documents quand Ollama refuse une requête', async () => {
  const { analyze, modelCalls } = await environment({ singleModelError: true });
  const run = await analyze({ project });
  assert.ok(modelCalls() > 1);
  assert.equal(run.results.length, 2);
  const failed = run.documents.find(({ requestedUrl }) => requestedUrl === afac);
  assert.equal(failed.extractionErrors[0].code, 'MODEL_REQUEST_FAILED');
  assert.match(failed.extractionErrors[0].message, /HTTP 500/);
});

test('le mode collecte seule est disponible sans solliciter Qwen', async (t) => {
  const { analyze, modelCalls } = await environment();
  const server = createServer({ analyzeFunding: analyze });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;

  const url = 'http://127.0.0.1:' + server.address().port + '/research/funding/analyze';
  async function post(payload) {
    return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  }
  const invalid = await post({ project, options: { url: 'https://another-film-fund.org' } });
  assert.equal(invalid.status, 400);
  const response = await post({ project, options: { collectOnly: true } });
  assert.equal(response.status, 200);
  const run = await response.json();
  assert.equal(run.mode, 'COLLECT_ONLY');
  assert.deepEqual(run.results, []);
  assert.equal(modelCalls(), 0);
  assert.equal(run.documents.find(({ finalUrl }) => finalUrl === pdf).contentType, 'application/pdf');
});

test('le statut d’appel suit des fenêtres de dates explicites et reste inconnu aux limites incertaines', () => {
  assert.equal(getCallStatus({ openDate: '2026-11-18', deadline: '2026-12-10' }, now()), 'UPCOMING');
  assert.equal(getCallStatus({ openDate: '2026-11-01', deadline: '2026-12-10' }, now()), 'OPEN');
  assert.equal(getCallStatus({ openDate: '2026-11-14', deadline: '2026-12-10' }, now()), 'UNKNOWN');
  assert.equal(getCallStatus({ deadline: '2026-12-10' }, now()), 'UNKNOWN');
  assert.equal(getCallStatus({ deadline: '2026-02' }, now()), 'UNKNOWN');
  assert.equal(getCallStatus({ openDate: '2026-12-20', deadline: '2026-12-10' }, now()), 'UNKNOWN');
  assert.equal(getCallStatus({ openDate: '2026-11-14T00:00:00+01:00', deadline: '2026-11-14T17:00:00+01:00' }, now()), 'OPEN');
});

test('rejette les adresses privées, les réponses DNS mixtes et les redirections vers des destinations bloquées', async () => {
  for (const url of [
    'file:///rules.pdf', 'http://127.1/rules', 'http://2130706433/rules', 'http://[::ffff:127.0.0.1]/rules',
    'http://169.254.169.254/', 'http://100.64.0.1/', 'http://10.0.0.1/', 'http://[fd00::1]/',
    'https://user:password@public-fund.org/', 'https://public-fund.org:8080/',
  ]) assert.throws(() => canonicalUrl(url), { code: 'URL_BLOCKED' });

  const options = { maxBytes: 1000, signal: AbortSignal.timeout(1000), authorize() {} };
  for (const ip of ['10.0.0.2', '::1', 'fe80::1', '2001:db8::1', '::ffff:8.8.8.8']) {
    const mixed = createPublicHttp({
      resolve: async () => [{ address: '93.184.215.14', family: 4 }, { address: ip, family: 6 }],
      request: () => assert.fail('Unsafe DNS result was used'),
    });
    await assert.rejects(mixed('https://public-fund.org/', options), { code: 'URL_BLOCKED' });
  }

  let requests = 0;
  const redirected = createPublicHttp({
    resolve: async () => [{ address: '93.184.215.14', family: 4 }],
    request: async () => {
      requests++;
      return { status: 302, headers: { location: 'http://127.0.0.1/' } };
    },
  });
  await assert.rejects(redirected('https://public-fund.org/', options), { code: 'URL_BLOCKED' });
  assert.equal(requests, 1);
});

test('respecte robots.txt et ne demande jamais un chemin interdit', async () => {
  const calls = [];
  const http = createPublicHttp({
    resolve: async () => [{ address: '93.184.215.14', family: 4 }],
    request: async (url) => {
      calls.push(url.pathname);
      return { status: 200, headers: { 'content-type': 'text/plain' },
        body: Buffer.from('User-agent: *\nDisallow: /members/\n') };
    },
  });
  const collect = createCollector({ http, minIntervalMs: 0 });
  await assert.rejects(collect('https://public-fund.org/members/rules', () => true), { code: 'SOURCE_ACCESS_RESTRICTED' });
  assert.deepEqual(calls, ['/robots.txt']);
});

test('réutilise un texte récent en gardant sa date de collecte et son périmètre d’origine', async () => {
  let current = now();
  let docs = 0;
  const http = createPublicHttp({
    resolve: async () => [{ address: '93.184.215.14', family: 4 }],
    request: async (url) => {
      if (url.pathname === '/robots.txt') return { status: 404 };
      docs++;
      return { status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from('<p>Rules.</p>') };
    },
  });
  const collect = createCollector({ http, minIntervalMs: 0, cacheTtlMs: 1000, clock: () => current });
  const source = 'https://public-fund.org/rules';
  const first = await collect(source, () => true);
  current = new Date(current.getTime() + 500);
  const hit = await collect(source, () => true);
  assert.equal(hit.retrievedAt, first.retrievedAt);
  assert.equal(hit.cached, true);
  assert.equal(docs, 1);
  await assert.rejects(collect(source, () => false), { code: 'URL_BLOCKED' });
  current = new Date(current.getTime() + 600);
  assert.equal((await collect(source, () => true)).cached, false);
  assert.equal(docs, 2);
});

test('borne la taille des réponses et interrompt un transport lent en boucle locale', async (t) => {
  const server = http.createServer((req, res) => {
    if (req.url === '/slow') return;
    res.writeHead(200, { 'content-type': 'text/html' });
    res.write('12345678');
    res.end('12345678');
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  const origin = 'http://127.0.0.1:' + server.address().port;
  const pin = { address: '127.0.0.1', family: 4 };
  await assert.rejects(requestPinned(new URL(origin), pin, AbortSignal.timeout(2000), 10), { code: 'SOURCE_TOO_LARGE' });
  await assert.rejects(requestPinned(new URL(origin + '/slow'), pin, AbortSignal.timeout(50), 100), { code: 'ABORT_ERR' });
});
