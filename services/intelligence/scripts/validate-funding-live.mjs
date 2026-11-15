import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { createServer } from '../server.mjs';
import { config } from '../src/config/env.mjs';
import { createFundingExtractor } from '../src/funding/extract-funding.mjs';
import { createFundingWorkflow } from '../src/funding/funding-workflow.mjs';
import { ollamaClient } from '../src/llm/ollama-client.mjs';
import { collectDocument } from '../src/research/web-collector.mjs';

const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--collect-only')) throw new Error('Expected --collect-only or no arguments.');
const collectOnly = args.includes('--collect-only');

function loopbackUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Live validation requires local Ollama and SearXNG endpoints.');
  }
  return url;
}

const ollamaUrl = loopbackUrl(config.ollamaUrl);
const searxngUrl = loopbackUrl(config.searxngUrl);
const captured = new Map();
const captureKey = (url, retrievedAt) => JSON.stringify([url, retrievedAt]);

const analyzeFunding = createFundingWorkflow({
  extract: createFundingExtractor(ollamaClient),
  async collect(...options) {
    const doc = await collectDocument(...options);
    captured.set(captureKey(doc.finalUrl, doc.retrievedAt), doc);
    return doc;
  },
});

async function probe(base, path) {
  try {
    const response = await fetch(new URL(path, base), { redirect: 'error', signal: AbortSignal.timeout(12_000) });
    if (!response.ok) return { status: response.status, body: null };
    return { status: response.status, body: await response.json() };
  } catch (error) {
    return { status: null, body: null, error: error.cause?.code ?? error.name };
  }
}

function confirmCitation(observation) {
  const doc = captured.get(captureKey(observation.sourceUrl, observation.retrievedAt));
  if (!doc || typeof observation.excerpt !== 'string' || !observation.excerpt.trim()) return false;
  const scoped = doc.sections.filter(({ page, section }) => page === observation.page &&
    (!observation.section || section === observation.section));
  return scoped.map(({ text }) => text).join('\n').includes(observation.excerpt);
}

const [tags, version, search] = await Promise.all([
  probe(ollamaUrl, '/api/tags'),
  probe(ollamaUrl, '/api/version'),
  probe(searxngUrl, '/search?q=film+documentary+grant+Tunisia&format=json&language=fr'),
]);
const tag = config.ollamaModel.slice(config.ollamaModel.lastIndexOf('/') + 1).includes(':') ?
  config.ollamaModel : config.ollamaModel + ':latest';
const installed = Array.isArray(tags.body?.models) ?
  tags.body.models.find(({ name, model }) => [name, model].includes(tag)) : null;

const server = createServer({ analyzeFunding });
server.listen(0, '127.0.0.1');
try {
  await once(server, 'listening');
  const started = performance.now();
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/research/funding/analyze', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      project: { country: 'Tunisie', format: 'DOCUMENTARY', stage: 'DEVELOPMENT' },
      options: { collectOnly },
    }),
    signal: AbortSignal.timeout(config.fundingMaxRunMs + 15_000),
  });
  const run = await response.json();
  const analysisMs = Math.round(performance.now() - started);
  if (!response.ok) throw new Error('Funding endpoint HTTP ' + response.status);

  let checkedCitations = 0;
  let citedValues = 0;
  const citationFailures = [];
  const programs = run.results.map(({ programKey, facts, evidence, conflicts, extractionCoverage, callStatus }) => {
    const missingFields = Object.keys(facts).filter((key) => facts[key] === null);
    for (const [field, observations] of Object.entries(evidence)) {
      for (const observation of observations) {
        checkedCitations++;
        if (!confirmCitation(observation)) citationFailures.push({ programKey, field, sourceUrl: observation.sourceUrl });
      }
      if (facts[field] !== null && !observations.some((item) => confirmCitation(item) &&
          JSON.stringify(item.value) === JSON.stringify(facts[field]))) {
        citationFailures.push({ programKey, field, error: 'VALUE_WITHOUT_LITERAL_EVIDENCE' });
      } else if (facts[field] !== null) citedValues++;
    }
    return {
      programKey, nonNullFields: Object.keys(facts).length - missingFields.length,
      missingFields, conflicts, extractionCoverage, callStatus, facts, evidence,
    };
  });
  const withInference = run.documents.filter(({ extractedChunks }) => extractedChunks > 0);
  const organizationCount = new Set(run.documents.filter(({ status }) => status === 'COLLECTED')
    .map(({ sourceRegistryId }) => sourceRegistryId)).size;
  const kinds = [...new Set(withInference.map(({ contentType }) => contentType))];
  const failureCounts = {};
  for (const doc of run.documents) {
    for (const item of doc.extractionErrors ?? []) failureCounts[item.code] = (failureCounts[item.code] ?? 0) + 1;
  }
  const checks = {
    expectedLocalModel: tag === 'qwen3.5:9b' && Boolean(installed?.digest && installed.size > 0),
    searxngReturnsResults: Array.isArray(search.body?.results) && search.body.results.length > 0,
    atLeastThreeOfficialOrganizations: organizationCount >= 3,
    realHtmlAndPdfInferred: !run.demo && kinds.includes('application/pdf') &&
      kinds.some((kind) => ['text/html', 'application/xhtml+xml'].includes(kind)),
    literalEvidenceForExtractedValues: citedValues > 0 && citationFailures.length === 0,
  };
  const report = {
    runId: run.runId, completedAt: new Date().toISOString(),
    status: run.status, mode: run.mode, demo: run.demo, analysisMs,
    providers: {
      ollama: { httpStatus: tags.status, error: tags.error, version: version.body?.version,
        requestedModel: tag, digest: installed?.digest, size: installed?.size, quantization: installed?.details?.quantization_level },
      searxng: { httpStatus: search.status, error: search.error,
        hits: Array.isArray(search.body?.results) ? search.body.results.length : null },
    },
    checks, organizationCount, collectedDomains: run.collectedDomains, checksNeedSemanticReview: true,
    inference: {
      documents: withInference.length, mediaTypes: kinds,
      attempts: run.documents.reduce((sum, doc) => sum + (doc.extractionAttempts ?? 0), 0),
      extractionMs: run.documents.reduce((sum, doc) => sum + (doc.extractionMs ?? 0), 0),
      checkedCitations, citedValues, citationFailures, failureCounts,
    },
    discovery: run.discovery, documents: run.documents, warnings: run.warnings, programs,
  };
  console.log(JSON.stringify(report, null, 2));
  if (collectOnly ? organizationCount < 3 : Object.values(checks).some((check) => !check)) process.exitCode = 1;
} finally {
  server.close();
}
