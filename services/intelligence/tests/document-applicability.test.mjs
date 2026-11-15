import assert from 'node:assert/strict';
import test from 'node:test';
import { documentApplicability, reviewedHtmlContentHash } from '../src/funding/document-applicability.mjs';
import { createFundingWorkflow } from '../src/funding/funding-workflow.mjs';

const clock = () => new Date('2026-11-15T12:00:00Z');
const pdf = 'https://fund-fixtures.org/regulations.pdf';
const revisedPdf = 'https://fund-fixtures.org/revised-regulations.pdf';
const html = 'https://fund-fixtures.org/program';
const context = 'Only these production activities are eligible:';
const rule = 'Topic 2: creative documentaries of a total duration of minimum 50 minutes.';
const document = {
  finalUrl: pdf, contentType: 'application/pdf', sha256: 'fixture-pdf', retrievedAt: clock().toISOString(),
  links: [], sections: [
    { page: 1, text: 'Application cycle: 2027 Version 1.0', section: null },
    { page: 12, text: context + ' ' + rule + ' The trailer must be a minimum of 5 minutes.', section: null },
  ],
};
const review = {
  url: pdf, sha256: document.sha256, program: 'documentary', programName: 'Documentary Fund',
  documentRole: 'CALL_REGULATIONS', cycle: '2027', edition: '1.0', publishedOn: '2026-09-30',
  application: { opensOn: '2026-10-01', closesOn: '2027-02-10', timezone: 'Europe/Brussels' },
  evidence: [{ page: 1, excerpt: 'Application cycle: 2027 Version 1.0' }],
  extractionScope: { page: 12, context, rule, fields: { allowedFormats: ['DOCUMENTARY'], runtimeMin: 50 } },
};
const registry = (edition) => ({
  id: 'fixture', organization: 'Fixture Film Agency', entries: [html],
  classify(url) {
    return [html, pdf, revisedPdf].includes(url.href) ? { programId: 'documentary', directory: false } : null;
  },
  documentEditions: [edition],
});

test('une édition sans version reste non résolue et un document modifié exige une nouvelle revue', () => {
  const missing = documentApplicability(document, registry({ ...review, edition: null }), 'documentary', clock());
  assert.equal(missing.cycle, '2027');
  assert.equal(missing.edition, null);
  assert.equal(missing.status, 'UNKNOWN');
  const revised = documentApplicability({ ...document, sha256: 'new-bytes' }, registry(review), 'documentary', clock());
  assert.equal(revised.edition, '1.0');
  assert.equal(revised.status, 'UNKNOWN');
  assert.equal(revised.publishedOn, null);
  const conflicting = { ...document, sections: [{ page: 1, text: 'Version 1.0 Version 2.0' }] };
  assert.equal(documentApplicability(conflicting, registry(review), 'documentary', clock()).edition, null);
});

test('une date de publication ou d’effet postérieure à la fenêtre de candidature laisse l’applicabilité non résolue', () => {
  for (const key of ['publishedOn', 'effectiveOn']) {
    const invalid = documentApplicability(document, registry({ ...review, [key]: '2027-03-01' }), 'documentary', clock());
    assert.equal(invalid.status, 'UNKNOWN');
    assert.equal(invalid.reason, 'CONFLICTING_EDITION_DATES');
  }
  const resolve = (time) => documentApplicability(document, registry(review), 'documentary', new Date(time)).status;
  assert.equal(resolve('2027-02-09T23:10:00Z'), 'UNKNOWN');
  assert.equal(resolve('2027-02-10T23:10:00Z'), 'HISTORICAL');
});

test('les sections HTML revues résistent aux changements de mise en page mais pas à une modification des règles', () => {
  const sections = [
    { page: null, section: null, text: 'Page menu' },
    { page: null, section: 'Call', text: '2027 applications must be in post-production.' },
    { page: null, section: 'Regulations', text: 'The application deadline is February 10, 2027.' },
  ];
  const official = { ...document, finalUrl: html, contentType: 'text/html', sections };
  const names = ['Call', 'Regulations'];
  const reviewed = { ...review, sha256: undefined, url: html,
    contentReview: { sections: names, sha256: reviewedHtmlContentHash(official, names) },
    evidence: [{ page: null, excerpt: 'applications must be in post-production.' }],
    application: { ...review.application, timezone: 'APPLICANT_LOCAL' },
  };
  const resolve = (doc, now = clock()) => documentApplicability(doc, registry(reviewed), 'documentary', now);
  const changedMenu = { ...official, sha256: 'different-raw-html', sections: [{ ...sections[0], text: 'New menu' }, ...sections.slice(1)] };
  assert.equal(resolve(changedMenu).status, 'CURRENT');
  assert.equal(resolve(changedMenu).contentSha256, reviewed.contentReview.sha256);
  const changedDeadline = { ...changedMenu, sections: [...sections.slice(0, 2), { ...sections[2], text: 'The deadline moved.' }] };
  assert.equal(resolve(changedDeadline).status, 'UNKNOWN');
  assert.equal(resolve({ ...official, contentType: 'application/pdf' }).status, 'UNKNOWN');
  assert.equal(resolve(official, new Date('2027-02-11T04:00:00Z')).status, 'UNKNOWN');
  assert.equal(resolve(official, new Date('2027-02-11T13:00:00Z')).status, 'HISTORICAL');
});

async function analyze(edition, modelResult, secondEdition) {
  const pdfInputs = [];
  const source = registry(edition);
  const links = [{ url: pdf, label: 'Rules PDF' }];
  if (secondEdition) {
    source.documentEditions.push(secondEdition);
    links.push({ url: revisedPdf, label: 'Revised rules PDF' });
  }
  const run = await createFundingWorkflow({
    registry: [source], clock, demo: true, search: async () => [],
    collect: async (url) => {
      if (url === pdf) return document;
      if (url === revisedPdf) return {
        ...document, finalUrl: url, sha256: secondEdition.sha256,
        sections: document.sections.map((section) => ({ ...section, text: section.text.replace('1.0', '2.0') })),
      };
      return {
        ...document, finalUrl: html, contentType: 'text/html', sha256: 'fixture-html', title: 'Documentary Fund', links,
        sections: [{ page: null, section: 'Documentary Fund', text: 'Documentary Fund' }],
      };
    },
    extract: async (text, { page }) => {
      if (page === null) return { facts: { name: { value: 'Documentary Fund', excerpt: 'Documentary Fund' } } };
      pdfInputs.push(text);
      return { facts: modelResult };
    },
  })({ project: { country: 'Tunisie', format: 'DOCUMENTARY' } });
  return { run, pdfInputs };
}

test('un PDF d’archive lié au programme actif garde sa provenance sans appel au modèle ni fait courant', async () => {
  const past = { ...review, application: { ...review.application, opensOn: '2025-10-01', closesOn: '2026-10-10' } };
  const { run, pdfInputs } = await analyze(past, { runtimeMin: { value: 50, excerpt: rule } });
  assert.deepEqual(pdfInputs, []);
  assert.equal(run.documents[1].applicability.status, 'HISTORICAL');
  assert.equal(run.documents[1].extractionStatus, 'SKIPPED_HISTORICAL');
  assert.equal(run.results[0].currentFacts.runtimeMin, null);
});

test('un PDF applicable fournit des preuves ciblées à la page d’origine et conserve son édition', async () => {
  const { run, pdfInputs } = await analyze(review, { runtimeMin: { value: 50, excerpt: rule } });
  assert.deepEqual(pdfInputs, [context + '\n' + rule]);
  assert.equal(run.results[0].currentFacts.runtimeMin, 50);
  const [observation] = run.results[0].evidence.runtimeMin;
  assert.equal(observation.page, 12);
  assert.equal(observation.documentApplicability.edition, '1.0');
  assert.equal(observation.documentApplicability.officialUrl, pdf);
  assert.equal(run.results[0].currentFacts.requiredResidence, null);
});

test('les citations littérales mais hors sujet et les affirmations d’éligibilité non établies sont écartées', async () => {
  const { run } = await analyze(review, {
    runtimeMin: { value: 50, excerpt: 'minimum of 5 minutes' },
    requiredResidence: { value: 'Tunisia', excerpt: rule },
    allowedFormats: { value: ['FEATURE'], excerpt: rule },
  });
  assert.equal(run.results[0].facts.runtimeMin, null);
  assert.equal(run.results[0].facts.requiredResidence, null);
  assert.equal(run.results[0].facts.allowedFormats, null);
  assert.equal(run.documents[1].extractionErrors.length, 3);
});

test('des éditions revues qui se chevauchent restent non résolues même si leurs règles concordent', async () => {
  const secondEdition = {
    ...review, url: revisedPdf, edition: '2.0', sha256: 'revised-fixture-pdf',
    evidence: [{ page: 1, excerpt: 'Application cycle: 2027 Version 2.0' }],
  };
  const { run } = await analyze(review, { runtimeMin: { value: 50, excerpt: rule } }, secondEdition);
  assert.equal(run.results[0].editionConflict, true);
  assert.equal(run.results[0].currentFacts.runtimeMin, null);
  assert.equal(run.results[0].facts.runtimeMin, null);
  assert.equal(run.results[0].evidence.runtimeMin.length, 2);
});
