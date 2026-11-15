import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import robotsParser from 'robots-parser';
import { IntelligenceError } from '../common/errors.mjs';
import { config } from '../config/env.mjs';
import { canonicalUrl } from './url-policy.mjs';
import { createPublicHttp, robotName } from './public-http.mjs';
import { parseDocument } from './document-text.mjs';

const POLICY_TTL = 15 * 60_000;
const MAX_ORIGINS = 64;
const ROBOTS_BYTES = 512_000;
const CACHE_ENTRIES = 24;
const MAX_CACHE_ENTRY_BYTES = 1_000_000;

function denied(message = 'Access is disallowed by robots.txt.') {
  return new IntelligenceError('SOURCE_ACCESS_RESTRICTED', message, 422);
}

export function createCollector({
  http = createPublicHttp(),
  timeoutMs = config.fundingFetchTimeoutMs,
  maxBytes = config.fundingMaxDownloadBytes,
  minIntervalMs = 350,
  clock = () => new Date(),
  cacheTtlMs = 10 * 60_000,
} = {}) {
  const originStates = new Map();
  const cache = new Map();
  function stateFor(origin) {
    if (originStates.has(origin)) return originStates.get(origin);
    if (originStates.size >= MAX_ORIGINS) originStates.delete(originStates.keys().next().value);
    const state = { lastRequest: 0 };
    originStates.set(origin, state);
    return state;
  }

  async function robotPolicy(url, state, signal) {
    if (state.policy && Date.now() - state.policyAt < POLICY_TTL) return state.policy;
    const robotsUrl = new URL('/robots.txt', url);
    const response = await http(robotsUrl.href, {
      maxBytes: ROBOTS_BYTES,
      signal,
      authorize(next) {
        if (next.origin !== url.origin) throw denied('robots.txt redirected outside its origin.');
      },
    });
    let policy;
    if ([404, 410].includes(response.status)) {
      policy = robotsParser(robotsUrl.href, '');
    } else if (response.status === 200 && !/html/i.test(response.headers['content-type'] ?? '')) {
      policy = robotsParser(new URL('/robots.txt', url).href, response.body.toString('utf8'));
    } else {
      throw denied('robots.txt policy could not be checked (HTTP ' + response.status + ').');
    }
    state.policy = policy;
    state.policyAt = Date.now();
    state.lastRequest = Date.now();
    return policy;
  }

  return async function collect(raw, allowed, parentSignal) {
    const original = canonicalUrl(raw);
    parentSignal?.throwIfAborted();
    const cached = cache.get(original.href);
    if (cached && clock().getTime() - Date.parse(cached.retrievedAt) < cacheTtlMs &&
        allowed(original) && allowed(canonicalUrl(cached.finalUrl))) {
      return { ...cached, cached: true };
    }
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = parentSignal ? AbortSignal.any([parentSignal, timeout]) : timeout;
    const response = await http(original.href, {
      maxBytes,
      signal,
      async authorize(url) {
        if (!allowed(url)) throw new IntelligenceError('URL_BLOCKED', 'Document is outside the registered source scope.', 422);
        const state = stateFor(url.origin);
        const policy = await robotPolicy(url, state, signal);
        if (policy.isAllowed(url.href, robotName) === false) throw denied();
        const interval = Math.max(minIntervalMs, (policy.getCrawlDelay(robotName) || 0) * 1000);
        const wait = state.lastRequest + interval - Date.now();
        if (wait > timeoutMs / 2) throw denied('Crawl delay exceeds this run’s request budget.');
        if (wait > 0) await delay(wait, undefined, { signal });
        state.lastRequest = Date.now();
      },
    });
    if (response.status !== 200) {
      const restricted = [401, 403, 429, 451].includes(response.status);
      throw new IntelligenceError(
        restricted ? 'SOURCE_ACCESS_RESTRICTED' : 'SOURCE_UNAVAILABLE',
        'Public document returned HTTP ' + response.status + '.',
        502,
      );
    }
    if (response.headers['cf-mitigated'] === 'challenge') throw denied('Public document requires a challenge.');
    const document = await parseDocument(response.body, response.headers['content-type'], 8_000, parentSignal);
    const result = {
      ...document,
      requestedUrl: original.href,
      finalUrl: response.finalUrl,
      retrievedAt: clock().toISOString(),
      lastModified: response.headers['last-modified'] ?? null,
      sha256: createHash('sha256').update(response.body).digest('hex'),
      cached: false,
    };
    if (cacheTtlMs > 0 && Buffer.byteLength(JSON.stringify(result)) <= MAX_CACHE_ENTRY_BYTES) {
      if (!cache.has(original.href) && cache.size >= CACHE_ENTRIES) cache.delete(cache.keys().next().value);
      cache.set(original.href, result);
    }
    return result;
  };
}

export const collectDocument = createCollector();
