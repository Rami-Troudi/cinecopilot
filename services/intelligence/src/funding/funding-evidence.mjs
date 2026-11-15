function fold(text) {
  return text.normalize('NFKD').replace(/\p{Diacritic}/gu, '').replaceAll('’', "'").toLowerCase();
}

const phaseEvidence = {
  IDEA: /\b(?:idea|idee)\b/,
  DEVELOPMENT: /\b(?:development|developpement)\b/,
  PRODUCTION: /(?<!post[- ])(?<!post-\))(?<!pre[- ])\bproduction\b/,
  POST_PRODUCTION: /\bpost[- ]production\b|\(post-\)production\b/,
  DISTRIBUTION: /\b(?:distribution|diffusion|release)\b/,
};
const formatEvidence = {
  SHORT: /\b(?:shorts?|courts? metrages?)\b/,
  FEATURE: /\b(?:features?|longs? metrages?)\b/,
  DOCUMENTARY: /\b(?:documentary|documentaries|documentaires?)\b/,
  ANIMATION: /\b(?:animation|animated)\b/,
  SERIES: /\b(?:series|serials?)\b/,
};
const quotedLists = new Set([
  'languageRequirements', 'coproductionRestrictions', 'priorFinancingRequirements', 'priorRecipientRestrictions',
  'requiredDocuments', 'otherRequirements',
]);

const monthNames = [
  'janvier|january', 'fevrier|february', 'mars|march', 'avril|april', 'mai|may', 'juin|june',
  'juillet|july', 'aout|august', 'septembre|september', 'octobre|october', 'novembre|november', 'decembre|december',
];
const cutoff = /\b(?:deadline|date limite|date butoir|closes?|cloture|cutoff|au plus tard)\b/;
const opening = /\b(?:opens?|opening|ouvre|ouverte?s?|ouverture)\b/;
// Une fourchette énoncée (« entre 5 000 et 15 000 », « between 5,000 and 15,000 ») borne les deux extrémités.
const amountRange = /\b(?:entre|between)\s+\D{0,6}\d[\d\s.,  ]*\D{0,6}\s(?:et|and)\s+\D{0,6}\d/;

export function matchesProgramHeading(name, headings) {
  const words = (value) => fold(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const label = ' ' + words(name) + ' ';
  const candidates = headings.filter(Boolean).map(words).filter(Boolean);
  return !candidates.length || candidates.some((candidate) => {
    const heading = ' ' + candidate + ' ';
    return heading.includes(label) || (candidate.includes(' ') && label.includes(heading));
  });
}

function supportsCalendarDate(quote, value) {
  // Garder un décalage exact seulement s’il est imprimé ; une heure locale n’est pas UTC.
  if (value.includes('T')) return quote.includes(value.toLowerCase());
  if (value.length === 10 && quote.includes(value)) return true;
  const [year, month, day] = value.split('-');
  if (!month || !day) return false;
  const names = monthNames[Number(month) - 1];
  const dayPattern = '0?' + Number(day) + '(?:er|st|nd|rd|th)?';
  return new RegExp('\\b(?:' + dayPattern + '\\s+(?:' + names + ')|(?:' + names + ')\\s+' +
    dayPattern + '),?\\s+' + year + '\\b').test(quote);
}

function containsAmount(excerpt, value) {
  return [...excerpt.matchAll(/(?<![\p{L}\d])\d+(?:[ ,.\u00a0\u202f]\d{3})*(?:[.,]\d{1,2})?(?!\d)/gu)].some(([number]) => {
    const normalized = number.replace(/[ ,.\u00a0\u202f](?=\d{3}(?:\D|$))/g, '').replace(',', '.');
    return Number(normalized) === value;
  });
}

export function claimIssue(field, { value, excerpt }, eligibilityContext = '') {
  const quote = fold(excerpt);
  if (field === 'name' || field === 'organization') {
    const text = quote.replace(/https?:\/\/\S+|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/g, '').replace(/\s+/g, ' ');
    if (!text.includes(fold(value).replace(/\s+/g, ' '))) return 'The named entity is not stated in the citation.';
  }

  if (field === 'cycle') {
    const label = fold(value);
    const year = label.match(/\b(?:19|20)\d{2}\b/)?.[0];
    const edition = /\b(?:edition|cycle|session|round)\b/;
    const statedYear = year && quote.match(/\b\d{4}\b/g)?.includes(year) &&
      !cutoff.test(quote) && !/\b(?:closed|notification|announcement)\b/.test(quote) &&
      (label === year || quote.includes(label));
    if (!statedYear && !(edition.test(label) && quote.includes(label))) {
      return 'The citation does not identify a funding edition.';
    }
  }

  if (field === 'deadline' || field === 'openDate') {
    if (!(field === 'deadline' ? cutoff : opening).test(quote) || !supportsCalendarDate(quote, value)) {
      return 'The citation does not establish this application date and precision.';
    }
  }

  if (field === 'deadlineTimezone') {
    const timezone = fold(value).trim();
    const timeRole = cutoff.test(quote) || /\b(?:submission|soumission|candidature|depot)\b/.test(quote);
    const explicitZone = quote.includes(timezone) &&
      /^(?:[+-]\d{2}:\d{2}|[a-z]{2,5}|[a-z]+\/[a-z_]+(?:\/[a-z_]+)?|(?:utc|gmt)[+-]\d{1,2}(?::\d{2})?)$/.test(timezone) &&
      (/[+\-/]/.test(timezone) || excerpt.match(/[A-Z]{2,5}/g)?.includes(value.toUpperCase()));
    if (!timeRole || !explicitZone) return 'The citation does not explicitly state this time zone for submission.';
  }

  if (field === 'grantAmountMin' || field === 'grantAmountMax') {
    const qualifier = field === 'grantAmountMin' ?
      /\b(?:minimum|at least|starts? at|a partir de|au moins|from\s+\D*\d+.+\bto\b)\b/ :
      /\b(?:maximum|max\.?|up to|jusqu'a|plafond|plafonne(?:e|s|es)?|au plus|from\s+\D*\d+.+\bto\b)\b/;
    const scoped = /\b(?:developpement|development|production|realisation|scriptwriting|ecriture)\b|\bbudget\b/;
    if (!containsAmount(excerpt, value) || !(qualifier.test(quote) || amountRange.test(quote)) || scoped.test(quote)) {
      return 'The citation does not state this amount as a program-wide bound.';
    }
  }

  if (field === 'allowedStages' && value.some((stage) => !phaseEvidence[stage].test(quote))) {
    return 'The citation does not explicitly name every listed stage.';
  }
  // Un stade cité dans une exclusion n’est pas un stade admis.
  if (field === 'allowedStages' &&
      /\b(?:not eligible|ineligible|excluded|ne sont pas (?:eligibles|admis)|non (?:eligibles?|admissibles?)|exclue?s?)\b/.test(quote)) {
    return 'The citation excludes the listed stages instead of allowing them.';
  }

  if (field === 'allowedFormats' && (
    value.some((format) => !formatEvidence[format].test(quote)) ||
    !/\b(?:eligib\w*|admissib\w*|accept\w*|apply|qualif\w*|supports?|soutien\w*|soutient|cible\w*|reserve\w*|finance\w*)\b/.test(quote + ' ' + fold(eligibilityContext)) ||
    /\b(?:not eligible|ineligible|ne sont pas eligibles|non admissibles)\b/.test(quote))) {
    return 'The citation does not affirm eligibility for every listed format.';
  }

  if ((field === 'runtimeMin' || field === 'runtimeMax') &&
      /\b(?:trailer|teaser|demo|bande-annonce|sample|montage|rough cut|sequence montee)\b/.test(quote)) {
    return 'The duration applies to submitted material or to a cut, rather than to the film.';
  }

  if (field === 'currency' && !/\b(?:grants?|awards?|funding|aides?|subventions?|financements?|soutiens?|plafonds?)\b/.test(quote)) {
    return 'The currency is not tied to an award in the citation.';
  }

  if (field === 'priorRecipientRestrictions' &&
      !/\b(?:previous recipients?|prior awards?|previously funded|previously (?:received|awarded)|already (?:received|awarded|funded)|deja (?:recu|beneficie|obtenu)|anciens? beneficiaires?)\b/.test(quote)) {
    return 'The citation does not establish previous receipt of funding or an award.';
  }
  if (field === 'priorFinancingRequirements' && (
    !/\b(?:secured|confirmed|guaranteed|already financed|prior funding|deja finance|financement acquis|financement confirme|financement garanti)\b/.test(quote) ||
    !/\b(?:must|required|at least|minimum|exige\w*|obligatoire|doit|au moins)\b/.test(quote))) {
    return 'The citation does not establish a condition on financing already obtained or secured.';
  }
  if (quotedLists.has(field)) {
    const words = (text) => ' ' + fold(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
    if (value.some((item) => !words(quote).includes(words(item)))) {
      return 'Each listed requirement must appear in the same citation with its source wording.';
    }
  }

  const countryScope = {
    allowedProjectCountries: /\b(?:filmed in|shot in|production countr(?:y|ies)|tournage|pays de production)\b/,
    allowedApplicantCountries: /\b(?:applicant|candidat|producer|producteur|residen\w*)\b/,
    requiredDirectorNationality: /\b(?:nationalit\w*|ressortissant\w*)\b/,
  };
  if (countryScope[field] && (!countryScope[field].test(quote) || value.some((item) => !quote.includes(fold(item))))) {
    return 'The citation does not name these places for the stated role.';
  }

  return null;
}
