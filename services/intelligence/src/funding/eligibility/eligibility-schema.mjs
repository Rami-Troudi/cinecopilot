import { z } from 'zod';
import { fundingFactsSchema } from '../funding-schema.mjs';

const label = z.string().trim().min(1).max(160);
const id = z.string().regex(/^[a-z][a-z0-9-]{0,79}$/);
const country = z.string().regex(/^[A-Z]{2}$/);
const currency = z.string().regex(/^[A-Z]{3}$/);
const format = z.enum(['SHORT', 'FEATURE', 'DOCUMENTARY', 'ANIMATION', 'SERIES', 'FICTION']);
const stage = z.enum(['IDEA', 'DEVELOPMENT', 'PRODUCTION', 'POST_PRODUCTION', 'DISTRIBUTION']);
const exploitation = z.enum(['TV', 'ONLINE', 'THEATRICAL', 'OTHER']);
const money = z.number().nonnegative();
const runtime = z.number().int().positive();
const assertionFields = ['productionRequirements', 'distributionRequirements', 'mandatoryRestrictions'];
const categorical = {
  format, stage, primaryExploitation: exploitation, applicantLegalStatus: label,
  projectCountry: country, applicantCountry: country, directorNationality: country, directorResidence: country,
  producerNationality: country, producerResidence: country,
};
const assertion = z.record(id, z.boolean().nullable());
const optional = (schema) => schema.nullish();
export const projectSchema = z.strictObject({
  ...Object.fromEntries(Object.entries(categorical).map(([key, schema]) => [key, optional(schema)])),
  runtimeMinutes: optional(runtime),
  budget: optional(z.strictObject({ amount: money, currency })),
  ...Object.fromEntries(assertionFields.map((key) => [key, optional(assertion)])),
  themes: optional(z.array(label).max(40)),
  preferredFundingTypes: optional(z.array(label).max(20)),
  availableDocuments: optional(z.array(label).max(40)),
});

const listCheck = (field, value) => z.strictObject({
  field: z.literal(field), operator: z.literal('IN'), expected: z.array(value).min(1).max(50),
  ambiguous: z.array(value).max(50).optional(),
});
const checkSchema = z.discriminatedUnion('field', [
  ...Object.entries(categorical).map(([field, schema]) => listCheck(field, schema)),
  z.strictObject({ field: z.literal('runtimeMinutes'), operator: z.enum(['MIN', 'MAX']), expected: runtime }),
  z.strictObject({ field: z.literal('budget'), operator: z.enum(['MIN', 'MAX']), expected: money, currency }),
  ...assertionFields.map((field) => z.strictObject({
    field: z.literal(field), operator: z.literal('EQUALS'), key: id, expected: z.boolean(),
  })),
]).refine((check) => !check.ambiguous?.some((value) => check.expected.includes(value)),
  'An expected value cannot also be marked ambiguous.');
const excerpt = z.string().min(1).max(2_000);
const pinSchema = z.strictObject({
  sourceUrl: z.url({ protocol: /^https?$/ }),
  cycle: label, edition: label, sha256: z.string().regex(/^[a-f\d]{64}$/).optional(),
  contentSha256: z.string().regex(/^[a-f\d]{64}$/).optional(),
});
const oneFingerprint = ({ sha256, contentSha256 }) => Boolean(sha256) !== Boolean(contentSha256);
const factField = z.enum(Object.keys(fundingFactsSchema.shape));
const condition = z.strictObject({
  page: z.number().int().positive().nullable(),
  excerpt,
  context: excerpt.optional(),
});
export const ruleSchema = z.strictObject({
  id,
  check: checkSchema,
  scope: z.array(checkSchema).max(10).default([]),
  proof: pinSchema.extend({
    ...condition.shape,
    factField,
    factValue: z.unknown(),
  }),
}).superRefine(({ proof }, ctx) => {
  if (!oneFingerprint(proof)) {
    ctx.addIssue({ code: 'custom', path: ['proof'], message: 'One reviewed fingerprint is required.' });
  }
  if (!fundingFactsSchema.shape[proof.factField].safeParse({ value: proof.factValue, excerpt: 'proof' }).success) {
    ctx.addIssue({ code: 'custom', path: ['proof', 'factValue'], message: 'Expected a value from the funding facts schema.' });
  }
});

export const policySchema = z.strictObject({
  rules: z.array(ruleSchema).max(100),
  completeness: z.strictObject({
    mandatoryRuleIds: z.array(id).min(1).max(100),
    documents: z.array(pinSchema.refine(oneFingerprint)).min(1).max(20),
  }).optional(),
  themes: z.array(label).max(40).optional(),
  applicationDocuments: z.array(label).min(1).max(40).optional(),
}).refine(({ rules, completeness }) => {
  const ids = new Set(rules.map((rule) => rule.id));
  return ids.size === rules.length && (!completeness ||
    (new Set(completeness.mandatoryRuleIds).size === ids.size &&
      completeness.mandatoryRuleIds.length === ids.size && completeness.mandatoryRuleIds.every((key) => ids.has(key)) &&
      rules.every(({ proof }) => completeness.documents.some((pin) =>
        ['sourceUrl', 'sha256', 'contentSha256', 'cycle', 'edition'].every((key) => pin[key] === proof[key])))));
}, 'The complete inventory must match unique mandatory rules and all of their source editions.');

export const evaluationRequestSchema = z.strictObject({
  runId: z.uuid(),
  programKey: z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/).max(160).optional(),
  project: projectSchema,
});
