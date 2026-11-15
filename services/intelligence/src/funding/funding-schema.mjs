import { z } from 'zod';

const text = z.string().trim().min(1).max(250);
const list = (item = text) => z.array(item).min(1).max(30);
const url = z.url({ protocol: /^https?$/ }).max(2048);
const date = z.union([
  z.string().regex(/^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/),
  z.iso.date(),
  z.iso.datetime({ offset: true }),
]);
const amount = z.number().nonnegative();
const minutes = z.number().int().nonnegative();
const fact = (value) => z.strictObject({
  value,
  excerpt: z.string().min(1).max(600).regex(/\S/),
}).nullable();

export const sourceMetadataSchema = z.strictObject({
  sourceUrl: url,
  retrievedAt: z.iso.datetime({ offset: true }),
  demo: z.boolean(),
  page: z.number().int().positive().nullable().optional(),
});

export const fundingFactsSchema = z.strictObject({
  name: fact(text),
  organization: fact(text),
  cycle: fact(text),
  officialUrl: fact(url),
  rulesUrl: fact(url),
  openDate: fact(date),
  deadline: fact(date),
  deadlineTimezone: fact(text),
  fundingType: fact(text),
  grantAmountMin: fact(amount),
  grantAmountMax: fact(amount),
  currency: fact(z.string().regex(/^[A-Z]{3}$/)),
  allowedProjectCountries: fact(list()),
  allowedApplicantCountries: fact(list()),
  requiredDirectorNationality: fact(list()),
  requiredResidence: fact(text),
  legalEntityRequirement: fact(text),
  allowedFormats: fact(list(z.enum(['SHORT', 'FEATURE', 'DOCUMENTARY', 'ANIMATION', 'SERIES']))),
  allowedStages: fact(list(z.enum(['IDEA', 'DEVELOPMENT', 'PRODUCTION', 'POST_PRODUCTION', 'DISTRIBUTION']))),
  runtimeMin: fact(minutes),
  runtimeMax: fact(minutes),
  languageRequirements: fact(list()),
  coproductionRestrictions: fact(list()),
  priorFinancingRequirements: fact(list()),
  priorRecipientRestrictions: fact(list()),
  requiredDocuments: fact(list()),
  applicationUrl: fact(url),
  otherRequirements: fact(list()),
});
