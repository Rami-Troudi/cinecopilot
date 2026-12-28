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
const ibf = fundingSources.find(({ id }) => id === 'idfa').documentEditions
  .find(({ documentRole }) => documentRole === 'CALL_ANNOUNCEMENT');
const ibfScope = ibf.extractionScope;

// Scope and meaning reviewed from the full paragraph and the line that belongs to this strand.
// A partial review deliberately does not declare the inventory complete.
export const reviewedPolicies = {
  'idfa:ibf-europe': {
    rules: [{
      id: 'january-2027-post-production-required',
      check: { field: 'stage', operator: 'IN', expected: ['POST_PRODUCTION'] },
      proof: { sourceUrl: ibf.url, contentSha256: ibf.contentReview.sha256, cycle: ibf.cycle, edition: ibf.edition,
        page: ibfScope.page, context: ibfScope.context, excerpt: ibfScope.rule,
        factField: 'allowedStages', factValue: ibfScope.fields.allowedStages },
    }],
  },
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
