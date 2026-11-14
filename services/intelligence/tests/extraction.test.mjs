import assert from 'node:assert/strict';
import test from 'node:test';
import { createFundingExtractor } from '../src/funding/extract-funding.mjs';
import { fundingFactsSchema } from '../src/funding/funding-schema.mjs';
import { createOllamaClient } from '../src/llm/ollama-client.mjs';

const source = {
  sourceUrl: 'https://example.invalid/demo-rules',
  retrievedAt: '2026-11-14T12:00:00Z',
  demo: true,
  page: 1,
};
const excerpt = 'Les films documentaires sont admissibles.';
const sourceText = 'Règlement de démonstration. ' + excerpt;
const fixture = {
  ...Object.fromEntries(Object.keys(fundingFactsSchema.shape).map((key) => [key, null])),
  allowedFormats: { value: ['DOCUMENTARY'], excerpt },
};
const extractorReturning = (value) => createFundingExtractor({ chatStructured: async () => value });

test('sends a JSON schema to local Ollama and returns literal excerpts with caller provenance', async () => {
  const client = createOllamaClient({
    baseUrl: 'http://127.0.0.1:11434',
    model: 'qwen3.5:9b',
    fetchImpl: async (url, options) => {
      assert.equal(url.pathname, '/api/chat');
      assert.equal(options.redirect, 'error');
      const payload = JSON.parse(options.body);
      assert.equal(payload.model, 'qwen3.5:9b');
      assert.equal(payload.stream, false);
      assert.equal(payload.options.temperature, 0);
      assert.ok(payload.options.num_predict > 0);
      assert.equal(payload.format.additionalProperties, false);
      assert.ok(payload.format.required.includes('deadline'));
      assert.deepEqual(payload.messages[1], { role: 'user', content: sourceText });
      assert.ok(!options.body.includes(source.sourceUrl));
      return Response.json({ done: true, message: { content: JSON.stringify(fixture) } });
    },
  });

  const result = await createFundingExtractor(client)(sourceText, source);
  assert.deepEqual(result, { source, facts: fixture, evidenceStatus: 'EXCERPTS_MATCHED' });
  assert.equal(result.facts.requiredDirectorNationality, null);
});

const { deadline, ...missingDeadline } = fixture;
for (const [label, payload] of [
  ['malformed JSON', '{'],
  ['unknown key', JSON.stringify({ ...fixture, eligible: true })],
  ['missing fact', JSON.stringify(missingDeadline)],
  ['missing quote', JSON.stringify({ ...fixture, allowedFormats: { value: ['DOCUMENTARY'] } })],
  ['invalid date', JSON.stringify({ ...fixture, deadline: { value: '2026-02-30', excerpt } })],
  ['reversed runtime range', JSON.stringify({
    ...fixture, runtimeMin: { value: 90, excerpt }, runtimeMax: { value: 60, excerpt },
  })],
]) {
  test('rejects ' + label, async () => {
    await assert.rejects(extractorReturning(payload)(sourceText, source), { code: 'EXTRACTION_INVALID' });
  });
}

test('rejects quotes absent from the document', async () => {
  const payload = JSON.stringify({ ...fixture, allowedFormats: { value: ['DOCUMENTARY'], excerpt: 'Inventé.' } });
  await assert.rejects(extractorReturning(payload)(sourceText, source), { code: 'EVIDENCE_MISMATCH' });
});

test('rejects oversized source text and unlabelled demo metadata before requesting inference', async () => {
  const extract = createFundingExtractor({ chatStructured: () => assert.fail('Unexpected model request') });
  await assert.rejects(extract('é'.repeat(5001), source), { code: 'SOURCE_UNREADABLE' });
  await assert.rejects(extract(sourceText, { ...source, demo: undefined }), { code: 'INVALID_SOURCE_METADATA' });
  await assert.rejects(extract(sourceText, { ...source, demo: false }), { code: 'INVALID_SOURCE_METADATA' });
});

test('reports Ollama connection failure or a missing model', async () => {
  for (const fetchImpl of [async () => { throw new TypeError('offline'); }, async () => new Response('', { status: 404 })]) {
    const extract = createFundingExtractor(createOllamaClient({ fetchImpl }));
    await assert.rejects(extract(sourceText, source), { code: 'MODEL_UNAVAILABLE' });
  }
});

test('rejects incomplete generation', async () => {
  const client = createOllamaClient({
    fetchImpl: async () => Response.json({
      done: true, done_reason: 'length', message: { content: JSON.stringify(fixture) },
    }),
  });
  await assert.rejects(createFundingExtractor(client)(sourceText, source), { code: 'EXTRACTION_INVALID' });
});

test('blocks public Ollama URLs and cloud model tags before sending requests', async () => {
  for (const config of [{ baseUrl: 'https://example.org' }, { model: 'qwen3.5:cloud' }, { model: 'qwen3.5:397b-cloud' }]) {
    const client = createOllamaClient({ ...config, fetchImpl: () => assert.fail('Unexpected request') });
    await assert.rejects(client.generate('Private text'), { code: 'MODEL_UNAVAILABLE' });
  }
});

test('Ollama health distinguishes reachable, installed and unknown', async () => {
  for (const [body, expected] of [
    [{ models: [{ name: 'qwen3.5:9b' }] }, true],
    [{ models: [{ model: 'qwen2.5:7b' }] }, false],
    [{ invalid: true }, null],
  ]) {
    const client = createOllamaClient({
      model: 'qwen3.5:9b',
      fetchImpl: async (url) => {
        assert.equal(url.pathname, '/api/tags');
        return Response.json(body);
      },
    });
    const health = await client.health();
    assert.equal(health.reachable, true);
    assert.equal(health.modelInstalled, expected);
  }
});
