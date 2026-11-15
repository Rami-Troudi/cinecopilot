import { collectPublicPages, SourceInputError } from "./public-sources.mjs";
import { canonicalUrl } from "./url-policy.mjs";
import { createCollector } from "./web-collector.mjs";

export function createSourceMonitor(options = {}) {
  const collectFresh = createCollector({
    ...options,
    timeoutMs: 12_000,
    cacheTtlMs: 0,
  });

  return async function collectMonitoredSource(
    input,
    { collect = collectFresh, signal } = {},
  ) {
    let source;
    try {
      source = canonicalUrl(input);
    } catch {
      throw new SourceInputError("Utilisez une URL HTTP(S) publique.");
    }
    const accepts = (url) => url.origin === source.origin;
    return collectPublicPages(source.href, {
      signal,
      async collect(url, allowed, operation) {
        const document = await collect(
          url,
          (candidate) => allowed(candidate) && accepts(candidate),
          operation,
        );
        const links = document.links.filter((link) => {
          try {
            return accepts(canonicalUrl(link.url, document.finalUrl));
          } catch {
            return false;
          }
        });
        return { ...document, links };
      },
    });
  };
}

export const collectMonitoredSource = createSourceMonitor();
