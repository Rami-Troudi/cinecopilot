import { config } from '../config/env.mjs';
import { IntelligenceError } from '../common/errors.mjs';

function isPrivateHost(host) {
  if (host === 'localhost' || host === '[::1]') return true;
  if (/^\[(fc|fd)[a-f\d]{2}:/i.test(host)) return true;
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(host)) return false;
  const [first, second] = host.split('.').map(Number);
  return first === 127 || first === 10 || (first === 192 && second === 168) ||
    (first === 172 && second >= 16 && second <= 31);
}

function unavailable(message = 'Ollama is unavailable.') {
  return new IntelligenceError('MODEL_UNAVAILABLE', message, 503);
}

function timedOut() {
  return new IntelligenceError('MODEL_TIMEOUT', 'The Ollama request exceeded its timeout.', 504);
}

export function createOllamaClient({
  baseUrl = config.ollamaUrl,
  model = config.ollamaModel,
  fetchImpl = fetch,
} = {}) {
  function endpoint(path) {
    let url;
    try {
      url = new URL(baseUrl);
    } catch {
      throw unavailable('OLLAMA_URL is invalid.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || !isPrivateHost(url.hostname) ||
        url.username || url.password) {
      throw unavailable('OLLAMA_URL must use loopback or a private IP address.');
    }
    if (!model.trim() || /(?:^|[:-])cloud(?:$|[/:_-])/i.test(model)) {
      throw unavailable('OLLAMA_MODEL must refer to a local model.');
    }
    return new URL(path, url);
  }

  async function request(path, payload, timeoutMs, parentSignal) {
    const url = endpoint(path);
    const deadline = AbortSignal.timeout(timeoutMs);
    const signal = parentSignal ? AbortSignal.any([deadline, parentSignal]) : deadline;
    try {
      return await fetchImpl(url, {
        redirect: 'error',
        signal,
        ...(payload && {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...payload, model, stream: false }),
        }),
      });
    } catch {
      if (parentSignal?.aborted) throw new IntelligenceError('ANALYSIS_TIMEOUT', 'Funding analysis was cancelled or timed out.', 504);
      if (deadline.aborted) throw timedOut();
      throw unavailable();
    }
  }

  async function generate(path, payload, timeoutMs, readContent, signal) {
    const response = await request(path, payload, timeoutMs, signal);
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 404) throw unavailable('The Ollama model is not installed.');
      if (response.status === 401 || response.status === 403) throw unavailable('Ollama denied access.');
      throw new IntelligenceError('MODEL_REQUEST_FAILED', 'Ollama returned HTTP ' + response.status + '.', 502);
    }
    let body;
    try {
      body = await response.json();
    } catch (error) {
      if (signal?.aborted) throw new IntelligenceError('ANALYSIS_TIMEOUT', 'Funding analysis was cancelled or timed out.', 504);
      if (error.name === 'AbortError' || error.name === 'TimeoutError') throw timedOut();
      if (error.name !== 'SyntaxError') throw unavailable('Could not read the Ollama response.');
    }
    const content = readContent(body);
    if (body?.done !== true || body.done_reason === 'length' ||
        typeof content !== 'string' || !content.trim()) {
      throw new IntelligenceError('MODEL_RESPONSE_INVALID', 'Ollama returned an invalid or incomplete response.', 502);
    }
    return content;
  }

  return {
    model,
    generate(prompt) {
      return generate('/api/generate', { prompt }, 30_000, (body) => body?.response);
    },
    chatStructured(messages, format, { signal } = {}) {
      return generate('/api/chat', {
        messages,
        format,
        think: false,
        options: { temperature: 0, num_ctx: config.fundingOllamaContextTokens, num_predict: 4_096 },
      }, config.fundingOllamaTimeoutMs, (body) => body?.message?.content, signal);
    },
    async health() {
      let response;
      try {
        response = await request('/api/tags', null, 1_800);
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          return { reachable: false, status: response.status, modelInstalled: null };
        }
        const { models } = await response.json();
        if (!Array.isArray(models)) throw new Error('Invalid model list');
        const tag = model.slice(model.lastIndexOf('/') + 1).includes(':') ? model : model + ':latest';
        return {
          reachable: true,
          status: response.status,
          modelInstalled: models.some((entry) => [entry?.name, entry?.model].includes(tag)),
        };
      } catch (error) {
        return {
          reachable: response?.ok ?? false,
          status: response?.status,
          modelInstalled: null,
          error: error instanceof IntelligenceError ? error.message : 'Could not read the Ollama model list.',
        };
      }
    },
  };
}

export const ollamaClient = createOllamaClient();
