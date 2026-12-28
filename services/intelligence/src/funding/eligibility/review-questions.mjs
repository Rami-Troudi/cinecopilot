const country = (prompt, profileField) => ({ type: 'COUNTRY_CODE', prompt, profileField });
const toggle = (prompt, profileField) => ({ type: 'BOOLEAN', prompt, profileField });
const questionBank = {
  applicantCountry: country('In which country is the applicant established?', 'applicantCountry'),
  directorNationality: country('What is the nationality of the film\'s director?', 'directorNationality'),
  directorResidence: country('In which country does the film\'s director live?', 'directorResidence'),
  producerNationality: country('What is the nationality of the film\'s producer?', 'producerNationality'),
  producerResidence: country('In which country does the film\'s producer live?', 'producerResidence'),
  applicantLegalStatus: {
    type: 'SELECT', prompt: 'What is the legal status of the applicant?', profileField: 'applicantLegalStatus',
    options: ['INDIVIDUAL', 'PRODUCTION_COMPANY', 'NONPROFIT', 'OTHER'],
  },
  primaryExploitation: {
    type: 'SELECT', prompt: 'What is the main intended outlet of the film?',
    profileField: 'primaryExploitation', options: ['TV', 'ONLINE', 'THEATRICAL', 'OTHER'],
  },
  'mandatoryRestrictions.creative-documentary': toggle('Is the project a creative documentary?', 'creativeDocumentary'),
  'productionRequirements.funding-for-production': toggle('Is the application for a production activity?', 'fundingForProduction'),
  'productionRequirements.has-coproduction': toggle('Is a co-production planned?', 'hasCoproduction'),
  projectCountry: { type: 'COUNTRY_CODE', prompt: 'What is the country of production of the project?' },
  format: { type: 'PROJECT_FIELD', prompt: 'What is the main genre of the project?' },
  stage: { type: 'PROJECT_FIELD', prompt: 'What stage has the project reached?' },
  runtimeMinutes: { type: 'PROJECT_FIELD', prompt: 'What is the total running time of the project in minutes?' },
  budget: { type: 'PROJECT_FIELD', prompt: 'What are the total budget and its currency?' },
};

export function fundingQuestions(unresolved) {
  const missing = new Map();
  for (const rule of unresolved) {
    for (const check of [rule, ...(rule.scope ?? [])]) {
      if (!['MISSING_PROJECT_INFORMATION', 'BUDGET_CURRENCY_MISMATCH', 'PROJECT_CLASSIFICATION_AMBIGUOUS'].includes(check.reason)) continue;
      const field = check.key ? check.field + '.' + check.key : check.field;
      if (!missing.has(field)) missing.set(field, new Set());
      missing.get(field).add(rule.id);
    }
  }
  return [...missing].map(([field, ids]) => ({
    field, ...(questionBank[field] ?? { type: 'PROJECT_FIELD', prompt: 'Complete the project data required by the rules.' }),
    ruleIds: [...ids],
  }));
}

export function reviewBlockers({ unresolved, evidenceGaps, questions, rulesetComplete }) {
  const reasons = new Set(evidenceGaps.map(({ code }) => code));
  return [
    ...(!rulesetComplete ? ['MANDATORY_INVENTORY_INCOMPLETE'] : []),
    ...(questions.length ? ['PROJECT_DATA_MISSING'] : []),
    ...(unresolved.some(({ reason }) => reason === 'RULE_SCOPE_UNRESOLVED') ? ['RULE_SCOPE_UNRESOLVED'] : []),
    ...(reasons.has('DOCUMENT_UNKNOWN') ? ['SOURCE_EDITION_UNKNOWN'] : []),
    ...(reasons.has('DOCUMENT_HISTORICAL') ? ['HISTORICAL_SOURCE'] : []),
    ...(reasons.has('CONFLICTING_DOCUMENT_EDITIONS') || reasons.has('CONFLICTING_EVIDENCE') ? ['SOURCE_CONFLICT'] : []),
    ...(['RULE_REVIEW_REQUIRED', 'CURRENT_RULE_EVIDENCE_MISSING', 'OFFICIAL_RULE_EVIDENCE_MISSING']
      .some((code) => reasons.has(code)) ? ['OFFICIAL_RULE_EVIDENCE_MISSING'] : []),
  ];
}
