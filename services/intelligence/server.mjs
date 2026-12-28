import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { IntelligenceError } from './src/common/errors.mjs';
import { clean } from './src/common/text.mjs';
import { config } from './src/config/env.mjs';
import { ollamaClient } from './src/llm/ollama-client.mjs';
import { buildQueries } from './src/research/planner.mjs';
import { searx, searxHealth } from './src/research/searxng.mjs';
import { createFundingWorkflow } from './src/funding/funding-workflow.mjs';
import { createFundingExtractor } from './src/funding/extract-funding.mjs';
import { createFundingEvaluator } from './src/funding/eligibility/funding-eligibility.mjs';
import { evaluationRequestSchema } from './src/funding/eligibility/eligibility-schema.mjs';

const MAX_BODY_BYTES = 1_000_000;
const MAX_FUNDING_RUNS = 8;
const FUNDING_RUN_TTL_MS = 30 * 60_000;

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
      throw new IntelligenceError('body_too_large', 'body_too_large', 413);
    }
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new IntelligenceError('invalid_json', 'invalid_json', 400);
  }
}

function deterministicExplanation(match) {
  const reasons = Array.isArray(match?.reasons) ? match.reasons.slice(0, 3) : [];
  const warnings = Array.isArray(match?.warnings) ? match.warnings.slice(0, 2) : [];
  const name = clean(match?.opportunity?.name || 'This opportunity', 160);
  const score = match?.score != null && Number.isFinite(Number(match.score)) ? Number(match.score) : null;
  const parts = [
    score === null ? name : `${name} has a compatibility score of ${score}%.`,
    reasons.length ? `Points in favour: ${reasons.join(' ; ')}.` : '',
    warnings.length ? `Points to check: ${warnings.join(' ; ')}.` : '',
  ].filter(Boolean);
  return parts.join(' ');
}

function deterministicChat(body) {
  const question = clean(body?.question, 1200).toLowerCase();
  const matches = Array.isArray(body?.matches) ? body.matches : [];
  const project = body?.project ?? {};
  const typeForQuestion =
    /fund|fond|financ|grant|budget/.test(question) ? 'FUNDING'
      : /festival|diffusion|screening|premi[eè]re/.test(question) ? 'FESTIVAL'
      : /lieu|tournage|rep[eé]rage|location|scout/.test(question) ? 'LOCATION'
      : /producteur|producer|partenaire|partner|r[eé]seau|network|distribut/.test(question) ? 'INDUSTRY_CONTACT'
      : null;
  const relevant = typeForQuestion
    ? matches.filter((match) => match?.opportunity?.type === typeForQuestion)
    : matches;
  const top = relevant.slice().sort((a, b) => Number(b?.score ?? 0) - Number(a?.score ?? 0))[0];
  if (top) {
    return deterministicExplanation(top);
  }
  return `I do not have enough verified data to answer precisely about "${clean(body?.question, 180)}". The active project is ${clean(project?.title || 'untitled')}; add or search for opportunities before you ask for a recommendation.`;
}

export function createServer({
  localModel = ollamaClient,
  search = searx,
  searchHealth = searxHealth,
  analyzeFunding = createFundingWorkflow({ search, extract: createFundingExtractor(localModel) }),
  evaluateFunding = createFundingEvaluator(),
} = {}) {
  let analyzing = false;
  const fundingRuns = new Map();
  return http.createServer(handleRequest);

  async function handleRequest(req, res) {
    try {
      const url = new URL(req.url, 'http://localhost');

      if (req.method === 'GET' && url.pathname === '/health') {
        const [searxng, ollama] = await Promise.all([searchHealth(), localModel.health()]);
        const dependencies = { searxng, ollama };
        return json(res, 200, {
          status: searxng.reachable && ollama.reachable && ollama.modelInstalled ? 'ok' : 'degraded',
          service: 'cine-intelligence',
          model: localModel.model,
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
            results.push(...await search(query));
          } catch (error) {
            warnings.push(error?.code === 'SEARCH_UNAVAILABLE' ? error.message : 'SearXNG unavailable');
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

      if (req.method === 'POST' && url.pathname === '/research/funding/analyze') {
        const body = await readJson(req);
        if (analyzing) return json(res, 429, { error: 'ANALYSIS_BUSY' });
        analyzing = true;
        const controller = new AbortController();
        const cancel = () => controller.abort();
        res.once('close', cancel);
        try {
          const result = await analyzeFunding(body, { signal: controller.signal });
          if (!res.destroyed) {
            if (result.mode === 'ANALYZE') {
              if (fundingRuns.size === MAX_FUNDING_RUNS) fundingRuns.delete(fundingRuns.keys().next().value);
              fundingRuns.set(result.runId, { result, expiresAt: Date.now() + FUNDING_RUN_TTL_MS });
            }
            return json(res, 200, result);
          }
          return;
        } catch (error) {
          if (!res.destroyed && error?.code === 'INVALID_PROJECT') {
            return json(res, 400, { error: error.code, message: error.message });
          }
          if (!res.destroyed) throw error;
          return;
        } finally {
          res.removeListener('close', cancel);
          analyzing = false;
        }
      }

      if (req.method === 'POST' && url.pathname === '/research/funding/evaluate') {
        const input = evaluationRequestSchema.safeParse(await readJson(req));
        if (!input.success) return json(res, 400, { error: 'INVALID_FUNDING_EVALUATION' });
        const { runId, project, programKey } = input.data;
        const run = fundingRuns.get(runId);
        if (!run || run.expiresAt <= Date.now()) {
          fundingRuns.delete(runId);
          return json(res, 404, { error: 'FUNDING_RUN_NOT_FOUND' });
        }
        const result = evaluateFunding(project, run.result, programKey);
        if (programKey && !result.evaluations.length) return json(res, 404, { error: 'FUNDING_PROGRAM_NOT_FOUND' });
        return json(res, 200, result);
      }

      if (req.method === 'POST' && url.pathname === '/local/explain') {
        const body = await readJson(req);
        const fallback = deterministicExplanation(body);
        try {
          const prompt = `Explain this audiovisual match briefly in English, using only the facts supplied. Do not fill in any missing information. Data: ${JSON.stringify(body).slice(0, 10000)}`;
          return json(res, 200, { text: clean(await localModel.generate(prompt), 6000), mode: 'local-llm' });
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
            'You are the local copilot of a film project.',
            'Answer in English, briefly, and only from the data supplied.',
            'Never invent an eligibility, an amount, a partner, a date or a rule.',
            `Question: ${clean(body.question, 1200)}`,
            `Project and opportunities: ${JSON.stringify({ project: body.project, matches: body.matches }).slice(0, 18000)}`,
          ].join('\n');
          return json(res, 200, { text: clean(await localModel.generate(prompt), 6000), mode: 'local-llm' });
        } catch {
          return json(res, 200, { text: fallback, mode: 'deterministic-fallback' });
        }
      }

      return json(res, 404, { error: 'not_found' });
    } catch (error) {
      const status = Number(error?.statusCode) || 500;
      return json(res, status, {
        error: status >= 500 ? 'internal_error' : clean(error?.message ?? error, 120),
        message: status >= 500 ? 'Internal service error.' : clean(error?.message ?? error, 300),
      });
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const server = createServer().listen(config.port, config.host, () => {
    console.log(`cine-intelligence listening on http://${config.host}:${server.address().port}`);
  });
}
