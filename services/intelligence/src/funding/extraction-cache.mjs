import { createHash } from 'node:crypto';
import { fundingFactsSchema } from './funding-schema.mjs';

export function createExtractionCache({ ttlMs = 30 * 60_000, capacity = 96, clock = Date.now } = {}) {
  const entries = new Map();
  return {
    key(document, chunk, scope) {
      return createHash('sha256').update(JSON.stringify([
        document.finalUrl, document.sha256, chunk.page, chunk.text, scope?.context ?? '',
        scope?.limitPrompt ? Object.keys(scope.fields) : null,
      ])).digest('hex');
    },
    get(key) {
      const entry = entries.get(key);
      if (!entry) return undefined;
      entries.delete(key);
      if (clock() >= entry.expiresAt) return undefined;
      entries.set(key, entry);
      return entry.payload;
    },
    set(key, payload) {
      if (!fundingFactsSchema.safeParse(payload.facts).success || !Object.values(payload.facts).some(Boolean)) return;
      if (entries.size >= capacity) entries.delete(entries.keys().next().value);
      entries.set(key, { payload, expiresAt: clock() + ttlMs });
    },
  };
}
