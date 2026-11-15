import assert from 'node:assert/strict';
import test from 'node:test';
import { createFundingExtractor } from '../src/funding/extract-funding.mjs';
import { claimIssue, matchesProgramHeading } from '../src/funding/funding-evidence.mjs';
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

test('demande du JSON à Ollama local et valide les extraits exacts et la provenance de l’appelant', async () => {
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
      assert.equal(payload.format, 'json');
      assert.match(payload.messages[0].content, /Allowed keys: .*deadline/);
      assert.deepEqual(payload.messages[1], { role: 'user', content: sourceText });
      assert.ok(!options.body.includes(source.sourceUrl));
      return Response.json({ done: true, message: { content: JSON.stringify({ allowedFormats: fixture.allowedFormats }) } });
    },
  });

  const result = await createFundingExtractor(client)(sourceText, source);
  assert.deepEqual(result, { source, facts: fixture, evidenceStatus: 'EXCERPTS_MATCHED' });
  assert.equal(result.facts.requiredDirectorNationality, null);
});

for (const [label, payload] of [
  ['malformed JSON', '{'],
  ['unknown key', JSON.stringify({ ...fixture, eligible: true })],
  ['non-object JSON', '[]'],
  ['missing quote', JSON.stringify({ ...fixture, allowedFormats: { value: ['DOCUMENTARY'] } })],
  ['invalid date', JSON.stringify({ deadline: { value: '2026-02-30', excerpt } })],
  ['reversed runtime range', JSON.stringify({
    ...fixture, runtimeMin: { value: 90, excerpt }, runtimeMax: { value: 60, excerpt },
  })],
]) {
  test('rejects ' + label, async () => {
    await assert.rejects(extractorReturning(payload)(sourceText, source), { code: 'EXTRACTION_INVALID' });
  });
}

test('rejette les citations absentes du document', async () => {
  const payload = JSON.stringify({ ...fixture, allowedFormats: { value: ['DOCUMENTARY'], excerpt: 'Inventé.' } });
  await assert.rejects(extractorReturning(payload)(sourceText, source), { code: 'EVIDENCE_MISMATCH' });
});

test('écarte les affirmations invalides en gardant les faits indépendants cités exactement', async () => {
  const payload = JSON.stringify({
    allowedFormats: fixture.allowedFormats,
    deadline: { value: '2026-02-30', excerpt },
    name: { value: 'Inventé', excerpt: 'Inventé' },
    grantAmountMax: { value: null, excerpt: null },
  });
  const result = await extractorReturning(payload)(sourceText, source);
  assert.deepEqual(result.facts, fixture);
  assert.deepEqual(result.rejectedFields.map(({ code }) => code), ['EXTRACTION_INVALID', 'EVIDENCE_MISMATCH']);
});

test('rétablit la graphie de la source quand seule l’apostrophe diffère', async () => {
  const text = 'Le candidat réside dans l’un des pays inscrits.';
  const payload = JSON.stringify({ requiredResidence: {
    value: 'Un pays inscrit', excerpt: "réside dans l'un des pays inscrits",
  } });
  const result = await extractorReturning(payload)(text, source);
  assert.equal(result.facts.requiredResidence.excerpt, 'réside dans l’un des pays inscrits');
});

test('rejette un minimum inventé, un plafond propre à un palier, des stades non établis et un cycle déduit de l’échéance', async () => {
  const minQuote = "Le soutien à cette phase de développement va jusqu'à 7 500 euros.";
  const maxQuote = 'Le soutien à la (post-)production plafonne à 25 000 euros par projet.';
  const dateQuote = 'La prochaine date limite est le 10 février 2027.';
  const payload = JSON.stringify({
    grantAmountMin: { value: 0, excerpt: minQuote },
    grantAmountMax: { value: 25_000, excerpt: maxQuote },
    allowedStages: { value: ['DISTRIBUTION'], excerpt: maxQuote },
    cycle: { value: '2027', excerpt: dateQuote },
    deadline: { value: '2027-02-10', excerpt: dateQuote },
  });
  const result = await extractorReturning(payload)([minQuote, maxQuote, dateQuote].join(' '), source);
  assert.equal(result.facts.grantAmountMin, null);
  assert.equal(result.facts.grantAmountMax, null);
  assert.equal(result.facts.allowedStages, null);
  assert.equal(result.facts.cycle, null);
  assert.equal(result.facts.deadline.value, '2027-02-10');
  assert.equal(result.rejectedFields.length, 4);
});

test('garde un plafond d’aide général explicitement cité', async () => {
  const excerpt = "L'aide est plafonnée à 25 000 euros.";
  const payload = JSON.stringify({ grantAmountMax: { value: 25_000, excerpt } });
  const result = await extractorReturning(payload)(excerpt, source);
  assert.equal(result.facts.grantAmountMax.value, 25_000);
});

test('rejette fuseau, rôle de date, durée de document et rôle de pays non établis', async () => {
  const time = 'Soumettre à la date butoir à 23h59 dans le fuseau horaire du candidat.';
  const effective = 'pour les dossiers déposés à compter du 01 06 2024';
  const runtime = 'Vous devez soumettre une bande-annonce de 20 minutes maximum.';
  const geography = 'EASTERN EUROPE Belarus Kosovo Moldova';
  const budget = 'Budgets under $1.2 million USD';
  const payload = JSON.stringify({
    name: { value: 'IBF Classic', excerpt: 'IBF Classic' },
    deadline: { value: '2027-02-10T23:59:00+00:00', excerpt: time },
    openDate: { value: '2024-06-01', excerpt: effective },
    runtimeMax: { value: 20, excerpt: runtime },
    allowedProjectCountries: { value: ['Belarus', 'Kosovo'], excerpt: geography },
    currency: { value: 'USD', excerpt: budget },
  });
  const result = await extractorReturning(payload)(['IBF Classic', time, effective, runtime, geography, budget].join(' '), source);
  assert.equal(result.facts.name.value, 'IBF Classic');
  assert.equal(result.rejectedFields.length, 5);
  for (const field of ['deadline', 'openDate', 'runtimeMax', 'allowedProjectCountries', 'currency']) {
    assert.equal(result.facts[field], null);
  }
});

test('distingue l’édition d’une annexe et un programme lié du titre de la page', () => {
  assert.equal(claimIssue('cycle', { value: 'Classic 2026', excerpt: 'IDFA Bertha Fund – Classic 2026' }), null);
  assert.ok(claimIssue('cycle', { value: 'Application Process', excerpt: 'Applications are reviewed by a committee.' }));
  assert.equal(matchesProgramHeading('IBF Europe', ['IBF Classic (en Français)']), false);
  assert.equal(matchesProgramHeading('IBF Classic', ['IBF Classic (en Français)']), true);
  assert.equal(matchesProgramHeading('Sundance Institute Documentary Fund', ['Documentary Fund']), true);
});

test('une limite de candidatures répétées ne prouve pas une restriction visant les anciens bénéficiaires', () => {
  assert.ok(claimIssue('priorRecipientRestrictions', {
    value: ['No more than two submissions'],
    excerpt: 'Un même projet du même réalisateur ne peut faire l’objet de plus de deux demandes.',
  }));
  assert.equal(claimIssue('priorRecipientRestrictions', {
    value: ['Projects already awarded this grant cannot apply'],
    excerpt: 'Projects already awarded this grant cannot apply.',
  }), null);
});

test('une citation exacte ne peut pas justifier un autre rôle ni des éléments de liste supplémentaires', () => {
  assert.ok(claimIssue('allowedFormats', {
    value: ['DOCUMENTARY'], excerpt: 'Selected filmmakers must display the grant logo in the credits of the documentary.',
  }));
  assert.ok(claimIssue('priorFinancingRequirements', {
    value: ['un plan de financement'], excerpt: 'Le dossier doit comprendre un plan de financement.',
  }));
  assert.ok(claimIssue('requiredDocuments', {
    value: ['un synopsis', 'un contrat de coproduction'], excerpt: 'La demande comprend un synopsis.',
  }));
  assert.ok(claimIssue('otherRequirements', {
    value: ['carbon footprint report', 'minimum production budget'], excerpt: 'A carbon footprint report is required.',
  }));
  assert.equal(claimIssue('requiredDocuments', {
    value: ['un synopsis'], excerpt: 'La demande comprend un synopsis.',
  }), null);
});

test('rejette un fuseau déduit d’un calendrier et une justification de financement sans condition explicite', () => {
  assert.ok(claimIssue('deadlineTimezone', {
    value: '+02:00', excerpt: 'Les dates indiquées sont susceptibles d’être modifiées. Calendrier des commissions 2026-2027',
  }));
  assert.equal(claimIssue('deadlineTimezone', {
    value: '+02:00', excerpt: 'The submission deadline is 18:00 +02:00.',
  }), null);
  assert.ok(claimIssue('priorFinancingRequirements', {
    value: ['confirmed financing and final delivery by December 2027'],
    excerpt: 'This requirement is due to funding restrictions concerning confirmed financing and final delivery by December 2027.',
  }));
});

test('rejette un texte source trop long et des métadonnées de démonstration non signalées avant toute inférence', async () => {
  const extract = createFundingExtractor({ chatStructured: () => assert.fail('Unexpected model request') });
  await assert.rejects(extract('é'.repeat(5001), source), { code: 'SOURCE_UNREADABLE' });
  await assert.rejects(extract(sourceText, { ...source, demo: undefined }), { code: 'INVALID_SOURCE_METADATA' });
  await assert.rejects(extract(sourceText, { ...source, demo: false }), { code: 'INVALID_SOURCE_METADATA' });
});

test('signale un échec de connexion à Ollama ou un modèle absent', async () => {
  for (const fetchImpl of [async () => { throw new TypeError('offline'); }, async () => new Response('', { status: 404 })]) {
    const extract = createFundingExtractor(createOllamaClient({ fetchImpl }));
    await assert.rejects(extract(sourceText, source), { code: 'MODEL_UNAVAILABLE' });
  }
});

test('rejette une génération incomplète', async () => {
  const client = createOllamaClient({
    fetchImpl: async () => Response.json({
      done: true, done_reason: 'length', message: { content: JSON.stringify(fixture) },
    }),
  });
  await assert.rejects(createFundingExtractor(client)(sourceText, source), { code: 'EXTRACTION_INVALID' });
});

test('bloque les URL Ollama publiques et les modèles cloud avant tout envoi', async () => {
  for (const config of [{ baseUrl: 'https://example.org' }, { model: 'qwen3.5:cloud' }, { model: 'qwen3.5:397b-cloud' }]) {
    const client = createOllamaClient({ ...config, fetchImpl: () => assert.fail('Unexpected request') });
    await assert.rejects(client.generate('Private text'), { code: 'MODEL_UNAVAILABLE' });
  }
});

test('l’état d’Ollama distingue joignable, installé et inconnu', async () => {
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
