import { Injectable } from '@nestjs/common';
import { request } from 'node:http';
import { analysisSchema, evaluationSchema, validateAgreement, type FundingAnalysis } from './funding-contract';
import type { mapFundingProject } from './funding-project';

export class FundingEngineError extends Error {
  constructor(readonly code: string, readonly retryable = false) {
    super(code);
  }
}

const maxResponseBytes = 24_000_000;
const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
function analysisTimeout() {
  const configured = Number(process.env.FUNDING_ANALYSIS_TIMEOUT_MS ?? 960_000);
  return Number.isInteger(configured) && configured >= 50 && configured <= 1_860_000 ? configured : 960_000;
}

@Injectable()
export class FundingEngineClient {
  async analyze(input: ReturnType<typeof mapFundingProject>, signal: AbortSignal) {
    const payload = await this.post('/research/funding/analyze', { project: input.publicSearch }, analysisTimeout(), signal);
    const parsed = analysisSchema.safeParse(payload);
    if (!parsed.success) throw new FundingEngineError('FUNDING_ENGINE_INVALID_ANALYSIS');
    return parsed.data;
  }

  async evaluate(analysis: FundingAnalysis, input: ReturnType<typeof mapFundingProject>, signal: AbortSignal) {
    const payload = await this.post('/research/funding/evaluate', {
      runId: analysis.runId, project: input.evaluation,
    }, 30_000, signal);
    const parsed = evaluationSchema.safeParse(payload);
    if (!parsed.success || !validateAgreement(analysis, parsed.data)) throw new FundingEngineError('FUNDING_ENGINE_INVALID_EVALUATION');
    return parsed.data;
  }

  private post(path: string, value: unknown, timeoutMs: number, parent: AbortSignal): Promise<unknown> {
    let base: URL;
    try {
      base = new URL(process.env.INTELLIGENCE_URL ?? 'http://127.0.0.1:3100');
    } catch {
      throw new FundingEngineError('FUNDING_ENGINE_NOT_LOCAL');
    }
    if (base.protocol !== 'http:' || !loopback.has(base.hostname) || base.username || base.password) {
      throw new FundingEngineError('FUNDING_ENGINE_NOT_LOCAL');
    }
    const timeout = AbortSignal.timeout(timeoutMs);
    const body = JSON.stringify(value);
    return new Promise((resolve, reject) => {
      // Node HTTP keeps the configured deadline while waiting for the first response headers.
      const call = request(new URL(path, base), {
        method: 'POST', agent: false, signal: AbortSignal.any([parent, timeout]),
        headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
      }, (response) => {
        const status = response.statusCode;
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxResponseBytes) {
            reject(new FundingEngineError('FUNDING_ENGINE_RESPONSE_TOO_LARGE'));
            response.destroy();
          } else {
            chunks.push(chunk);
          }
        });
        response.on('error', () => reject(transportError()));
        response.on('end', () => {
          let payload: unknown;
          try {
            payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          } catch {
            return reject(new FundingEngineError('FUNDING_ENGINE_INVALID_RESPONSE'));
          }
          if (status === 200) return resolve(payload);
          if (status === 429) return reject(new FundingEngineError('FUNDING_ENGINE_BUSY', true));
          if (status === 404 && (payload as { error?: string } | null)?.error === 'FUNDING_RUN_NOT_FOUND') {
            return reject(new FundingEngineError('FUNDING_ENGINE_RUN_EXPIRED', true));
          }
          reject(new FundingEngineError('FUNDING_ENGINE_REQUEST_FAILED'));
        });
      });
      const transportError = () => new FundingEngineError(parent.aborted ? 'FUNDING_RUN_INTERRUPTED' :
        timeout.aborted ? 'FUNDING_ENGINE_TIMEOUT' : 'FUNDING_ENGINE_UNAVAILABLE');
      call.on('error', () => reject(transportError()));
      call.end(body);
    });
  }
}
