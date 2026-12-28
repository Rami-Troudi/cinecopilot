import { IntelligenceError } from '../common/errors.mjs';

const terms = {
  FUNDING: 'film fund grant call for projects appel à projets cinéma',
  FESTIVAL: 'festival film call for entries',
  MARKET: 'film market pitching lab',
  INDUSTRY_CONTACT: 'film producer production company producteur cinéma',
  LOCATION: 'filming location permit lieu tournage autorisation',
};

const formats = new Set(['SHORT', 'FEATURE', 'DOCUMENTARY', 'ANIMATION', 'SERIES']);
const stages = new Set(['IDEA', 'DEVELOPMENT', 'PRODUCTION', 'POST_PRODUCTION', 'DISTRIBUTION']);
const countryNames = new Map();
const locales = ['fr', 'en', 'ar'].map((locale) => new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' }));
const countryKey = (value) => value.normalize('NFC').trim().toLowerCase();

for (const first of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  for (const second of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const code = first + second;
    const names = locales.map((locale) => locale.of(code));
    if (!names[0] || names[0] === code) continue;
    for (const alias of [code, ...names.filter(Boolean)]) countryNames.set(countryKey(alias), names[0]);
  }
}

export function buildQueries(project, kind) {
  if (typeof project?.country !== 'string' || !project.country.trim() ||
      typeof project.format !== 'string' || !project.format.trim()) {
    throw new IntelligenceError('invalid_project', 'invalid_project', 400);
  }
  if (!Object.hasOwn(terms, kind)) {
    throw new IntelligenceError('invalid_kind', 'invalid_kind', 400);
  }

  const country = countryNames.get(countryKey(project.country));
  const format = formats.has(project.format) ? project.format : null;
  const stage = stages.has(project.stage) ? project.stage : null;
  return [
    [terms[kind], country, format, stage].filter(Boolean).join(' '),
    [terms[kind], country, 'francophonie', stage].filter(Boolean).join(' '),
  ];
}
