import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { IntelligenceError } from '../common/errors.mjs';
import { ollamaClient } from '../llm/ollama-client.mjs';
import { fundingFactsSchema, sourceMetadataSchema } from './funding-schema.mjs';

const systemPrompt = readFileSync(new URL('../../prompts/funding-extractor.md', import.meta.url), 'utf8');
const jsonSchema = z.toJSONSchema(fundingFactsSchema, { io: 'input' });
const maxTextBytes = 10_000;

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
        { role: 'system', content: systemPrompt },
        { role: 'user', content: sourceText },
      ], jsonSchema, options);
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
    const parsed = fundingFactsSchema.safeParse(decoded);
    if (!parsed.success) {
      throw new IntelligenceError('EXTRACTION_INVALID', 'Funding extraction failed schema validation.', 502);
    }

    for (const [minimum, maximum] of [['grantAmountMin', 'grantAmountMax'], ['runtimeMin', 'runtimeMax']]) {
      if (parsed.data[minimum]?.value > parsed.data[maximum]?.value) {
        throw new IntelligenceError('EXTRACTION_INVALID', 'A funding extraction range is reversed.', 502);
      }
    }
    for (const fact of Object.values(parsed.data)) {
      if (fact && !sourceText.includes(fact.excerpt)) {
        throw new IntelligenceError('EVIDENCE_MISMATCH', 'An extracted quote was not found in the funding source.', 502);
      }
    }

    return { source: source.data, facts: parsed.data, evidenceStatus: 'EXCERPTS_MATCHED' };
  };
}

export const extractFundingFacts = createFundingExtractor();
