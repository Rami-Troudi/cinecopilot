const date = /^\d{4}-\d{2}-\d{2}$/;
function isDate(value) {
  return date.test(value) && !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value + 'T');
}
const statedLabels = {
  cycle: /\b(?:call year|application cycle|cycle de candidature|année de l’appel)\s*:\s*((?:19|20)\d{2})\b/giu,
  edition: /\b(?:edition|édition|version)\s*:?\s*(\d+(?:\.\d+)+|(?:19|20)\d{2})\b/giu,
  publishedOn: /\b(?:published on|publication date|date de publication)\s*:\s*(\d{4}-\d{2}-\d{2})\b/giu,
  effectiveOn: /\b(?:effective (?:on|date)|date d’entrée en vigueur)\s*:\s*(\d{4}-\d{2}-\d{2})\b/giu,
};

function readStatedLabels(sections) {
  const stated = {};
  const evidence = [];
  for (const [field, pattern] of Object.entries(statedLabels)) {
    const matches = sections.flatMap(({ page, text }) =>
      [...text.matchAll(pattern)].map(([excerpt, value]) => ({ page, excerpt, value })));
    if (new Set(matches.map(({ value }) => value)).size !== 1) continue;
    const [match] = matches;
    if (field.endsWith('On') && !isDate(match.value)) continue;
    stated[field] = match.value;
    evidence.push({ field, page: match.page, excerpt: match.excerpt });
  }
  return { ...stated, evidence };
}

// An edition review is bound to the exact bytes and independently located passages.
// A changed document requires review even if the publisher keeps the same URL.
export function documentApplicability(document, source, programId, now) {
  const review = reviewedEdition(document, source, programId);
  const metadata = {
    organization: source.organization,
    program: review?.programName ?? programId,
    cycle: null,
    edition: null,
    documentType: document.contentType === 'application/pdf' ? 'PDF' : 'HTML',
    documentRole: review?.documentRole ?? null,
    publishedOn: null,
    effectiveOn: null,
    officialUrl: document.finalUrl,
    retrievedAt: document.retrievedAt,
    status: 'UNKNOWN',
    reason: 'EDITION_UNRESOLVED',
    evidence: [],
  };
  if (!review) return { ...metadata, ...readStatedLabels(document.sections) };
  Object.assign(metadata, {
    cycle: review.cycle ?? null,
    edition: review.edition ?? null,
    publishedOn: review.publishedOn ?? null,
    effectiveOn: review.effectiveOn ?? null,
    evidence: review.evidence,
  });
  if (metadata.cycle && review.superseded?.reviewedOn <= now.toISOString().slice(0, 10)) {
    return { ...metadata, status: 'HISTORICAL', reason: 'SUPERSEDED_CYCLE', supersededBy: review.superseded };
  }
  const { opensOn, closesOn, timezone } = review.application ?? {};
  if (!metadata.edition || !metadata.cycle || !isDate(opensOn) || !isDate(closesOn) || !timezone) return metadata;
  if (opensOn >= closesOn || [metadata.publishedOn, metadata.effectiveOn].some((day) => day && day > closesOn)) {
    return { ...metadata, reason: 'CONFLICTING_EDITION_DATES' };
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now);
  const application = { opensOn, closesOn, timezone };
  if (today > closesOn) return { ...metadata, application, status: 'HISTORICAL', reason: 'APPLICATION_WINDOW_ENDED' };
  // A date-only review does not establish the precise boundary instant.
  if (today === closesOn || [metadata.publishedOn, metadata.effectiveOn].some((day) => day && day > today)) {
    return { ...metadata, application, reason: 'APPLICATION_BOUNDARY_UNRESOLVED' };
  }
  return { ...metadata, application, status: 'CURRENT', reason: 'VERIFIED_EDITION_AND_WINDOW' };
}

export function reviewedEdition(document, source, programId) {
  return source.documentEditions?.find(({ url, sha256, program, evidence }) =>
    url === document.finalUrl && sha256 === document.sha256 && program === programId &&
    evidence.length > 0 && evidence.every(({ page, excerpt }) =>
      document.sections.some((section) => section.page === page && section.text.includes(excerpt))));
}
