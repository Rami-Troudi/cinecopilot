import { once } from 'node:events';
import { request } from 'node:http';
import { performance } from 'node:perf_hooks';
import { createServer } from '../server.mjs';
import { config } from '../src/config/env.mjs';
import { createFundingExtractor } from '../src/funding/extract-funding.mjs';
import { createFundingWorkflow } from '../src/funding/funding-workflow.mjs';
import { ollamaClient } from '../src/llm/ollama-client.mjs';
import { collectDocument } from '../src/research/web-collector.mjs';

const args = process.argv.slice(2);
if (args.some((arg) => !['--collect-only', '--compare-cache'].includes(arg))) throw new Error('Unknown validation option.');
const collectOnly = args.includes('--collect-only');
const compareCache = args.includes('--compare-cache');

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

function confirmReviewedScope(observation) {
  const edition = observation.documentApplicability;
  const scope = observation.scopeContext;
  if (!scope || edition.status !== 'CURRENT' || !edition.edition || !edition.cycle ||
      edition.officialUrl !== observation.sourceUrl || edition.retrievedAt !== observation.retrievedAt ||
      scope.page !== observation.page || !scope.rule.includes(observation.excerpt)) return false;
  const confirmPassage = (passage) => confirmCitation({
    sourceUrl: observation.sourceUrl, retrievedAt: observation.retrievedAt, ...passage,
  });
  return edition.evidence.length > 0 && edition.evidence.every(confirmPassage) &&
    confirmPassage(scope) && confirmPassage({ page: scope.page, excerpt: scope.rule });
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
  const cold = await audit();
  if (!compareCache) console.log(JSON.stringify(cold, null, 2));
  else {
    const warm = await audit();
    console.log(JSON.stringify({ cold, warm }, null, 2));
  }
} finally {
  server.close();
}

async function post(path, payload) {
  const body = JSON.stringify(payload);
  // L’analyse répond une seule fois à la fin. Fetch a un délai d’en-têtes distinct.
  const response = await new Promise((resolve, reject) => {
    const call = request('http://127.0.0.1:' + server.address().port + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
      signal: AbortSignal.timeout(config.fundingMaxRunMs + 15_000),
    }, resolve);
    call.once('error', reject);
    call.end(body);
  });
  if (response.statusCode !== 200) {
    response.resume();
    throw new Error('Funding endpoint HTTP ' + response.statusCode);
  }
  response.setEncoding('utf8');
  let responseBody = '';
  for await (const chunk of response) responseBody += chunk;
  return JSON.parse(responseBody);
}

async function audit() {
  const started = performance.now();
  const run = await post('/research/funding/analyze', {
    project: { country: 'Tunisie', format: 'DOCUMENTARY', stage: 'DEVELOPMENT' },
    options: { collectOnly },
  });
  const analysisMs = Math.round(performance.now() - started);
  const evaluation = collectOnly ? null : await post('/research/funding/evaluate', {
    runId: run.runId, project: { projectCountry: 'TN', format: 'DOCUMENTARY', stage: 'DEVELOPMENT', runtimeMinutes: 72 },
  });

  let checkedCitations = 0;
  let citedValues = 0;
  const citationFailures = [];
  const citedOrganizations = new Set();
  const citedMediaTypes = new Set();
  const currentPdfEligibility = [];
  const programs = run.results.map(({ programKey, sourceRegistryId, facts, currentFacts, evidence, conflicts, editionConflict, extractionCoverage, callStatus }) => {
    const missingFields = Object.keys(facts).filter((key) => facts[key] === null);
    for (const [field, observations] of Object.entries(evidence)) {
      for (const observation of observations) {
        checkedCitations++;
        if (!confirmCitation(observation)) citationFailures.push({ programKey, field, sourceUrl: observation.sourceUrl });
      }
      if (facts[field] === null) continue;
      const cited = observations.filter((item) => confirmCitation(item) && !(editionConflict && item.documentApplicability.status === 'CURRENT') &&
        item.documentApplicability.status !== 'HISTORICAL' &&
        ((item.page === null && !item.scopeContext) || confirmReviewedScope(item)) &&
        JSON.stringify(item.value) === JSON.stringify(facts[field]));
      if (!cited.length) {
        citationFailures.push({ programKey, field, error: 'VALUE_WITHOUT_LITERAL_EVIDENCE' });
      } else {
        citedValues++;
        citedOrganizations.add(sourceRegistryId);
        for (const item of cited) {
          const doc = captured.get(captureKey(item.sourceUrl, item.retrievedAt));
          citedMediaTypes.add(doc.contentType);
          if (['runtimeMin', 'runtimeMax', 'allowedFormats', 'allowedStages', 'legalEntityRequirement',
            'requiredDirectorNationality', 'requiredResidence', 'allowedApplicantCountries',
            'allowedProjectCountries', 'coproductionRestrictions'].includes(field) &&
            doc.contentType === 'application/pdf' && confirmReviewedScope(item) &&
            JSON.stringify(item.value) === JSON.stringify(currentFacts[field])) {
            currentPdfEligibility.push({ programKey, field, ...item });
          }
        }
      }
    }
    return {
      programKey, sourceRegistryId, nonNullFields: Object.keys(facts).length - missingFields.length,
      missingFields, conflicts, editionConflict, extractionCoverage, callStatus, facts, currentFacts, evidence,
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
    atLeastThreeOfficialOrganizations: (collectOnly ? organizationCount : citedOrganizations.size) >= 3,
    realHtmlAndPdfInferred: !run.demo && kinds.includes('application/pdf') &&
      kinds.some((kind) => ['text/html', 'application/xhtml+xml'].includes(kind)),
    literalFactsFromHtmlAndPdf: citedMediaTypes.has('application/pdf') &&
      [...citedMediaTypes].some((kind) => ['text/html', 'application/xhtml+xml'].includes(kind)),
    literalEvidenceForExtractedValues: citedValues > 0 && citationFailures.length === 0,
    currentEditionPdfEligibility: currentPdfEligibility.length > 0,
  };
  const runtime = await probe(ollamaUrl, '/api/ps');
  const running = Array.isArray(runtime.body?.models) ?
    runtime.body.models.find((item) => [item.name, item.model].includes(tag)) : null;
  const report = {
    runId: run.runId, completedAt: new Date().toISOString(),
    status: run.status, mode: run.mode, demo: run.demo, analysisMs,
    providers: {
      ollama: { httpStatus: tags.status, error: tags.error, version: version.body?.version,
        requestedModel: tag, digest: installed?.digest, size: installed?.size, quantization: installed?.details?.quantization_level,
        requestedContextTokens: config.fundingOllamaContextTokens, loadedContextTokens: running?.context_length,
        modelAllocationBytes: running?.size, gpuAllocationBytes: running?.size_vram },
      searxng: { httpStatus: search.status, error: search.error,
        hits: Array.isArray(search.body?.results) ? search.body.results.length : null },
    },
    checks, organizationCount, collectedDomains: run.collectedDomains, checksNeedSemanticReview: true, currentPdfEligibility,
    inference: {
      documents: withInference.length, mediaTypes: kinds,
      citedOrganizations: [...citedOrganizations], citedMediaTypes: [...citedMediaTypes],
      attempts: run.documents.reduce((sum, doc) => sum + (doc.extractionAttempts ?? 0), 0),
      cacheHits: run.metrics.cacheHits,
      validatedChunks: run.documents.reduce((sum, doc) => sum + (doc.extractedChunks ?? 0), 0),
      informativeChunks: run.documents.reduce((sum, doc) => sum + (doc.informativeChunks ?? 0), 0),
      extractionMs: run.documents.reduce((sum, doc) => sum + (doc.extractionMs ?? 0), 0),
      checkedCitations, citedValues, citationFailures, failureCounts,
    },
    discovery: run.discovery, documents: run.documents, warnings: run.warnings, programs, metrics: run.metrics, evaluation,
  };
  if (collectOnly ? organizationCount < 3 : Object.values(checks).some((check) => !check)) process.exitCode = 1;
  return report;
}
