const weights = Object.freeze({ semanticRelevance: 35, fundingSuitability: 30, applicationReadiness: 20, evidenceConfidence: 15 });
const availability = { OPEN: 0, UPCOMING: 1, UNKNOWN: 2, CLOSED: 3 };

function overlap(preferences, reference) {
  if (!preferences?.length || !reference?.length) return null;
  const normalize = (labels) => new Set(labels.map((label) => label.normalize('NFC').toLowerCase()));
  const wanted = normalize(preferences);
  const available = normalize(reference);
  return Math.round(100 * [...wanted].filter((tag) => available.has(tag)).length / wanted.size);
}

export function scoreFunding({ project, policy, eligibility, fundingType, verifiedRules, rulesetComplete }) {
  const breakdown = {
    semanticRelevance: overlap(project.themes, policy.themes),
    fundingSuitability: typeof fundingType === 'string' ? overlap(project.preferredFundingTypes, [fundingType]) : null,
    applicationReadiness: Array.isArray(project.availableDocuments) && policy.applicationDocuments?.length ?
      overlap(policy.applicationDocuments, project.availableDocuments) ?? 0 : null,
    evidenceConfidence: rulesetComplete ? Math.round(100 * verifiedRules / policy.rules.length) : null,
  };
  const observed = Object.keys(weights).filter((key) => breakdown[key] !== null);
  const observedWeight = observed.reduce((sum, key) => sum + weights[key], 0);
  const hasSuitabilityData = observed.some((key) => key !== 'evidenceConfidence');
  return {
    score: eligibility === 'ELIGIBLE' && hasSuitabilityData ?
      Math.round(observed.reduce((sum, key) => sum + weights[key] * breakdown[key], 0) / observedWeight) : null,
    scoringVersion: 'funding-score-v1',
    scoreBreakdown: { ...breakdown, weights, observedWeight },
  };
}

export function rankEligible(evaluations) {
  return evaluations.filter(({ eligibility }) => eligibility === 'ELIGIBLE')
    .sort((a, b) => availability[a.callStatus] - availability[b.callStatus] ||
      (b.score ?? -1) - (a.score ?? -1) || a.programKey.localeCompare(b.programKey))
    .map(({ programKey, score, callStatus }, index) => ({ rank: index + 1, programKey, score, callStatus }));
}
