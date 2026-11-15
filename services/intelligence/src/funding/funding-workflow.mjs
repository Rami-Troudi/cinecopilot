import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { z } from 'zod';
import { IntelligenceError } from '../common/errors.mjs';
import { config } from '../config/env.mjs';
import { fundingSources } from '../config/funding-sources.mjs';
import { buildQueries } from '../research/planner.mjs';
import { searx } from '../research/searxng.mjs';
import { canonicalUrl } from '../research/url-policy.mjs';
import { collectDocument } from '../research/web-collector.mjs';
import { getCallStatus } from './call-status.mjs';
import { documentApplicability, reviewedEdition } from './document-applicability.mjs';
import { evidenceChunks, excerptSection } from './evidence-chunks.mjs';
import { extractFundingFacts } from './extract-funding.mjs';
import { createExtractionCache } from './extraction-cache.mjs';
import { fundingFactsSchema } from './funding-schema.mjs';
import { matchesProgramHeading } from './funding-evidence.mjs';

const inputSchema = z.strictObject({
  project: z.object({
    country: z.string().trim().min(1).max(120),
    format: z.string().trim().min(1).max(40),
    stage: z.string().trim().max(40).optional(),
  }),
  options: z.strictObject({ collectOnly: z.boolean().optional() }).optional(),
});

const temporalFields = new Set(['cycle', 'openDate', 'deadline', 'deadlineTimezone']);
const identityFields = new Set(['name', 'organization', 'cycle']);
const fields = Object.keys(fundingFactsSchema.shape);
const urlFields = new Set(['officialUrl', 'rulesUrl', 'applicationUrl']);

function errorFor(error, code) {
  return error instanceof IntelligenceError ?
    { code: error.code, message: error.message } :
    { code, message: 'The funding step could not be completed.' };
}

function compareKey(value) {
  if (Array.isArray(value)) return JSON.stringify([...new Set(value.map(compareKey))].sort());
  if (typeof value === 'string') return value.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim();
  return JSON.stringify(value);
}

function comparableUrl(fact) {
  try {
    return fact.excerpt.includes(fact.value) && Boolean(canonicalUrl(fact.value));
  } catch {
    return false;
  }
}

function summarize(group, now, demo) {
  const facts = {};
  const currentFacts = {};
  const evidence = Object.fromEntries(fields.map((field) => [field, []]));
  for (const [field, observation] of group.observations) {
    const entries = evidence[field];
    if (!entries.some((item) => item.sourceUrl === observation.sourceUrl && item.page === observation.page &&
        item.excerpt === observation.excerpt && compareKey(item.value) === compareKey(observation.value))) {
      entries.push(observation);
    }
  }
  const conflicts = [];
  const editionConflict = group.currentEditions.size > 1;
  const normalized = (observation) => observation.documentApplicability.status !== 'HISTORICAL' &&
    (!editionConflict || observation.documentApplicability.status !== 'CURRENT') &&
    (observation.page === null || (observation.documentApplicability.status === 'CURRENT' && observation.scopeContext));
  for (const field of fields) {
    // Un PDF lié peut avoir son propre titre et sa propre édition. Garder ses preuves sans
    // laisser ces libellés renommer le programme HTML parent ni fixer son cycle.
    const scoped = evidence[field].filter((observation) => normalized(observation) &&
      !(group.pageUrl && identityFields.has(field) && observation.page !== null));
    const alternatives = new Set(scoped.map(({ value }) => compareKey(value)));
    const current = scoped.filter(({ documentApplicability }) => documentApplicability.status === 'CURRENT');
    if (alternatives.size > 1) conflicts.push(field);
    facts[field] = alternatives.size === 1 ? scoped[0].value : null;
    currentFacts[field] = current.length ? facts[field] : null;
  }

  if (!group.observations.length) return null;
  if (!evidence.name.length && !group.pageUrl && !Object.values(currentFacts).some((value) => value !== null)) return null;
  if (group.requiresFormatEvidence && (!evidence.name.length || !evidence.allowedFormats.length)) return null;
  const ambiguousDates = editionConflict || conflicts.some((field) => temporalFields.has(field)) || group.incomplete;
  const datesShareSource = evidence.openDate.filter(normalized).some((open) =>
    evidence.deadline.some((close) => normalized(close) && close.sourceUrl === open.sourceUrl));
  const callStatus = ambiguousDates || (facts.openDate && !datesShareSource) ?
    'UNKNOWN' : getCallStatus(facts, now);
  return {
    programKey: group.key,
    sourceRegistryId: group.source.id,
    registeredOrganization: group.source.organization,
    sourceQuality: demo ? 'DEMO' : 'OFFICIAL',
    officialProgramUrl: group.pageUrl,
    demo,
    evidenceStatus: editionConflict || conflicts.length ? 'CONFLICT' : 'EXCERPTS_MATCHED',
    extractionCoverage: group.incomplete ? 'PARTIAL' : 'PROCESSED',
    callStatus,
    eligibilityStatus: 'NEEDS_REVIEW',
    facts,
    currentFacts,
    evidence,
    conflicts,
    editionConflict,
  };
}

export function createFundingWorkflow({
  registry = fundingSources,
  search = searx,
  collect = collectDocument,
  extract = extractFundingFacts,
  clock = () => new Date(),
  demo = false,
  maxDocuments = config.fundingMaxDocuments,
  maxChunks = 5,
  maxRunMs = config.fundingMaxRunMs,
  extractionCache = createExtractionCache(),
} = {}) {
  return async function analyze(raw, { signal } = {}) {
    const began = performance.now();
    const input = inputSchema.safeParse(raw);
    if (!input.success) throw new IntelligenceError('INVALID_PROJECT', 'Invalid funding analysis request.', 400);
    const { project, options } = input.data;
    const collectOnly = options?.collectOnly === true;
    const asOf = clock();
    const timeLimit = AbortSignal.timeout(maxRunMs);
    const runSignal = signal ? AbortSignal.any([signal, timeLimit]) : timeLimit;
    const warnings = [];
    const discovered = new Map();
    const discovery = [];
    const queue = [];
    const queued = new Set();
    const documents = [];
    const groups = new Map();
    const identities = new Set();

    function add(rawUrl, source, depth, parentProgramId = null, discoveryPath = { kind: 'REGISTRY' }) {
      let url;
      try {
        url = canonicalUrl(rawUrl);
      } catch {
        return false;
      }
      const role = source.classify(url) ?? (
        source.relatedDocument?.(url, parentProgramId) ? { programId: parentProgramId, directory: false } : null
      );
      if (!role) return false;
      const key = [source.id, role.programId, url.href].join('|');
      if (!queued.has(key)) {
        queued.add(key);
        queue.push({ url: url.href, source, ...role, depth, discoveryPath });
      }
      return true;
    }

    for (const source of registry) for (const url of source.entries) add(url, source, 0);

    const searches = await Promise.allSettled(buildQueries(project, 'FUNDING').map((query) => search(query, runSignal)));
    const searchMs = Math.round(performance.now() - began);
    for (const outcome of searches) {
      if (outcome.status === 'rejected') {
        if (!warnings.some(({ code }) => code === 'SEARCH_UNAVAILABLE')) {
          warnings.push({ code: 'SEARCH_UNAVAILABLE', message: 'SearXNG discovery failed for one or more queries.' });
        }
        continue;
      }
      for (const result of outcome.value) {
        let url;
        try {
          url = canonicalUrl(result.url);
        } catch {
          continue;
        }
        if (discovered.has(url.href)) continue;
        const source = registry.find((entry) => entry.classify(url));
        const role = source?.classify(url);
        discovered.set(url.href, source ?? null);
        discovery.push({ url: url.href, title: result.title, sourceRegistryId: source?.id ?? null,
          status: source ? 'REGISTERED' : 'PENDING_SOURCE_REVIEW',
          kind: role?.archiveNotice ? 'ARCHIVE_CANDIDATE' : role?.reference ? 'REFERENCE' :
            role?.directory ? 'DIRECTORY' : source ? 'PROGRAM_SOURCE' : 'UNREVIEWED' });
      }
    }

    // Les résultats connus partagent le budget avec les liens officiels. Réserver une place à chaque entrée du registre.
    let addedSearchHits = 0;
    for (const [url, source] of discovered) {
      if (addedSearchHits >= 2) break;
      const before = queue.length;
      if (source) add(url, source, 0, null, { kind: 'SEARXNG' });
      if (queue.length > before) addedSearchHits++;
    }

    const collectionStarted = performance.now();
    for (let index = 0; index < queue.length && index < maxDocuments && !runSignal.aborted; index++) {
      const item = queue[index];
      const { source, programId, directory, reference, archiveNotice } = item;
      const groupKey = programId ? source.id + ':' + programId : null;
      const group = groupKey && (groups.get(groupKey) ?? {
        key: groupKey, source, observations: [], pending: [], currentEditions: new Set(), pageUrl: null, incomplete: false,
        requiresFormatEvidence: item.requiresFormatEvidence,
      });
      if (group) groups.set(groupKey, group);
      const report = { requestedUrl: item.url, sourceRegistryId: source.id, programKey: groupKey, directory,
        sourceQuality: demo ? 'DEMO' : 'OFFICIAL', discoveryPath: item.discoveryPath, demo };
      documents.push(report);
      try {
        const document = await collect(item.url, (url) => {
          const redirect = source.classify(url);
          return redirect ? redirect.programId === programId && redirect.directory === directory :
            !directory && Boolean(source.relatedDocument?.(url, programId));
        }, runSignal);
        const { sections, links, ...metadata } = document;
        Object.assign(report, metadata, { status: 'COLLECTED', extractionStatus: 'NOT_REQUESTED' });
        report.applicability = documentApplicability(document, source, programId, asOf);
        const archive = archiveNotice && sections.find(({ text }) => text.includes(archiveNotice));
        if (archive) {
          report.documentKind = 'ARCHIVED_CALL';
          report.callStatus = 'CLOSED';
          report.callStatusEvidence = { excerpt: archiveNotice, page: archive.page, section: archive.section };
          report.extractionStatus = 'SKIPPED_HISTORICAL';
          continue;
        }
        if (reference) {
          report.documentKind = 'REFERENCE';
          report.extractionStatus = 'SKIPPED_REFERENCE';
          continue;
        }
        report.documentKind = directory ? 'DIRECTORY' : 'PROGRAM_SOURCE';
        const hashKey = source.id + '|' + programId + '|sha:' + document.sha256;
        const urlKey = source.id + '|' + programId + '|url:' + document.finalUrl;
        if (identities.has(hashKey) || identities.has(urlKey)) {
          report.status = 'DUPLICATE';
          continue;
        }
        identities.add(hashKey);
        identities.add(urlKey);
        if (group && report.applicability.status === 'CURRENT') {
          const { cycle, edition } = report.applicability;
          group.currentEditions.add(JSON.stringify([cycle, edition]));
        }
        if (group && !directory && !group.pageUrl && document.contentType !== 'application/pdf') {
          group.pageUrl = document.finalUrl;
        }
        if (item.depth < 2) {
          let added = 0;
          for (const link of links) {
            if (added >= 3) break;
            let url;
            try {
              url = canonicalUrl(link.url, document.finalUrl);
            } catch {
              continue;
            }
            const next = source.classify(url);
            const relation = /reglement|règlement|guidelines?|rules|eligib|crit[eè]r|country|countries|notice|pdf/i
              .test(link.label + ' ' + url.pathname);
            const before = queue.length;
            if (directory && !archiveNotice ? next : !directory &&
                (next?.programId === programId || relation && source.relatedDocument?.(url, programId))) {
              add(url.href, source, item.depth + 1, programId, {
                kind: 'OFFICIAL_LINK', sourceUrl: document.finalUrl, label: link.label,
              });
            }
            if (queue.length > before) added++;
          }
        }
        if (!collectOnly && group && !directory) {
          if (report.applicability.status === 'HISTORICAL') {
            report.extractionStatus = 'SKIPPED_HISTORICAL';
            continue;
          }
          const scope = report.applicability.status === 'CURRENT' &&
            reviewedEdition(document, source, programId)?.extractionScope;
          const target = scope && sections.find(({ page, text }) =>
            page === scope.page && text.includes(scope.context) && text.includes(scope.rule));
          let extractionSections = sections;
          if (scope) {
            report.extractionScope = { page: scope.page, fields: Object.keys(scope.fields), context: scope.context };
            extractionSections = target ? [{ ...target, text: scope.context + '\n' + scope.rule }] : [];
          }
          group.pending.push({
            report,
            scope,
            headings: [document.title, sections.find(({ section }) => section)?.section],
            ...evidenceChunks(extractionSections, maxChunks),
          });
        }
      } catch (error) {
        report.status = 'FAILED';
        report.error = errorFor(error, 'SOURCE_UNAVAILABLE');
        if (group && !directory) group.incomplete = true;
      }
    }

    const collectionMs = Math.round(performance.now() - collectionStarted);
    if (queue.length > documents.length) {
      warnings.push({ code: 'COLLECTION_INCOMPLETE', message: 'The collection budget left official documents unchecked.' });
      for (const item of queue.slice(documents.length)) {
        const group = groups.get(item.source.id + ':' + item.programId);
        if (group && !item.directory) group.incomplete = true;
      }
    }

    let unavailable = false;
    // Alterner entre programmes pour qu’un long règlement n’épuise pas tout le budget d’inférence.
    const pending = [];
    for (const group of groups.values()) {
      for (const { report, chunks, truncated, headings, scope } of group.pending) {
        report.extractionStatus = 'PENDING';
        report.extractionErrors = [];
        report.extractedChunks = 0;
        report.informativeChunks = 0;
        report.extractionAttempts = 0;
        report.extractionCacheHits = 0;
        report.extractionMs = 0;
        report.plannedChunks = chunks.length;
        report.truncated = Boolean(report.truncated || truncated);
        pending.push({ group, report, chunks, headings, scope });
      }
    }
    for (let index = 0; index < maxChunks; index++) {
      for (const { group, report, chunks, headings, scope } of pending) {
        const chunk = chunks[index];
        if (!chunk || runSignal.aborted) continue;
        const cacheKey = extractionCache.key(report, chunk, scope);
        const cached = extractionCache.get(cacheKey);
        if (unavailable && !cached) continue;
        const started = performance.now();
        if (cached) report.extractionCacheHits++;
        else report.extractionAttempts++;
        try {
          const extraction = cached ?? await extract(chunk.text, {
            sourceUrl: report.finalUrl, retrievedAt: report.retrievedAt, demo, page: chunk.page,
          }, { signal: runSignal, eligibilityContext: scope?.context,
            allowedFields: scope?.limitPrompt ? Object.keys(scope.fields) : undefined });
          const { facts, rejectedFields = [] } = extraction;
          const extractedAt = cached?.extractedAt ?? clock().toISOString();
          report.extractionErrors.push(...rejectedFields);
          const verifiedAt = clock().toISOString();
          const previousObservations = group.observations.length;
          for (const [field, fact] of Object.entries(facts)) {
            if (!fact) continue;
            if (scope && (!Object.hasOwn(scope.fields, field) ||
                compareKey(scope.fields[field]) !== compareKey(fact.value) ||
                !scope.rule.includes(fact.excerpt) ||
                (field === 'runtimeMin' && !/minimum\s+\d+\s+minutes\b/i.test(fact.excerpt)) ||
                (field === 'allowedFormats' && !/\bcreative documentaries\b/i.test(fact.excerpt)) ||
                (scope.requiredExcerpt?.[field] && !fact.excerpt.includes(scope.requiredExcerpt[field])))) {
              report.extractionErrors.push({ code: 'EVIDENCE_MISMATCH', message: field + ': Claim exceeds the reviewed topic or scope.' });
              continue;
            }
            if (field === 'name' && chunk.page === null && !matchesProgramHeading(fact.value, headings)) {
              report.extractionErrors.push({ code: 'EVIDENCE_MISMATCH', message: 'The name does not match the program heading.' });
              continue;
            }
            if (urlFields.has(field) && !comparableUrl(fact)) {
              report.extractionErrors.push({ code: 'EVIDENCE_MISMATCH', message: 'An extracted URL is missing from its citation or is not public.' });
              continue;
            }
            group.observations.push([field, {
              ...fact,
              sourceUrl: report.finalUrl,
              retrievedAt: report.retrievedAt,
              verifiedAt,
              extractedAt,
              page: chunk.page,
              section: excerptSection(chunk, fact.excerpt),
              documentApplicability: report.applicability,
              ...(scope ? { scopeContext: { page: scope.page, excerpt: scope.context, rule: scope.rule } } : {}),
            }]);
          }
          report.extractedChunks++;
          if (group.observations.length > previousObservations) {
            report.informativeChunks++;
            if (!cached) extractionCache.set(cacheKey, { facts, rejectedFields, extractedAt });
          }
        } catch (error) {
          const detail = errorFor(error, 'EXTRACTION_INVALID');
          report.extractionErrors.push(detail);
          if (detail.code === 'MODEL_UNAVAILABLE') unavailable = true;
        } finally {
          if (!cached) report.extractionMs += Math.round(performance.now() - started);
        }
      }
    }

    for (const { group, report } of pending) {
      if (report.extractedChunks < report.plannedChunks && !report.extractionErrors.length) {
        report.extractionErrors.push(unavailable ?
          { code: 'MODEL_UNAVAILABLE', message: 'Ollama could not complete extraction during this run.' } :
          { code: 'ANALYSIS_TIMEOUT', message: 'The analysis budget left this document unprocessed.' });
      }
      const partial = Boolean(report.extractionScope) || report.truncated ||
        report.extractedChunks < report.plannedChunks || report.extractionErrors.length > 0;
      report.extractionStatus = report.extractedChunks ? (partial ? 'PARTIAL' : 'EXTRACTED') : 'FAILED';
      group.incomplete ||= partial;
    }

    const results = [...groups.values()].map((group) => summarize(group, asOf.getTime(), demo)).filter(Boolean);
    const succeeded = documents.filter(({ status }) => status === 'COLLECTED').length;
    const failed = documents.filter(({ status }) => status === 'FAILED').length;
    const collectedDomains = [...new Set(documents.filter(({ status }) => status === 'COLLECTED')
      .map(({ finalUrl }) => new URL(finalUrl).hostname))].sort();
    const extractionProblems = documents.some(({ extractionStatus }) => ['PARTIAL', 'FAILED'].includes(extractionStatus));
    const incomplete = failed || warnings.length || extractionProblems ||
      results.some(({ conflicts, editionConflict }) => conflicts.length || editionConflict);
    const status = !succeeded ? 'FAILED' : incomplete ? 'PARTIAL_SUCCESS' :
      !collectOnly && !results.length ? 'NO_EXTRACTED_OPPORTUNITIES' : 'SUCCESS';
    const discoveredPrograms = [...new Set(queue.filter(({ directory, programId }) => !directory && programId)
      .map(({ source, programId }) => source.id + ':' + programId))];
    return {
      runId: randomUUID(), status, mode: collectOnly ? 'COLLECT_ONLY' : 'ANALYZE', demo,
      checkedSources: documents.length, succeeded, failed, collectedDomains, warnings, discovery, documents, results,
      metrics: { totalMs: Math.round(performance.now() - began), searchMs, collectionMs,
        discoveredPrograms, evaluatedCandidates: results.length,
        modelRequests: documents.reduce((total, doc) => total + (doc.extractionAttempts ?? 0), 0),
        cacheHits: documents.reduce((total, doc) => total + (doc.extractionCacheHits ?? 0), 0),
        modelMs: documents.reduce((total, doc) => total + (doc.extractionMs ?? 0), 0) },
    };
  };
}
