import test from 'node:test';
import assert from 'node:assert/strict';
import { claimIssue } from '../src/funding/funding-evidence.mjs';

test('accepte les dates d’ouverture en français, les fourchettes et les formulations d’aide au pluriel', () => {
  assert.equal(claimIssue('openDate', { value: '2027-03-01', excerpt: "L'appel est ouvert du 1er mars 2027" }), null);
  const range = "Le montant de l'aide est compris entre 5 000 € et 15 000 €.";
  assert.equal(claimIssue('grantAmountMin', { value: 5000, excerpt: range }), null);
  assert.equal(claimIssue('grantAmountMax', { value: 15000, excerpt: range }), null);
  assert.equal(claimIssue('currency', { value: 'EUR', excerpt: 'Grants of up to EUR 40,000 are awarded.' }), null);
  assert.equal(claimIssue('allowedFormats', {
    value: ['DOCUMENTARY'], excerpt: 'The fund supports creative documentaries from Africa.',
  }), null);
});

test('rejette toujours les budgets, les montants isolés et les décalages horaires non imprimés', () => {
  assert.notEqual(claimIssue('grantAmountMin', {
    value: 200000, excerpt: 'Projects with a total budget between USD 200,000 and USD 1,500,000 may apply.',
  }), null);
  assert.notEqual(claimIssue('grantAmountMax', { value: 15000, excerpt: 'et 15 000 €.' }), null);
  assert.notEqual(claimIssue('deadline', {
    value: '2027-05-30T00:00:00+02:00', excerpt: 'Date limite : 30 mai 2027 à minuit (heure de Paris).',
  }), null);
  assert.notEqual(claimIssue('openDate', { value: '2027-06-20', excerpt: 'Results will be announced on 20 June 2027.' }), null);
});

test('un stade cité dans une exclusion n’est pas un stade admis', () => {
  assert.notEqual(claimIssue('allowedStages', {
    value: ['IDEA'], excerpt: 'Animated series at the idea stage or in distribution are not eligible.',
  }), null);
  assert.equal(claimIssue('allowedStages', {
    value: ['DEVELOPMENT'], excerpt: 'Les projets doivent être au stade du développement.',
  }), null);
});
