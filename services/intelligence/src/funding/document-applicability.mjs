import { createHash } from 'node:crypto';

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

// Une revue fixe les octets exacts ou des sections HTML normalisées, et des passages localisés indépendamment.
// Toute modification du contenu revu exige une nouvelle revue, même à URL identique.
export function documentApplicability(document, source, programId, now, trustedContentSha256) {
  const review = reviewedEdition(document, source, programId, trustedContentSha256);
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
    ...(review.contentReview ? { contentSha256: review.contentReview.sha256 } : {}),
  });
  if (metadata.cycle && review.superseded?.reviewedOn <= now.toISOString().slice(0, 10)) {
    return { ...metadata, status: 'HISTORICAL', reason: 'SUPERSEDED_CYCLE', supersededBy: review.superseded };
  }
  const { opensOn, closesOn, timezone } = review.application ?? {};
  if (!metadata.edition || !metadata.cycle || !isDate(opensOn) || !isDate(closesOn) || !timezone) return metadata;
  if (opensOn >= closesOn || [metadata.publishedOn, metadata.effectiveOn].some((day) => day && day > closesOn)) {
    return { ...metadata, reason: 'CONFLICTING_EDITION_DATES' };
  }
  const dayAtOffset = (hours) => new Date(now.getTime() + hours * 3_600_000).toISOString().slice(0, 10);
  const today = timezone === 'APPLICANT_LOCAL' ? dayAtOffset(-12) :
    new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now);
  const latestDay = timezone === 'APPLICANT_LOCAL' ? dayAtOffset(14) : today;
  const application = { opensOn, closesOn, timezone };
  if (today > closesOn) return { ...metadata, application, status: 'HISTORICAL', reason: 'APPLICATION_WINDOW_ENDED' };
  // Une revue limitée à la date n’établit pas l’instant exact de la limite.
  if (latestDay >= closesOn || [metadata.publishedOn, metadata.effectiveOn].some((day) => day && day > today)) {
    return { ...metadata, application, reason: 'APPLICATION_BOUNDARY_UNRESOLVED' };
  }
  return { ...metadata, application, status: 'CURRENT', reason: 'VERIFIED_EDITION_AND_WINDOW' };
}

export function reviewedHtmlContentHash(document, headings) {
  if (!['text/html', 'application/xhtml+xml'].includes(document.contentType)) return null;
  const selected = document.sections.filter(({ section }) => headings.includes(section));
  if (selected.length !== headings.length || selected.some(({ section }, index) => section !== headings[index])) return null;
  return createHash('sha256').update(JSON.stringify(selected.map(({ section, text }) => [section, text]))).digest('hex');
}

export function reviewedEdition(document, source, programId, trustedContentSha256) {
  return source.documentEditions?.find(({ url, sha256, program, evidence, contentReview }) =>
    url === document.finalUrl && program === programId &&
    (contentReview ? ['text/html', 'application/xhtml+xml'].includes(document.contentType) &&
      contentReview.sha256 === (trustedContentSha256 ?? reviewedHtmlContentHash(document, contentReview.sections)) :
      sha256 === document.sha256) &&
    evidence.length > 0 && evidence.every(({ page, excerpt }) =>
      document.sections.some((section) => section.page === page && section.text.includes(excerpt))));
}
