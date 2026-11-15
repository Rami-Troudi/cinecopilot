import { documentApplicability } from '../document-applicability.mjs';

export function sameValue(a, b) {
  const key = (value) => JSON.stringify(Array.isArray(value) ? [...new Set(value)].sort() : value);
  return key(a) === key(b);
}

export function matchingDocument(pin, programKey, documents, registry, now) {
  const [sourceId, programId] = programKey.split(':');
  const source = registry.find(({ id }) => id === sourceId);
  if (!source) return null;
  return documents.find((doc) => {
    const edition = doc.applicability;
    if (doc.status !== 'COLLECTED' || doc.demo !== false || doc.sourceQuality !== 'OFFICIAL' ||
        doc.programKey !== programKey || doc.finalUrl !== pin.sourceUrl ||
        !/^[a-f0-9]{64}$/.test(doc.sha256 ?? '') ||
        (pin.contentSha256 ? edition?.contentSha256 !== pin.contentSha256 : doc.sha256 !== pin.sha256) ||
        edition?.status !== 'CURRENT' || edition.cycle !== pin.cycle || edition.edition !== pin.edition ||
        edition.officialUrl !== doc.finalUrl || edition.retrievedAt !== doc.retrievedAt || !Array.isArray(edition.evidence) ||
        !Number.isFinite(Date.parse(doc.retrievedAt)) || Date.parse(doc.retrievedAt) > now.getTime()) return false;
    // Recheck the reviewed window using the edition passages verified during collection.
    return documentApplicability({
      ...doc, sections: edition.evidence.map(({ page, excerpt }) => ({ page, text: excerpt })),
    }, source, programId, now, edition.contentSha256).status === 'CURRENT';
  }) ?? null;
}

export function verifiedRuleEvidence(proof, program, run, registry, now) {
  if (run.demo !== false || program.editionConflict || program.conflicts?.includes(proof.factField) ||
      !sameValue(program.currentFacts?.[proof.factField], proof.factValue)) return [];
  const doc = matchingDocument(proof, program.programKey, run.documents, registry, now);
  if (!doc) return [];
  return (program.evidence?.[proof.factField] ?? []).filter((item) => {
    const edition = item.documentApplicability;
    if (!sameValue(item.value, proof.factValue) || item.sourceUrl !== doc.finalUrl ||
        item.retrievedAt !== doc.retrievedAt || item.page !== proof.page ||
        edition?.status !== 'CURRENT' || edition.edition !== proof.edition || edition.cycle !== proof.cycle ||
        !item.excerpt || !proof.excerpt.includes(item.excerpt)) return false;
    if (!proof.context) return item.excerpt === proof.excerpt;
    return item.scopeContext?.page === proof.page &&
      item.scopeContext.excerpt === proof.context && item.scopeContext.rule === proof.excerpt;
  }).map((item) => ({ ...item, sha256: doc.sha256 }));
}

const candidateFields = {
  allowedFormats: 'format', allowedStages: 'stage', runtimeMin: 'runtimeMinutes', runtimeMax: 'runtimeMinutes',
  allowedProjectCountries: 'projectCountry', allowedApplicantCountries: 'applicantCountry',
  requiredDirectorNationality: 'directorNationality', requiredResidence: 'residencyRole',
  legalEntityRequirement: 'applicantLegalStatus', coproductionRestrictions: 'productionRequirements',
  priorFinancingRequirements: 'financingRequirements', priorRecipientRestrictions: 'mandatoryRestrictions',
  languageRequirements: 'languageRequirements', otherRequirements: 'mandatoryRestrictions',
};

export function observedConditions(program, project, reviewed) {
  return Object.entries(candidateFields).flatMap(([factField, field]) => {
    if (reviewed.has(factField)) return [];
    const evidence = program.evidence?.[factField];
    if (!evidence?.length) return [];
    return [{
      id: 'observed-' + factField, field, status: 'UNKNOWN', applicability: 'UNVERIFIED', evidence,
      actual: project[field] ?? null, observedValues: evidence.map(({ value }) => value),
      reason: program.conflicts?.includes(factField) ? 'CONFLICTING_EVIDENCE' : 'RULE_REVIEW_REQUIRED',
      originalCondition: evidence.map(({ excerpt }) => excerpt),
    }];
  });
}

export function observedFundingFacts(program) {
  return ['fundingType', 'currency', 'grantAmountMin', 'grantAmountMax'].flatMap((field) => {
    const value = program.facts?.[field];
    const evidence = program.evidence?.[field]?.filter((item) => sameValue(item.value, value));
    return value != null && evidence?.length ? [{ field, value, evidence }] : [];
  });
}
