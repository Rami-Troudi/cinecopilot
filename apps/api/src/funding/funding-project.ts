import type { FilmProject } from '@prisma/client';
import { z } from 'zod';

const formats = new Set(['SHORT', 'FEATURE', 'DOCUMENTARY', 'ANIMATION', 'SERIES']);
const stages = new Set(['IDEA', 'DEVELOPMENT', 'PRODUCTION', 'POST_PRODUCTION', 'DISTRIBUTION']);
const aliases = new Map<string, string>();
const locales = ['fr', 'en', 'ar'].map((locale) => new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' }));
const key = (value: string) => value.normalize('NFC').trim().toLowerCase();
for (const first of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  for (const second of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
    const code = first + second;
    if (['AC', 'CP', 'DG', 'EA', 'EU', 'IC', 'QO', 'TA', 'UN', 'XK', 'ZZ'].includes(code)) continue;
    const names = locales.map((locale) => locale.of(code));
    if (!names[0] || names[0] === code || new Intl.Locale('und-' + code).region !== code) continue;
    for (const alias of [code, ...names]) if (alias) aliases.set(key(alias), code);
  }
}

const countryCode = z.string().trim().regex(/^[A-Za-z]{2}$/).transform((value) => value.toUpperCase())
  .refine((value) => aliases.get(key(value)) === value).nullish();
const profileSchema = z.strictObject({
  applicantCountry: countryCode, directorNationality: countryCode, directorResidence: countryCode,
  producerNationality: countryCode, producerResidence: countryCode,
  applicantLegalStatus: z.enum(['INDIVIDUAL', 'PRODUCTION_COMPANY', 'NONPROFIT', 'OTHER']).nullish(),
  primaryExploitation: z.enum(['TV', 'ONLINE', 'THEATRICAL', 'OTHER']).nullish(),
  creativeDocumentary: z.boolean().nullish(), fundingForProduction: z.boolean().nullish(),
  hasCoproduction: z.boolean().nullish(),
});
export type EligibilityProfile = z.infer<typeof profileSchema>;
export const fundingRunBody = z.strictObject({
  eligibilityProfile: profileSchema.optional(),
  reuseRunId: z.uuidv4().optional(),
});

export function mapFundingProject(
  project: Pick<FilmProject, 'country' | 'format' | 'stage' | 'budgetEur' | 'runtimeMinutes'>,
  profile: EligibilityProfile = {},
) {
  const country = aliases.get(key(project.country));
  const format = project.format.trim().toUpperCase();
  const stage = project.stage.trim().toUpperCase();
  const validStage = stages.has(stage) ? stage : undefined;
  const budget = project.budgetEur !== null && Number.isSafeInteger(project.budgetEur) && project.budgetEur >= 0
    ? { amount: project.budgetEur, currency: 'EUR' } : undefined;
  const runtime = project.runtimeMinutes !== null && Number.isSafeInteger(project.runtimeMinutes) && project.runtimeMinutes > 0
    ? project.runtimeMinutes : undefined;
  const { creativeDocumentary, fundingForProduction, hasCoproduction, ...applicantAndDistribution } = profile;
  const supplied = Object.fromEntries(Object.entries(applicantAndDistribution).filter(([, value]) => value != null));
  return {
    // Des valeurs fixes gardent le contrat de recherche valide ; le planificateur ignore les catégories inconnues.
    publicSearch: { country: country ?? 'UNKNOWN', format: formats.has(format) ? format : 'UNKNOWN', stage: validStage },
    evaluation: {
      projectCountry: country, format: formats.has(format) ? format : undefined, stage: validStage, budget, runtimeMinutes: runtime,
      ...supplied,
      ...(creativeDocumentary != null ? { mandatoryRestrictions: { 'creative-documentary': creativeDocumentary } } : {}),
      ...(fundingForProduction != null || hasCoproduction != null ? { productionRequirements: {
        ...(fundingForProduction != null ? { 'funding-for-production': fundingForProduction } : {}),
        ...(hasCoproduction != null ? { 'has-coproduction': hasCoproduction } : {}),
      } } : {}),
    },
  };
}
