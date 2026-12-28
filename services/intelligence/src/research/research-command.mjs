import { createCollector } from "./web-collector.mjs";
import { canonicalUrl } from "./url-policy.mjs";
import { fundingSources } from "../config/funding-sources.mjs";
import { searx } from "./searxng.mjs";
import { SourceInputError } from "./public-sources.mjs";

const collectSource = createCollector({ timeoutMs: 8500 });
const profiles = {
  locations: { scope: "filming locations lieux de tournage", label: "location" },
  funding: {
    scope: "film funding call for projects rules aide financement règlement",
    label: "funding",
  },
  festivals: {
    scope: "film festival market distribution call for entries marché diffuseur",
    label: "festival, market or distribution",
  },
};
const funding = [
  ["afac", "arab tunisia maghreb africa documentary arabe tunisie afrique documentaire production"],
  [
    "cnc",
    "france tunisia co-production tunisie coproduction production international fiction documentary documentaire",
  ],
  [
    "idfa",
    "documentary tunisia africa development post-production documentaire tunisie afrique développement production postproduction",
  ],
  ["eacea", "europe media distribution television documentary média diffusion télévision documentaire"],
  [
    "berlinale",
    "fiction international production africa germany development afrique allemagne développement",
  ],
  ["iffr", "fiction international development co-production développement production coproduction"],
  [
    "sundance",
    "documentary international united-states development documentaire états-unis production développement",
  ],
  ["oif", "francophonie tunisia africa documentary call tunisie afrique documentaire fiction appel"],
].map(([id, tags]) => {
  const source = fundingSources.find((entry) => entry.id === id);
  return { url: source.entries[0], source: source.organization, tags };
});
const festivals = [
  {
    source: "Visions du Réel",
    tags: "documentary short feature switzerland submission premiere documentaire court long suisse festival soumission première",
    url: "https://www.visionsdureel.ch/en/call-for-entries/",
  },
  {
    source: "Marché du Film · Cannes Docs",
    tags: "documentary market producer editing post-production documentaire marché producteur distribution montage postproduction france",
    url: "https://www.marchedufilm.com/fr/programs/cannes-docs/docs-in-progress/",
  },
  {
    source: "IDFA",
    tags: "documentary netherlands documentaire amsterdam pays-bas festival soumis festival",
    url: "https://professionals.idfa.nl/program/festival-entries/",
  },
  {
    source: "ARTE France",
    tags: "documentary television broadcaster channel france documentaire télévision diffuseur diffusion chaîne proposer",
    url: "https://projets.arte.tv/fr?lang=fr",
  },
  {
    source: "Festival de Cannes",
    tags: "short feature entry selection court long fiction cinéma france festival inscription sélection",
    url: "https://www.festival-cannes.com/participer/inscrire-un-film/",
  },
];
const tourism = [
  {
    source: "UNESCO · Heritage",
    tags: "desert south southern tunisian village mountain cave dwellings désert sud tunisien village villages ksour troglodytes chenini douiret matmata gabès tataouine",
    url: "https://whc.unesco.org/fr/listesindicatives/6444",
  },
  {
    source: "UNESCO · Médina de Tunis",
    tags: "medina medinas town heritage urban médina médinas tunis ville architecture patrimoine urbain",
    url: "https://whc.unesco.org/fr/list/36/",
  },
  {
    source: "Discover Tunisia · Tataouine",
    tags: "desert south southern tunisian village mountain cave dwellings désert sud tunisien village villages ksour troglodytes chenini douiret montagne",
    url: "https://discovertunisia.com/decouvrir/autour-de-tataouine",
  },
  {
    source: "Discover Tunisia · Matmata",
    tags: "desert south southern tunisian mountain cave dwellings désert sud tunisien gabès village villages matmata montagne grotte troglodyte troglodytes",
    url: "https://www.discovertunisia.com/decouvrir/de-gabes-matmata",
  },
];

function fold(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
const stop = new Set(
  "les des une dans pour mon mes notre film films cherche chercher recherche rechercher trouve trouver donne quels quelles quels avec sur how find show look want need search the for and with from that which what where some any places locations filming funding festivals shoot".split(
    " ",
  ),
);
function termsFor(command, mode) {
  const words = command.match(/[\p{L}\p{N}-]+/gu) ?? [];
  const meaningful = words.filter(
    (part) => part.length > 2 && !stop.has(fold(part)),
  );
  if (mode === "locations") {
    const placeTerms = meaningful.filter(
      (part) => !/^(lieux?|tournages?|reperages?|scouting|locations?|places?)$/.test(fold(part)),
    );
    return placeTerms.join(" ") || meaningful.join(" ") || command;
  }
  return meaningful.join(" ") || command;
}
function infer(command) {
  const value = fold(command);
  if (/\b(lieux?|locations?|places?|reperages?|tournage|shoot|scout(?:ing)?)\b/.test(value))
    return "locations";
  if (/\b(financements?|funding|funds?|financing|bourses?|fonds|grants?|financer)\b/.test(value))
    return "funding";
  if (
    /\b(festivals?|diffusion|distribution|marches?|markets?|broadcast(?:ers?)?|distributeur|diffuseur)\b/.test(
      value,
    )
  )
    return "festivals";
}
function safeUrl(raw) {
  try {
    return canonicalUrl(raw);
  } catch {
    return null;
  }
}
function clip(value) {
  const text =
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
  return text.length > 480
    ? text.slice(0, 470).replace(/\s+\S*$/, "") + "…"
    : text;
}
function score(value, keywords) {
  const content = fold(value);
  return keywords.reduce(
    (total, word) => total + (content.includes(word) ? 1 : 0),
    0,
  );
}
function bestExcerpt(document, terms, mode) {
  const words = fold(terms)
    .split(" ")
    .filter((value) => value.length > 2);
  const cues =
    mode === "locations"
      ? ["village", "landscape", "paysage", "desert", "architecture"]
      : [
          "deadline",
          "date limite",
          "reglement",
          "eligib",
          "appel",
          "submit",
          "inscript",
          "submission",
          "entries",
          "documentary",
          "documentaire",
        ];
  const sections = document.sections.flatMap(
    ({ text, page }) =>
      text
        .match(/.{1,460}(?:\s|$)|.{1,460}/gu)
        ?.map((part) => ({ text: part.trim(), page })) ?? [],
  );
  const ranked = sections
    .map((section, index) => ({
      ...section,
      index,
      weight: score(section.text, words) * 3 + score(section.text, cues),
    }))
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  const best = ranked[0];
  return best
    ? { excerpt: clip(best.text), page: best.page ?? undefined }
    : { excerpt: "" };
}

async function wikipediaCoordinates(terms, signal) {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: terms,
    gsrlimit: "10",
    gsrnamespace: "0",
    prop: "coordinates|extracts",
    exintro: "1",
    explaintext: "1",
    exsentences: "2",
    exlimit: "10",
    format: "json",
    formatversion: "2",
    maxlag: "5",
  }).toString();
  const reply = await fetch(url, {
    headers: {
      "User-Agent":
        "Cinecopilot/1.0 (https://github.com/Rami-Troudi/cinecopilot)",
      Accept: "application/json",
    },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
  });
  if (!reply.ok) throw new Error("Wikipedia is not available");
  const body = await reply.json();
  if (body.error) throw new Error("Wikipedia is not available");
  return (body.query?.pages ?? [])
    .filter(
      ({ coordinates }) =>
        Number.isFinite(coordinates?.[0]?.lat) &&
        Number.isFinite(coordinates?.[0]?.lon),
    )
    .sort((a, b) => a.index - b.index)
    .slice(0, 7)
    .map(({ title, extract, coordinates: [point] }) => ({
      title,
      url:
        "https://en.wikipedia.org/wiki/" +
        encodeURIComponent(title.replaceAll(" ", "_")),
      excerpt: clip(extract),
      coordinates: { latitude: point.lat, longitude: point.lon },
    }));
}

async function wikipediaPlaces(terms, signal) {
  try {
    const points = await wikipediaCoordinates(terms, signal);
    if (points.length) return points;
  } catch {
    // The REST search can still return sources if the coordinates request fails.
  }
  const url = new URL("https://en.wikipedia.org/w/rest.php/v1/search/page");
  url.search = new URLSearchParams({ q: terms, limit: "7" }).toString();
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Cinecopilot/1.0 (https://github.com/Rami-Troudi/cinecopilot)",
      Accept: "application/json",
    },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(5500)]),
  });
  if (!response.ok) throw new Error("Wikipedia is not available");
  const data = await response.json();
  return (data.pages ?? [])
    .filter((item) => item.key && item.title)
    .map((item) => ({
      title: item.title,
      url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(item.key),
      excerpt: clip(item.description || item.excerpt?.replace(/<[^>]*>/g, "")),
    }));
}

export async function runResearchCommand(
  input,
  {
    search = searx,
    collect = collectSource,
    places = wikipediaPlaces,
    signal,
  } = {},
) {
  const command =
    typeof input?.command === "string" ? input.command.trim() : "";
  if (command.length < 3 || command.length > 240)
    throw new SourceInputError("Write a request of 3 to 240 characters.");
  const mode = input.mode || infer(command);
  const profile = Object.hasOwn(profiles, mode) ? profiles[mode] : null;
  if (!profile)
    throw new SourceInputError(
      "Choose Locations, Funding or Festivals and distribution.",
    );
  const terms = termsFor(command, mode);
  const termsList = fold(terms)
    .split(" ")
    .filter((part) => part.length > 2);
  const budget = AbortSignal.timeout(15_000);
  const operation = signal ? AbortSignal.any([signal, budget]) : budget;
  const warnings = [];
  const catalog =
    mode === "funding"
      ? funding
      : mode === "festivals"
        ? festivals
        : tourism.filter(
            ({ tags, source }) =>
              /\btunisi|matmata|tataouine|chenini|douiret|gabes/.test(
                fold(command),
              ) && score(tags + " " + source, termsList) > 0,
          );
  const direct = [...catalog]
    .sort(
      (a, b) =>
        score(b.tags + " " + b.source, termsList) -
        score(a.tags + " " + a.source, termsList),
    )
    .slice(0, 5);

  async function inspect(raw, source) {
    const url = safeUrl(raw);
    if (!url) return null;
    const scope = (candidate) =>
      candidate.hostname.replace(/^www\./, "") ===
      url.hostname.replace(/^www\./, "");
    try {
      const doc = await collect(url.href, scope, operation);
      const destination = safeUrl(doc.finalUrl);
      if (!destination || !scope(destination)) return null;
      return {
        title: doc.title || source || url.hostname,
        url: destination.href,
        source: source || destination.hostname,
        kind: "document",
        checkedAt: doc.retrievedAt,
        ...bestExcerpt(doc, terms, mode),
      };
    } catch {
      return null;
    }
  }

  const [directRows, indexRows, pointRows] = await Promise.all([
    Promise.all(direct.map(({ url, source }) => inspect(url, source))),
    (async () => {
      try {
        const hits = (
          await search(profile.scope + " " + terms, operation)
        ).flatMap((hit) => {
          const url = safeUrl(hit.url);
          return url
            ? [
                {
                  title: clip(hit.title) || url.hostname,
                  url: url.href,
                  source: url.hostname,
                  kind: "index",
                  excerpt: clip(hit.content),
                },
              ]
            : [];
        });
        const clean = [
          ...new Map(hits.map((hit) => [hit.url, hit])).values(),
        ].slice(0, 6);
        return await Promise.all(
          clean.map(async (hit, index) =>
            index < 3 ? ((await inspect(hit.url)) ?? hit) : hit,
          ),
        );
      } catch {
        warnings.push(
          "The SearXNG web index is not available. The search uses the other sources.",
        );
        return [];
      }
    })(),
    (async () => {
      if (mode !== "locations") return [];
      try {
        return (await places(terms, operation)).flatMap((item) => {
          const url = safeUrl(item.url);
          return url
            ? [{ ...item, url: url.href, source: "Wikipedia", kind: "place" }]
            : [];
        });
      } catch {
        warnings.push("The Wikipedia place index is not available.");
        return [];
      }
    })(),
  ]);
  const directFound = directRows.filter(Boolean);
  if (direct.length > directFound.length)
    warnings.push("Some sites could not be read.");
  if (budget.aborted)
    warnings.push("The search reached its time limit.");
  const ordered = [
    ...pointRows,
    ...indexRows.filter(({ kind }) => kind === "document"),
    ...directFound,
    ...indexRows.filter(({ kind }) => kind === "index"),
  ];
  const seen = new Set();
  const results = ordered
    .filter(({ url }) => {
      if (seen.has(url)) return false;
      seen.add(url);
      return true;
    })
    .slice(0, 12);
  return { mode, results, warnings };
}
