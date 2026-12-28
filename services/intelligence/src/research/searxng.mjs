import { config } from '../config/env.mjs';
import { IntelligenceError } from '../common/errors.mjs';
import { clean } from '../common/text.mjs';

async function search(query, timeoutMs, parentSignal) {
  try {
    const url = new URL('/search', config.searxngUrl);
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'json');
    url.searchParams.set('language', 'all');
    const response = await fetch(url, {
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: parentSignal ? AbortSignal.any([parentSignal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      return { status: response.status };
    }
    const body = await response.json();
    return { status: response.status, results: Array.isArray(body?.results) ? body.results : null };
  } catch {
    return { error: 'Could not read a response from SearXNG.' };
  }
}

export async function searxHealth() {
  const { status, results, error } = await search('health', 5_500);
  return {
    reachable: Boolean(results),
    status,
    ...(!results && { error: error ?? 'SearXNG JSON search is unavailable.' }),
  };
}

export async function searx(query, signal) {
  const { status, results } = await search(query, 6_000, signal);
  if (!results) {
    throw new IntelligenceError('SEARCH_UNAVAILABLE', status ? `SearXNG HTTP ${status}` : 'SearXNG unavailable', 503);
  }
  return results.slice(0, 8).flatMap((item) => {
    if (!item?.url || !/^https?:\/\//i.test(item.url)) return [];
    return [{
      title: clean(item.title),
      url: item.url,
      content: clean(item.content),
      engine: clean(item.engine, 80),
    }];
  });
}
