import { loadBuffer } from 'cheerio';
import { Worker } from 'node:worker_threads';
import { IntelligenceError } from '../common/errors.mjs';

const headings = 'h1,h2,h3,h4,h5,h6';
const blocks = 'p,div,section,article,li,tr,td,th,dt,dd,br,' + headings;
export const normalizeText = (text) => text.replace(/\s+/gu, ' ').trim();

function unreadable() {
  return new IntelligenceError('SOURCE_UNREADABLE', 'The public document has no usable text or cannot be parsed.', 422);
}

function readHtml(body, mediaType, charset) {
  const $ = loadBuffer(body, { encoding: { transportLayerEncodingLabel: charset } });
  const title = normalizeText($('title').first().text() || $('h1').first().text()).slice(0, 250);
  const language = $('html').attr('lang')?.trim().slice(0, 24) || null;
  const links = $('a[href]').slice(0, 1500).map((_, el) => ({
    url: $(el).attr('href'),
    label: normalizeText($(el).text()).slice(0, 200),
  })).get();

  $('script,style,template,noscript,svg,iframe,nav,footer,aside,form,[hidden],[aria-hidden="true"]').remove();
  const root = $('main,[role="main"]').first();
  const container = root.length ? root : $('body').first();
  const sections = [];
  let section = null;
  let fragments = [];

  function flush() {
    const text = normalizeText(fragments.join(''));
    if (text) sections.push({ text, page: null, section });
    fragments = [];
  }

  function visit(node) {
    if (node.type === 'text') {
      fragments.push(node.data);
      return;
    }
    if (node.type !== 'tag') return;
    if (/^h[1-6]$/.test(node.name)) {
      flush();
      section = normalizeText($(node).text()).slice(0, 200) || null;
    }
    const block = $(node).is(blocks);
    if (block) fragments.push(' ');
    for (const child of node.children ?? []) visit(child);
    if (block) fragments.push(' ');
  }
  for (const node of container.contents()) visit(node);
  flush();
  if (!sections.length) throw unreadable();
  return { title: title || null, language, links, sections, contentType: mediaType };
}

function readPdf(body, timeoutMs, signal) {
  if (signal?.aborted) return Promise.reject(unreadable());
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pdf-worker.mjs', import.meta.url), {
      workerData: { body },
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16 },
    });
    const timer = setTimeout(stop, timeoutMs);
    signal?.addEventListener('abort', stop, { once: true });
    function cleanup() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
    function stop() {
      cleanup();
      reject(unreadable());
      void worker.terminate();
    }
    worker.once('message', (result) => {
      cleanup();
      if (!result?.sections?.some(({ text }) => text)) reject(unreadable());
      else resolve({ ...result, language: null, links: [], contentType: 'application/pdf' });
      void worker.terminate();
    });
    worker.once('error', () => {
      cleanup();
      reject(unreadable());
    });
    worker.once('exit', () => {
      cleanup();
      reject(unreadable());
    });
  });
}

export async function parseDocument(body, contentType, timeoutMs = 8_000, signal) {
  const mediaType = contentType?.split(';')[0].trim().toLowerCase();
  const pdfHeader = body.subarray(0, 1024).includes('%PDF-');
  if (pdfHeader && ['application/pdf', 'application/octet-stream', undefined].includes(mediaType)) {
    return readPdf(body, timeoutMs, signal);
  }
  if (['text/html', 'application/xhtml+xml'].includes(mediaType)) {
    try {
      const charset = contentType.match(/;\s*charset=["']?([^;"'\s]+)/i)?.[1];
      return readHtml(body, mediaType, charset);
    } catch {
      throw unreadable();
    }
  }
  throw unreadable();
}
