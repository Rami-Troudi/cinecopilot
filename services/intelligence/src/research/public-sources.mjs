import { IntelligenceError } from "../common/errors.mjs";
import { canonicalUrl } from "./url-policy.mjs";
import { createCollector } from "./web-collector.mjs";
import { searx } from "./searxng.mjs";

const collectDocument = createCollector({ timeoutMs: 12_000 });
const relevantLink =
  /r[èe]glement|eligibil|éligibil|guideline|conditions|registration|submission|candidature|appel[- ]à[- ]projets/i;
const topics = new Map([
  ["funding", "film funding call for projects rules appel à projets règlement"],
  ["festivals", "film festival call for entries rules appel à films règlement"],
]);

export class SourceInputError extends Error {}

function publicUrl(raw, base) {
  try {
    return canonicalUrl(raw, base);
  } catch {
    throw new SourceInputError("Use a public HTTP(S) URL.");
  }
}

export async function collectPublicPages(
  input,
  { collect = collectDocument, signal } = {},
) {
  const source = publicUrl(input);
  const scope = (url) => url.hostname === source.hostname;
  const budget = AbortSignal.timeout(18_000);
  const operation = signal ? AbortSignal.any([signal, budget]) : budget;
  const pages = [];
  const warnings = [];
  const seen = new Set([source.href]);
  const queue = [source];
  for (
    let index = 0;
    index < queue.length && index < 3 && !operation.aborted;
    index++
  ) {
    const url = queue[index];
    try {
      const document = await collect(url.href, scope, operation);
      const destination = publicUrl(document.finalUrl);
      if (!scope(destination)) continue;
      if (!pages.some((page) => page.url === destination.href)) {
        pages.push({
          url: destination.href,
          title: (document.title || destination.hostname).slice(0, 160),
          excerpt: document.sections
            .map(({ text }) => text)
            .join("\n\n")
            .slice(0, 4000),
          retrievedAt: document.retrievedAt,
          checksum: document.sha256,
        });
      }
      for (const link of document.links) {
        if (!relevantLink.test(link.url + " " + link.label)) continue;
        try {
          const next = publicUrl(link.url, destination);
          if (scope(next) && !seen.has(next.href) && queue.length < 8) {
            seen.add(next.href);
            queue.push(next);
          }
        } catch (error) {
          if (!(error instanceof SourceInputError)) throw error;
        }
      }
    } catch (error) {
      if (
        error instanceof IntelligenceError &&
        error.code === "URL_BLOCKED" &&
        index === 0
      ) {
        throw new SourceInputError(
          "The source must stay on a public domain.",
        );
      }
      const cause =
        error instanceof IntelligenceError
          ? error.message
          : "The public document is not available.";
      warnings.push(url.pathname + " · " + cause);
    }
  }
  if (budget.aborted) warnings.push("The time limit for collection was reached.");
  return { pages, warnings };
}

export async function discoverPublicSources(
  kind,
  raw,
  { search = searx, signal } = {},
) {
  const topic = topics.get(kind);
  const terms = typeof raw === "string" ? raw.trim() : "";
  if (!topic || terms.length < 3 || terms.length > 240) {
    throw new SourceInputError(
      "Enter 3 to 240 characters of public search words.",
    );
  }
  const hits = await search(topic + " " + terms, signal);
  const results = new Map();
  for (const hit of hits) {
    try {
      const url = publicUrl(hit.url);
      if (!results.has(url.href))
        results.set(url.href, {
          url: url.href,
          title: hit.title || url.hostname,
          excerpt: hit.content,
        });
    } catch (error) {
      if (!(error instanceof SourceInputError)) throw error;
    }
  }
  return { results: [...results.values()] };
}
