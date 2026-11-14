import http from 'node:http';
import { URL } from 'node:url';

const PORT = Number(process.env.PORT ?? 3100);
const HOST = process.env.HOST ?? '127.0.0.1';
const SEARXNG_URL = process.env.SEARXNG_URL ?? 'http://localhost:8080';
const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'qwen2.5:7b';
const MAX_BODY_BYTES = 1_000_000;
const KINDS = new Set(['FUNDING', 'FESTIVAL', 'MARKET', 'INDUSTRY_CONTACT', 'LOCATION']);

function json(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error('body_too_large');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    const error = new Error('invalid_json');
    error.statusCode = 400;
    throw error;
  }
}

function clean(value, limit = 500) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, limit);
}

function validateKind(kind) {
  if (!KINDS.has(kind)) {
    const error = new Error('invalid_kind');
    error.statusCode = 400;
    throw error;
  }
}

function validateProject(project) {
  if (!project || typeof project !== 'object' || !clean(project.country) || !clean(project.format)) {
    const error = new Error('invalid_project');
    error.statusCode = 400;
    throw error;
  }
}

function buildQueries(project, kind) {
  validateProject(project);
  validateKind(kind);
  const base = [
    project.country,
    project.format,
    project.stage,
    ...(Array.isArray(project.themes) ? project.themes : []),
  ].filter(Boolean).join(' ');
  const term = {
    FUNDING: 'film fund grant appel à projets cinéma',
    FESTIVAL: 'festival film call for entries',
    MARKET: 'film market pitching lab',
    INDUSTRY_CONTACT: 'producteur société de production cinéma',
    LOCATION: 'lieu tournage film permit autorisation',
  }[kind];
  return [
    clean(`${term} ${base}`),
    clean(`${term} ${project.country} francophonie ${project.stage ?? ''}`),
  ];
}

async function probe(url, timeout = 1800) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
    return { reachable: response.ok, status: response.status };
  } catch (error) {
    return { reachable: false, error: clean(error?.message ?? error, 160) };
  }
}

async function dependencyHealth() {
  const [searxng, ollama] = await Promise.all([
    probe(new URL('/search?q=health&format=json', SEARXNG_URL)),
    probe(new URL('/api/tags', OLLAMA_URL)),
  ]);
  return { searxng, ollama };
}

async function searx(query) {
  const url = new URL('/search', SEARXNG_URL);
  url.searchParams.set('q', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('language', 'fr');
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`SearXNG ${response.status}`);
  const body = await response.json();
  return (body.results ?? []).slice(0, 8).flatMap((item) => {
    if (!item?.url || !/^https?:\/\//i.test(item.url)) return [];
    return [{
      title: clean(item.title),
      url: item.url,
      content: clean(item.content),
      engine: clean(item.engine, 80),
    }];
  });
}

async function ollama(prompt) {
  const response = await fetch(new URL('/api/generate', OLLAMA_URL), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: OLLAMA_MODEL, prompt, stream: false }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Ollama ${response.status}`);
  return clean((await response.json()).response, 6000);
}

function deterministicExplanation(match) {
  const reasons = Array.isArray(match?.reasons) ? match.reasons.slice(0, 3) : [];
  const warnings = Array.isArray(match?.warnings) ? match.warnings.slice(0, 2) : [];
  const name = clean(match?.opportunity?.name || 'Cette opportunité', 160);
  const score = Number.isFinite(Number(match?.score)) ? Number(match.score) : null;
  const parts = [
    score === null ? name : `${name} obtient un score de compatibilité de ${score}%.`,
    reasons.length ? `Points favorables : ${reasons.join(' ; ')}.` : '',
    warnings.length ? `Points à vérifier : ${warnings.join(' ; ')}.` : '',
  ].filter(Boolean);
  return parts.join(' ');
}

function deterministicChat(body) {
  const question = clean(body?.question, 1200).toLowerCase();
  const matches = Array.isArray(body?.matches) ? body.matches : [];
  const project = body?.project ?? {};
  const typeForQuestion =
    /fond|financ|grant|budget/.test(question) ? 'FUNDING'
      : /festival|diffusion|premi[eè]re/.test(question) ? 'FESTIVAL'
      : /lieu|tournage|rep[eé]rage|location/.test(question) ? 'LOCATION'
      : /producteur|partenaire|r[eé]seau|distribut/.test(question) ? 'INDUSTRY_CONTACT'
      : null;
  const relevant = typeForQuestion
    ? matches.filter((match) => match?.opportunity?.type === typeForQuestion)
    : matches;
  const top = relevant.slice().sort((a, b) => Number(b?.score ?? 0) - Number(a?.score ?? 0))[0];
  if (top) {
    return deterministicExplanation(top);
  }
  return `Je n’ai pas assez de données vérifiées pour répondre précisément sur « ${clean(body?.question, 180)} ». Le projet actif est ${clean(project?.title || 'sans titre')} ; ajoutez ou recherchez des opportunités avant de demander une recommandation.`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/health') {
      const dependencies = await dependencyHealth();
      return json(res, 200, {
        status: dependencies.searxng.reachable && dependencies.ollama.reachable ? 'ok' : 'degraded',
        service: 'cine-intelligence',
        model: OLLAMA_MODEL,
        dependencies,
      });
    }

    if (req.method === 'POST' && url.pathname === '/research/plan') {
      const body = await readJson(req);
      return json(res, 200, {
        queries: buildQueries(body.project, body.kind),
        policy: { officialSourcesFirst: true, modelDecidesEligibility: false },
      });
    }

    if (req.method === 'POST' && url.pathname === '/research/discover') {
      const body = await readJson(req);
      const queries = buildQueries(body.project, body.kind);
      const results = [];
      const warnings = [];
      for (const query of queries) {
        try {
          results.push(...await searx(query));
        } catch (error) {
          warnings.push(clean(error?.message ?? error, 200));
        }
      }
      const unique = [...new Map(results.map((item) => [item.url, item])).values()];
      return json(res, 200, {
        queries,
        results: unique.slice(0, 15),
        warnings,
        providerAvailable: warnings.length < queries.length,
      });
    }

    if (req.method === 'POST' && url.pathname === '/local/explain') {
      const body = await readJson(req);
      const fallback = deterministicExplanation(body);
      try {
        const prompt = `Explique brièvement ce match audiovisuel en français, uniquement avec les faits fournis. Ne complète aucune information manquante. Données: ${JSON.stringify(body).slice(0, 10000)}`;
        return json(res, 200, { text: await ollama(prompt), mode: 'local-llm' });
      } catch {
        return json(res, 200, { text: fallback, mode: 'deterministic-fallback' });
      }
    }

    if (req.method === 'POST' && url.pathname === '/local/chat') {
      const body = await readJson(req);
      if (!clean(body.question)) {
        return json(res, 400, { error: 'question_required' });
      }
      const fallback = deterministicChat(body);
      try {
        const prompt = [
          'Tu es le copilote local d’un projet audiovisuel.',
          'Réponds en français, brièvement et uniquement à partir des données fournies.',
          'Ne jamais inventer une éligibilité, un montant, un partenaire, une date ou un règlement.',
          `Question: ${clean(body.question, 1200)}`,
          `Projet et opportunités: ${JSON.stringify({ project: body.project, matches: body.matches }).slice(0, 18000)}`,
        ].join('\n');
        return json(res, 200, { text: await ollama(prompt), mode: 'local-llm' });
      } catch {
        return json(res, 200, { text: fallback, mode: 'deterministic-fallback' });
      }
    }

    return json(res, 404, { error: 'not_found' });
  } catch (error) {
    const status = Number(error?.statusCode) || 500;
    return json(res, status, {
      error: status >= 500 ? 'internal_error' : clean(error?.message ?? error, 120),
      message: clean(error?.message ?? error, 300),
    });
  }
});

server.listen(PORT, HOST, () => console.log(`cine-intelligence listening on http://${HOST}:${PORT}`));
