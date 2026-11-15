import { fundingSources } from '../../config/funding-sources.mjs';

const eacea = fundingSources.find(({ id }) => id === 'eacea').documentEditions[0];
const { page, context, rule, fields } = eacea.extractionScope;
const pin = { sourceUrl: eacea.url, sha256: eacea.sha256, cycle: eacea.cycle, edition: eacea.edition, page };
const documentary = {
  field: 'format', operator: 'IN', expected: fields.allowedFormats,
  ambiguous: ['SHORT', 'FEATURE', 'ANIMATION', 'SERIES'],
};
const tvOrOnline = { field: 'primaryExploitation', operator: 'IN', expected: ['TV', 'ONLINE'] };
const creative = { field: 'mandatoryRestrictions', operator: 'EQUALS', key: 'creative-documentary', expected: true };
const productionActivity = { field: 'productionRequirements', operator: 'EQUALS', key: 'funding-for-production', expected: true };
const formatProof = { ...pin, factField: 'allowedFormats', factValue: fields.allowedFormats, excerpt: rule, context };

// Scope and semantics were reviewed against the full paragraph and the topic-specific line.
// A partial review intentionally carries no completeness declaration.
export const reviewedPolicies = {
  ['eacea:' + eacea.program]: {
    rules: [
      {
        id: 'documentary-format', check: documentary,
        proof: formatProof,
      },
      {
        id: 'primary-tv-online', check: tvOrOnline, scope: [documentary],
        proof: formatProof,
      },
      {
        id: 'creative-documentary', check: creative, scope: [documentary],
        proof: formatProof,
      },
      {
        id: 'production-activity', check: productionActivity, scope: [documentary],
        proof: formatProof,
      },
      {
        id: 'documentary-runtime', check: { field: 'runtimeMinutes', operator: 'MIN', expected: fields.runtimeMin },
        scope: [documentary, tvOrOnline, creative, productionActivity],
        proof: { ...pin, factField: 'runtimeMin', factValue: fields.runtimeMin, excerpt: rule, context },
      },
    ],
  },
};
