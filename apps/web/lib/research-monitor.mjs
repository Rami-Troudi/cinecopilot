export const SOURCE_LIMIT = 12;
export const MONITOR_STORAGE_KEY = "agora:source-monitor:v1";
export const scheduleMinutes = [0, 15, 60, 1440];
const historyLimit = 12;
const documentLimit = 12;
const trackingParameter = /^(utm_.+|fbclid|gclid|msclkid)$/i;

export function addSource(sources, raw, label = "") {
  if (sources.length >= SOURCE_LIMIT) {
    throw new Error(`You can follow up to ${SOURCE_LIMIT} sources.`);
  }
  let url;
  try {
    url = new globalThis.URL(raw.trim());
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !url.hostname.includes(".")
    )
      throw new Error();
  } catch {
    throw new Error("Use a public HTTP(S) URL.");
  }
  url.hostname = url.hostname.replace(/\.$/, "");
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (trackingParameter.test(key)) url.searchParams.delete(key);
  }
  if (url.href.length > 2048) throw new Error("The URL is too long.");
  if (sources.some((source) => source.url === url.href)) {
    throw new Error("This source is already followed.");
  }
  return [
    {
      url: url.href,
      label: label.trim().slice(0, 100),
      documents: [],
      runs: [],
    },
    ...sources,
  ];
}

export function recordRun(source, response, completedAt, trigger) {
  const previous = new Map(source.documents.map((page) => [page.url, page]));
  const pages = [...response.pages].sort((left, right) =>
    left.url < right.url ? -1 : left.url > right.url ? 1 : 0,
  );
  const warnings = response.warnings
    .slice(0, 4)
    .map((warning) => warning.slice(0, 300));
  const changes = [];
  if (previous.size) {
    for (const { url, checksum, title } of pages) {
      const old = previous.get(url);
      if (!old) changes.push({ kind: "added", url, title, checksum });
      else if (old.checksum !== checksum) {
        changes.push({
          kind: "modified",
          url,
          title,
          checksum,
          previousChecksum: old.checksum,
        });
      }
    }
  }
  let status = "unchanged";
  if (!pages.length) status = "failed";
  else if (warnings.length) status = "partial";
  else if (changes.length) status = "changed";
  else if (!previous.size) status = "baseline";

  const observed = new Set(pages.map(({ url }) => url));
  const documents = [
    ...pages.map((page) => ({ ...page, excerpt: page.excerpt.slice(0, 700) })),
    ...source.documents.filter(({ url }) => !observed.has(url)),
  ].slice(0, documentLimit);
  const run = {
    status,
    trigger,
    completedAt,
    count: pages.length,
    warnings:
      !pages.length && !warnings.length
        ? ["No public document available."]
        : warnings,
    changes,
    unread: changes.length > 0,
  };
  return {
    ...source,
    documents,
    runs: [run, ...source.runs].slice(0, historyLimit),
  };
}

export function dueSources(sources, minutes, now) {
  if (!minutes) return [];
  return sources.filter((source) => {
    const latest = source.runs[0]?.completedAt;
    return !latest || now - Date.parse(latest) >= minutes * 60_000;
  });
}
