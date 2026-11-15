// Adapted from DME_AI's Website Collector for audiovisual source review.
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";

const maxBytes = 768_000;
const maxPages = 3;
const agent = "AgoraSourceCollector";
const blocked = new BlockList();
for (const [addr, bits] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
])
  blocked.addSubnet(addr, bits, "ipv4");
for (const [addr, bits] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
]) {
  blocked.addSubnet(addr, bits, "ipv6");
}

export class SourceInputError extends Error {}

function publicAddress(address) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  return (
    family === 6 &&
    /^[23][a-f\d]{3}:/i.test(address) &&
    !blocked.check(address, "ipv6")
  );
}

function sourceUrl(raw, expectedHost) {
  let url;
  try {
    if (typeof raw !== "string" || raw.length > 2048) throw new Error();
    url = new URL(raw);
  } catch {
    throw new SourceInputError("URL HTTP(S) invalide.");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.port
  ) {
    throw new SourceInputError(
      "Utilisez une URL HTTP(S) publique sans identifiants ni port personnalisé.",
    );
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(hostname) && !publicAddress(hostname))
    throw new SourceInputError("Utilisez une adresse publique.");
  if (
    !isIP(hostname) &&
    (!hostname.includes(".") ||
      /\.(local|localhost|internal|home\.arpa)\.?$/i.test(hostname))
  ) {
    throw new SourceInputError("Utilisez une adresse publique.");
  }
  if (expectedHost && url.hostname !== expectedHost)
    throw new SourceInputError(
      "La collecte reste sur le domaine de la source.",
    );
  url.hash = "";
  return url;
}

async function requestPage(url, signal) {
  signal.throwIfAborted();
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  const records = await lookup(hostname, { all: true });
  if (
    !records.length ||
    records.some(({ address }) => !publicAddress(address))
  ) {
    throw new SourceInputError(
      "La source ne correspond pas à une adresse publique.",
    );
  }
  const target = records.find(({ family }) => family === 4) ?? records[0];
  signal.throwIfAborted();
  const request = url.protocol === "https:" ? https.request : http.request;

  return new Promise((resolve, reject) => {
    const outgoing = request(
      url,
      {
        // Pin the connection to the validated address while retaining the original TLS hostname.
        agent: false,
        family: target.family,
        lookup: (_host, options, done) => {
          if (options.all) done(null, [target]);
          else done(null, target.address, target.family);
        },
        signal,
        headers: {
          "user-agent": agent + "/1.0",
          accept: "text/html, text/plain;q=0.9",
          "accept-encoding": "identity",
        },
      },
      async (incoming) => {
        const status = incoming.statusCode ?? 0;
        const type = String(incoming.headers["content-type"] ?? "");
        const meta = {
          url: url.href,
          status,
          type,
          location: incoming.headers.location,
        };
        if (status !== 200) {
          incoming.destroy();
          resolve({ ...meta, body: "" });
          return;
        }
        try {
          if (!/^text\/(?:html|plain)(?:;|$)/i.test(type))
            throw new Error("Format de document non pris en charge.");
          if (Number(incoming.headers["content-length"]) > maxBytes)
            throw new Error("La page dépasse la taille autorisée.");
          if (
            incoming.headers["content-encoding"] &&
            incoming.headers["content-encoding"] !== "identity"
          ) {
            throw new Error(
              "Le serveur a retourné un format de compression non pris en charge.",
            );
          }
          let count = 0;
          const chunks = [];
          for await (const data of incoming) {
            count += data.length;
            if (count > maxBytes)
              throw new Error("La page dépasse la taille autorisée.");
            chunks.push(data);
          }
          const bytes = Buffer.concat(chunks);
          const charset =
            type.match(/charset\s*=\s*["']?([-\w]+)/i)?.[1] ?? "utf-8";
          let decoder;
          try {
            decoder = new TextDecoder(charset);
          } catch {
            decoder = new TextDecoder();
          }
          resolve({ ...meta, body: decoder.decode(bytes) });
        } catch (error) {
          incoming.destroy();
          reject(error);
        }
      },
    );
    outgoing.once("error", reject);
    outgoing.end();
  });
}

async function fetchPublicPage(start, signal, allow = () => true) {
  let current = start;
  for (let hop = 0; hop < 4; hop++) {
    if (!allow(current)) throw new Error("Page ignorée selon robots.txt.");
    const response = await requestPage(current, signal);
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    if (!response.location) break;
    const next = sourceUrl(
      new URL(response.location, current).href,
      start.hostname,
    );
    if (current.protocol === "https:" && next.protocol !== "https:") break;
    current = next;
  }
  throw new Error("Redirection de la source indisponible.");
}

function decodeEntities(value) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return value.replace(
    /&(#x?[0-9a-f]+|amp|lt|gt|quot|apos|nbsp);/gi,
    (match, entity) => {
      if (entity[0] !== "#") return named[entity.toLowerCase()] ?? match;
      const hex = entity[1]?.toLowerCase() === "x";
      const number = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      return number >= 32 &&
        number <= 0x10ffff &&
        !(number >= 0xd800 && number <= 0xdfff)
        ? String.fromCodePoint(number)
        : " ";
    },
  );
}
function plainText(value) {
  return decodeEntities(value.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}
function contentFrom(page) {
  if (page.type.startsWith("text/plain")) {
    return {
      title: new URL(page.url).hostname,
      content: page.body.replace(/\s+/g, " ").trim(),
      links: [],
    };
  }
  const html = page.body
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|svg|nav|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      " ",
    );
  const main =
    html.match(/<(main|article)\b[^>]*>([\s\S]*?)<\/\1\s*>/i)?.[2] ??
    html.replace(/<head\b[^>]*>[\s\S]*?<\/head\s*>/gi, " ");
  const title =
    plainText(html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1] ?? "") ||
    new URL(page.url).hostname;
  const links = [];
  for (const match of main.matchAll(
    /<a\b[^>]*\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a\s*>/gi,
  )) {
    const href = decodeEntities(match[1] ?? match[2] ?? match[3]);
    if (
      /r[èe]glement|eligibil|éligibil|guideline|conditions|registration|submission|candidature|appel[- ]à[- ]projets/i.test(
        href + " " + plainText(match[4]),
      )
    )
      links.push(href);
    if (links.length >= 12) break;
  }
  return { title, content: plainText(main), links };
}

function pathMatches(path, pattern) {
  const anchored = pattern.endsWith("$");
  const [first, ...parts] = (anchored ? pattern.slice(0, -1) : pattern).split(
    "*",
  );
  if (!path.startsWith(first)) return false;
  if (!parts.length) return !anchored || path === first;
  let offset = first.length;
  for (const part of parts.slice(0, anchored ? -1 : undefined)) {
    const match = path.indexOf(part, offset);
    if (match < 0) return false;
    offset = match + part.length;
  }
  return (
    !anchored ||
    (path.endsWith(parts.at(-1)) && path.length - parts.at(-1).length >= offset)
  );
}
function robotsAllows(robots, path) {
  const rules = [];
  let agents = [];
  let foundRule = false;
  for (const line of robots.split(/\r?\n/)) {
    const match = line.replace(/#.*/, "").match(/^\s*([^:]+):\s*(.*?)\s*$/);
    if (!match) continue;
    const [, rawKey, value] = match;
    const key = rawKey.trim().toLowerCase();
    if (key === "user-agent") {
      if (foundRule) agents = [];
      agents.push(value.toLowerCase());
      foundRule = false;
    } else if (key === "allow" || key === "disallow") {
      foundRule = true;
      if (value) rules.push({ agents, value, allow: key === "allow" });
    }
  }
  const specific = rules.filter((entry) =>
    entry.agents.includes(agent.toLowerCase()),
  );
  const candidates = specific.length
    ? specific
    : rules.filter((entry) => entry.agents.includes("*"));
  const match = candidates
    .filter((entry) => pathMatches(path, entry.value))
    .sort(
      (a, b) =>
        b.value.length - a.value.length || Number(b.allow) - Number(a.allow),
    )[0];
  return match?.allow ?? true;
}

export async function collectPublicPages(
  input,
  { fetchPage = fetchPublicPage } = {},
) {
  const source = sourceUrl(input);
  const signal = AbortSignal.timeout(14_000);
  const pages = [];
  const warnings = [];
  let robots;
  try {
    robots = await fetchPage(new URL("/robots.txt", source), signal);
    if (![200, 404, 410].includes(robots.status)) throw new Error();
  } catch (error) {
    if (error instanceof SourceInputError) throw error;
    return {
      pages,
      warnings: [
        "Impossible de vérifier les règles de collecte du site (robots.txt).",
      ],
    };
  }
  const allowed = (url) =>
    robotsAllows(
      robots.status === 200 ? robots.body : "",
      url.pathname + url.search,
    );
  const queue = [source];
  const seen = new Set([source.href]);
  for (let index = 0; index < queue.length && index < maxPages; index++) {
    const url = queue[index];
    if (!allowed(url)) {
      warnings.push("Page ignorée selon robots.txt : " + url.pathname);
      continue;
    }
    try {
      const page = await fetchPage(url, signal, allowed);
      if (page.status !== 200) throw new Error("HTTP " + page.status);
      const destination = sourceUrl(page.url, source.hostname);
      if (!allowed(destination)) {
        warnings.push(
          "Page redirigée ignorée selon robots.txt : " + destination.pathname,
        );
        continue;
      }
      const record = contentFrom(page);
      if (!record.content) throw new Error("Aucun texte lisible.");
      if (!pages.some((item) => item.url === destination.href)) {
        pages.push({
          url: destination.href,
          title: record.title.slice(0, 160),
          excerpt: record.content.slice(0, 4000),
          retrievedAt: new Date().toISOString(),
          checksum: createHash("sha256").update(record.content).digest("hex"),
        });
      }
      for (const href of record.links) {
        try {
          const next = sourceUrl(
            new URL(href, destination).href,
            source.hostname,
          );
          if (!seen.has(next.href) && queue.length < 12) {
            seen.add(next.href);
            queue.push(next);
          }
        } catch {
          /* Links outside the selected public source are ignored. */
        }
      }
    } catch (error) {
      warnings.push(
        url.pathname +
          " · " +
          (error instanceof Error ? error.message : "Collecte indisponible."),
      );
    }
  }
  return { pages, warnings };
}
