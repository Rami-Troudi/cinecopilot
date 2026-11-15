// Compare des modèles Ollama locaux sur les cas d’extraction annotés.
// Usage : node scripts/benchmark-models.mjs qwen3.5:9b qwen3.5:4b [--out rapport.json]
import { writeFileSync } from 'node:fs';
import { createOllamaClient } from '../src/llm/ollama-client.mjs';
import { createFundingExtractor } from '../src/funding/extract-funding.mjs';
import { cases } from '../benchmark/cases.mjs';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = outIndex >= 0 ? args.splice(outIndex, 2)[1] : null;
const models = args.length ? args : [process.env.OLLAMA_MODEL ?? 'qwen3.5:9b'];
const metadata = { sourceUrl: 'https://fund.example.org/call', retrievedAt: new Date().toISOString(), demo: true };

const fold = (value) => String(value).normalize('NFKC').replaceAll('’', "'").toLowerCase().trim();

function matches(expected, actual) {
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual)) return false;
    const got = actual.map(fold);
    // Un élément attendu peut lister des graphies acceptées séparées par « | ».
    return expected.every((item) => fold(item).split('|').some((option) => got.some((value) => value.includes(option))));
  }
  if (typeof expected === 'number') return actual === expected;
  if (/^\d{4}-\d{2}-\d{2}$/.test(expected)) return String(actual).startsWith(expected);
  return fold(actual).includes(fold(expected)) || fold(expected).includes(fold(actual));
}

function forbiddenHits(rules, facts) {
  const hits = [];
  for (const [field, values] of Object.entries(rules)) {
    const actual = facts[field]?.value;
    if (actual == null) continue;
    const items = Array.isArray(actual) ? actual : [actual];
    for (const value of values) {
      if (items.some((item) => fold(item) === fold(value))) hits.push(field + '=' + value);
    }
  }
  return hits;
}

async function score(model) {
  const client = createOllamaClient({ model });
  const health = await client.health();
  if (!health.reachable || health.modelInstalled === false) {
    return { model, error: health.reachable ? 'MODEL_NOT_INSTALLED' : 'OLLAMA_UNREACHABLE' };
  }
  const extract = createFundingExtractor(client);
  // Charger les poids avant de chronométrer.
  await extract(cases[0].text, metadata).catch(() => {});
  const rows = [];
  for (const sample of cases) {
    const started = performance.now();
    let result;
    let error = null;
    try {
      result = await extract(sample.text, metadata);
    } catch (caught) {
      error = caught.code ?? caught.message;
    }
    const ms = Math.round(performance.now() - started);
    const facts = result?.facts ?? {};
    const expected = Object.entries(sample.expected);
    const found = expected.filter(([field, value]) => facts[field] && matches(value, facts[field].value));
    const mentions = Object.entries(sample.requiredMentions ?? {})
      .filter(([field, text]) => (facts[field]?.value ?? []).some?.((item) => fold(item).includes(fold(text))));
    const accepted = Object.keys(facts).filter((field) => facts[field]);
    rows.push({
      case: sample.id,
      ms,
      error,
      expected: expected.length + Object.keys(sample.requiredMentions ?? {}).length,
      found: found.length + mentions.length,
      missed: expected.filter(([field]) => !found.some(([name]) => name === field)).map(([field]) => field),
      unlabelled: accepted.filter((field) => !Object.hasOwn(sample.expected, field) &&
        !Object.hasOwn(sample.requiredMentions ?? {}, field)),
      forbidden: forbiddenHits(sample.forbidden, facts),
      rejected: (result?.rejectedFields ?? []).map((item) => item.code),
    });
  }
  const sum = (key) => rows.reduce((total, row) => total + (typeof row[key] === 'number' ? row[key] : row[key].length), 0);
  const expected = sum('expected');
  return {
    model,
    validResponses: rows.filter((row) => !row.error).length + '/' + rows.length,
    recall: expected ? +(sum('found') / expected).toFixed(3) : null,
    forbiddenAccepted: sum('forbidden'),
    rejectedByGuards: sum('rejected'),
    unlabelledFacts: sum('unlabelled'),
    medianMs: rows.map((row) => row.ms).sort((a, b) => a - b)[Math.floor(rows.length / 2)],
    totalMs: sum('ms'),
    rows,
  };
}

const report = [];
for (const model of models) {
  const result = await score(model);
  report.push(result);
  const { rows, ...summary } = result;
  console.log(JSON.stringify(summary));
}
if (out) writeFileSync(out, JSON.stringify({ createdAt: new Date().toISOString(), cases: cases.length, report }, null, 2));
