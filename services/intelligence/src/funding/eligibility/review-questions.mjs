const country = (prompt, profileField) => ({ type: 'COUNTRY_CODE', prompt, profileField });
const toggle = (prompt, profileField) => ({ type: 'BOOLEAN', prompt, profileField });
const questionBank = {
  applicantCountry: country('Dans quel pays le candidat est-il établi ?', 'applicantCountry'),
  directorNationality: country('Quelle est la nationalité de la personne qui réalise le film ?', 'directorNationality'),
  directorResidence: country('Dans quel pays la personne qui réalise le film réside-t-elle ?', 'directorResidence'),
  producerNationality: country('Quelle est la nationalité de la personne qui produit le film ?', 'producerNationality'),
  producerResidence: country('Dans quel pays la personne qui produit le film réside-t-elle ?', 'producerResidence'),
  applicantLegalStatus: {
    type: 'SELECT', prompt: 'Quel est le statut juridique du candidat ?', profileField: 'applicantLegalStatus',
    options: ['INDIVIDUAL', 'PRODUCTION_COMPANY', 'NONPROFIT', 'OTHER'],
  },
  primaryExploitation: {
    type: 'SELECT', prompt: 'Quelle est la destination principale de diffusion du film ?',
    profileField: 'primaryExploitation', options: ['TV', 'ONLINE', 'THEATRICAL', 'OTHER'],
  },
  'mandatoryRestrictions.creative-documentary': toggle('Le projet est-il un documentaire de création ?', 'creativeDocumentary'),
  'productionRequirements.funding-for-production': toggle('La demande porte-t-elle sur une activité de production ?', 'fundingForProduction'),
  'productionRequirements.has-coproduction': toggle('Une coproduction est-elle prévue ?', 'hasCoproduction'),
  projectCountry: { type: 'COUNTRY_CODE', prompt: 'Quel est le pays de production du projet ?' },
  format: { type: 'PROJECT_FIELD', prompt: 'Quel est le genre principal du projet ?' },
  stage: { type: 'PROJECT_FIELD', prompt: 'À quel stade le projet se trouve-t-il ?' },
  runtimeMinutes: { type: 'PROJECT_FIELD', prompt: 'Quelle est la durée totale du projet en minutes ?' },
  budget: { type: 'PROJECT_FIELD', prompt: 'Quels sont le budget total et sa devise ?' },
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
    field, ...(questionBank[field] ?? { type: 'PROJECT_FIELD', prompt: 'Compléter la donnée du projet requise par le règlement.' }),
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
