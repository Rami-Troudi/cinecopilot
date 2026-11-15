import http from 'node:http';
import https from 'node:https';
import { IntelligenceError } from '../common/errors.mjs';
import { config } from '../config/env.mjs';
import { canonicalUrl, resolvePublic } from './url-policy.mjs';

export const robotName = 'CineCopilot';
const redirects = new Set([301, 302, 303, 307, 308]);

function sourceTooLarge() {
  return new IntelligenceError('SOURCE_TOO_LARGE', 'Public document exceeds its byte limit.', 422);
}

export function requestPinned(url, address, signal, maxBytes) {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).get(url, {
      agent: false,
      signal,
      headers: {
        'user-agent': robotName + '/0.1',
        'accept-encoding': 'identity',
        accept: 'text/html, application/pdf, text/plain;q=0.8',
      },
      lookup: (_hostname, options, cb) => {
        if (options.all) cb(null, [address]);
        else cb(null, address.address, address.family);
      },
    }, (response) => {
      const { statusCode: status, headers } = response;
      response.on('error', reject);
      if (status !== 200) {
        resolve({ status, headers, body: Buffer.alloc(0) });
        response.destroy();
        return;
      }
      if (Number(headers['content-length']) > maxBytes) {
        reject(sourceTooLarge());
        response.destroy();
        return;
      }
      if (headers['content-encoding'] && headers['content-encoding'] !== 'identity') {
        reject(new IntelligenceError('SOURCE_UNREADABLE', 'Unexpected response encoding.', 422));
        response.destroy();
        return;
      }
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          reject(sourceTooLarge());
          response.destroy();
        } else {
          chunks.push(chunk);
        }
      });
      response.once('end', () => resolve({ status, headers, body: Buffer.concat(chunks, size) }));
    });
    request.on('error', reject);
  });
}

export function createPublicHttp({ resolve, request = requestPinned, maxRedirects = config.fundingMaxRedirects } = {}) {
  return async function publicGet(raw, { maxBytes, signal, authorize }) {
    const visited = new Set();
    let url = canonicalUrl(raw);
    try {
      for (let hop = 0; hop <= maxRedirects; hop++) {
        signal.throwIfAborted();
        if (visited.has(url.href)) break;
        visited.add(url.href);
        await authorize(url);
        const address = await resolvePublic(url, signal, resolve);
        const response = await request(url, address, signal, maxBytes);
        if (!redirects.has(response.status)) return { ...response, finalUrl: url.href };
        const redirected = canonicalUrl(response.headers.location, url);
        if (url.protocol === 'https:' && redirected.protocol === 'http:') {
          throw new IntelligenceError('URL_BLOCKED', 'HTTPS redirects cannot downgrade to HTTP.', 422);
        }
        url = redirected;
      }
      throw new IntelligenceError('SOURCE_REDIRECT_LIMIT', 'Public source redirect limit exceeded.', 422);
    } catch (error) {
      if (error instanceof IntelligenceError) throw error;
      throw new IntelligenceError(
        signal.aborted ? 'SOURCE_TIMEOUT' : 'SOURCE_UNAVAILABLE',
        signal.aborted ? 'Public source request timed out.' : 'Public source network request failed.',
        502,
      );
    }
  };
}
