import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { IntelligenceError } from '../common/errors.mjs';

const tracking = /^(utm_.+|fbclid|gclid|msclkid)$/i;
const reservedHost = /(?:^|\.)(?:localhost|local|internal|invalid|test|example|onion|home\.arpa|example\.(?:com|net|org))$/i;
const globalIPv6 = ipaddr.parse('2000::');

function blocked() {
  return new IntelligenceError('URL_BLOCKED', 'URL or network address is outside the public source policy.', 422);
}

function publicAddress(address) {
  if (!isIP(address)) return false;
  const ip = ipaddr.parse(address);
  if (ip.range() !== 'unicast') return false;
  if (ip.kind() === 'ipv4') {
    // Le bloc d’attribution des protocoles contient des adresses à usage spécial.
    const [a, b, c] = ip.octets;
    return !(a === 192 && b === 0 && c === 0);
  }
  return ip.match(globalIPv6, 3);
}

export function canonicalUrl(raw, base) {
  if (typeof raw !== 'string' || raw.length > 2048) throw blocked();
  let url;
  try {
    url = new URL(raw, base);
  } catch {
    throw blocked();
  }
  const hostname = url.hostname.replace(/\.$/, '');
  const address = hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      url.port || reservedHost.test(hostname) ||
      (isIP(address) ? !publicAddress(address) : !hostname.includes('.'))) {
    throw blocked();
  }
  url.hostname = hostname;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (tracking.test(key)) url.searchParams.delete(key);
  }
  if (url.href.length > 2048) throw blocked();
  return url;
}

export async function resolvePublic(url, signal, resolve = lookup) {
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  const family = isIP(hostname);
  if (family) {
    if (!publicAddress(hostname)) throw blocked();
    return { address: hostname, family };
  }
  signal.throwIfAborted();
  let abort;
  const cancelled = new Promise((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    const records = await Promise.race([resolve(hostname, { all: true }), cancelled]);
    if (!records.length || records.some(({ address }) => !publicAddress(address))) throw blocked();
    return records.find(({ family }) => family === 4) ?? records[0];
  } finally {
    signal.removeEventListener('abort', abort);
  }
}
