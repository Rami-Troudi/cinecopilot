import { parentPort, workerData } from 'node:worker_threads';
import { getDocumentProxy } from 'unpdf';

const MAX_PAGES = 24;
const MAX_TEXT = 180_000;

async function parse() {
  const pdf = await getDocumentProxy(workerData.body, {
    isEvalSupported: false,
    useWorkerFetch: false,
    disableFontFace: true,
    stopAtErrors: true,
    verbosity: 0,
  });
  try {
    let total = 0;
    let truncated = pdf.numPages > MAX_PAGES;
    const sections = [];
    const pagesWithoutText = [];
    for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number++) {
      const page = await pdf.getPage(number);
      try {
        const { items } = await page.getTextContent();
        const text = items.map((item) => item.str ?? '').join(' ').replace(/\s+/gu, ' ').trim();
        if (!text) pagesWithoutText.push(number);
        const remaining = MAX_TEXT - total;
        if (text.length > remaining) truncated = true;
        if (text && remaining > 0) {
          sections.push({ text: text.slice(0, remaining), page: number, section: null });
          total += Math.min(text.length, remaining);
        }
        if (total >= MAX_TEXT && number < pdf.numPages) {
          truncated = true;
          break;
        }
      } finally {
        page.cleanup();
      }
    }
    const metadata = await pdf.getMetadata().catch(() => null);
    const title = typeof metadata?.info?.Title === 'string' ? metadata.info.Title.slice(0, 250) : null;
    return { title, sections, totalPages: pdf.numPages, pagesWithoutText, truncated: truncated || pagesWithoutText.length > 0 };
  } finally {
    await pdf.destroy?.();
  }
}

parentPort.postMessage(await parse().catch(() => null));
