import { readFileSync } from 'node:fs';
import { IntelligenceError } from '../common/errors.mjs';
import { ollamaClient } from '../llm/ollama-client.mjs';
import { fundingFactsSchema, sourceMetadataSchema } from './funding-schema.mjs';
import { claimIssue } from './funding-evidence.mjs';

const systemPrompt = readFileSync(new URL('../../prompts/funding-extractor.md', import.meta.url), 'utf8');
const fields = Object.keys(fundingFactsSchema.shape);
const emptyFacts = Object.fromEntries(fields.map((key) => [key, null]));
const extractionPrompt = systemPrompt + '\nAllowed keys: ' + fields.join(', ') + '.';
const maxTextBytes = 10_000;

function sourceQuote(text, excerpt) {
  if (text.includes(excerpt)) return excerpt;
  // Accepter l’apostrophe typographique, puis renvoyer la graphie exacte de la source.
  const index = text.replaceAll('’', "'").indexOf(excerpt.replaceAll('’', "'"));
  return index < 0 ? null : text.slice(index, index + excerpt.length);
}

export function createFundingExtractor(client = ollamaClient) {
  return async function extractFundingFacts(sourceText, sourceMetadata, options) {
    if (typeof sourceText !== 'string' || !sourceText.trim() ||
        Buffer.byteLength(sourceText, 'utf8') > maxTextBytes) {
      throw new IntelligenceError('SOURCE_UNREADABLE', 'Expected nonempty funding source text up to 10000 UTF-8 bytes.', 422);
    }
    const source = sourceMetadataSchema.safeParse(sourceMetadata);
    if (!source.success) {
      throw new IntelligenceError('INVALID_SOURCE_METADATA', 'Funding source metadata is invalid.', 400);
    }
    const hostname = new URL(source.data.sourceUrl).hostname.replace(/\.$/, '');
    if (!source.data.demo && /(?:^|\.)(?:invalid|test|example|example\.(?:com|net|org))$/.test(hostname)) {
      throw new IntelligenceError('INVALID_SOURCE_METADATA', 'Placeholder sources must be marked as demo data.', 400);
    }

    let output;
    try {
      output = await client.chatStructured([
        { role: 'system', content: options?.allowedFields?.length ?
          systemPrompt + '\nReturn only these field keys: ' + options.allowedFields.join(', ') + '.' : extractionPrompt },
        { role: 'user', content: sourceText },
      ], 'json', options);
    } catch (error) {
      if (error instanceof IntelligenceError && error.code === 'MODEL_RESPONSE_INVALID') {
        throw new IntelligenceError('EXTRACTION_INVALID', error.message, 502);
      }
      throw error;
    }

    let decoded;
    try {
      decoded = JSON.parse(output);
    } catch {
      throw new IntelligenceError('EXTRACTION_INVALID', 'Funding extraction is not valid JSON.', 502);
    }
    if (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)) {
      throw new IntelligenceError('EXTRACTION_INVALID', 'Funding extraction is not a JSON object.', 502);
    }
    const facts = { ...emptyFacts };
    const rejectedFields = [];
    for (const [field, claim] of Object.entries(decoded)) {
      if (!Object.hasOwn(emptyFacts, field)) {
        throw new IntelligenceError('EXTRACTION_INVALID', 'Funding extraction contains an unknown field.', 502);
      }
      if (claim && Object.keys(claim).length === 2 && claim.value === null && claim.excerpt === null) continue;
      const validation = fundingFactsSchema.shape[field].safeParse(claim);
      if (!validation.success) {
        rejectedFields.push({ code: 'EXTRACTION_INVALID', message: 'Invalid field: ' + field + '.' });
      } else if (validation.data) {
        const excerpt = sourceQuote(sourceText, validation.data.excerpt);
        if (excerpt === null) {
          rejectedFields.push({ code: 'EVIDENCE_MISMATCH', message: 'Quote not found for ' + field + '.' });
        } else {
          const fact = { ...validation.data, excerpt };
          const eligibilityContext = options?.eligibilityContext;
          const issue = claimIssue(field, fact, eligibilityContext && sourceText.includes(eligibilityContext) ?
            eligibilityContext : undefined);
          if (issue) rejectedFields.push({ code: 'EVIDENCE_MISMATCH', message: field + ': ' + issue });
          else facts[field] = fact;
        }
      }
    }
    if (rejectedFields.length && !Object.values(facts).some(Boolean)) {
      throw new IntelligenceError(rejectedFields[0].code, rejectedFields[0].message, 502);
    }

    for (const [minimum, maximum] of [['grantAmountMin', 'grantAmountMax'], ['runtimeMin', 'runtimeMax']]) {
      if (facts[minimum]?.value > facts[maximum]?.value) {
        throw new IntelligenceError('EXTRACTION_INVALID', 'A funding extraction range is reversed.', 502);
      }
    }

    return {
      source: source.data, facts, evidenceStatus: 'EXCERPTS_MATCHED',
      ...(rejectedFields.length ? { rejectedFields } : {}),
    };
  };
}

export const extractFundingFacts = createFundingExtractor();
