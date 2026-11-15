import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createServer } from '../server.mjs';

test('les anciennes routes gardent leur format et la découverte retire les champs privés du projet', async (t) => {
  const queries = [];
  const server = createServer({
    localModel: {
      model: 'qwen3.5:9b',
      health: async () => ({ reachable: true, status: 200, modelInstalled: false }),
      generate: async () => { throw new Error('Ollama offline'); },
    },
    searchHealth: async () => ({ reachable: true, status: 200 }),
    search: async (query) => {
      queries.push(query);
      return [{ url: 'https://example.invalid/demo-search-hit', title: 'Fixture', content: '', engine: '' }];
    },
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;

  async function request(path, body) {
    const url = 'http://127.0.0.1:' + server.address().port + path;
    const response = await fetch(url, body === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return [response.status, await response.json()];
  }

  const project = {
    country: 'Tunisia', format: 'DOCUMENTARY', stage: 'DEVELOPMENT',
    title: 'PRIVATE_TITLE', synopsis: 'PRIVATE_SYNOPSIS', themes: ['PRIVATE_THEME'],
    budgetEur: 123456, script: 'PRIVATE_SCRIPT',
  };
  const input = { project, kind: 'FUNDING' };
  const [planStatus, plan] = await request('/research/plan', input);
  assert.equal(planStatus, 200);
  assert.equal(plan.policy.modelDecidesEligibility, false);

  const [status, discovery] = await request('/research/discover', input);
  assert.equal(status, 200);
  assert.deepEqual(discovery.queries, plan.queries);
  assert.deepEqual(queries, plan.queries);
  assert.equal(discovery.results.length, 1);
  assert.equal(discovery.providerAvailable, true);
  assert.match(queries[0], /Tunisie DOCUMENTARY DEVELOPMENT/);
  assert.doesNotMatch(queries.join(' '), /PRIVATE|123456/);

  const [, unsafePlan] = await request('/research/plan', {
    kind: 'FUNDING', project: { country: 'PRIVATE_COUNTRY', stage: 'PRIVATE_STAGE', format: 'PRIVATE_FORMAT' },
  });
  assert.doesNotMatch(unsafePlan.queries.join(' '), /PRIVATE/);
  const [invalidStatus, invalid] = await request('/research/plan', { ...input, kind: 'toString' });
  assert.equal(invalidStatus, 400);
  assert.equal(invalid.error, 'invalid_kind');

  const [healthStatus, health] = await request('/health');
  assert.equal(healthStatus, 200);
  assert.equal(health.status, 'degraded');
  assert.equal(health.dependencies.ollama.modelInstalled, false);
  const [, chat] = await request('/local/chat', { project, question: 'Quels fonds ?' });
  const [, explain] = await request('/local/explain', { reasons: ['Format compatible'] });
  assert.equal(chat.mode, 'deterministic-fallback');
  assert.equal(explain.mode, 'deterministic-fallback');
  assert.match(explain.text, /Format compatible/);
});
