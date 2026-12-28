# Agora

Agora helps independent film producers in Tunisia prepare a film, from development to
distribution: find public funding and check eligibility, plan a festival strategy,
scout filming locations and follow the production. Everything runs on your own
computer. No online AI service is used.

![An official funding call opened in Agora, with the condition the project does not meet and the quoted source](docs/funding-evidence.png)

**The AI model never decides eligibility.** A local model reads the funding documents
and must quote its source word for word. Deterministic checks discard any quote that
cannot be found in the source or that does not support the fact. Rules written and
reviewed in the code then make the decision. When there is a doubt, the result is
"To check".

Agora was built on 14 and 15 November 2026 for an INSAT Junior Enterprise event. The
first version of the interface was in French and was translated afterwards. Page
addresses such as `/financements` and `/carte` still use the French words.

## What it does

- **Home**: a request in plain English or French (locations, funding, festivals)
  searches selected public pages, Wikipedia for locations, and SearXNG if it is
  configured. Each result shows its source, an extract and the date it was read. The
  search works without a model. If a source is missing, the interface says so.
- **My project**: the film's record (synopsis, team, budget, stage, premiere status)
  and its application file.
- **Funding**: a local catalogue with the criteria you enter and the extracts you
  collect, kept with their date and SHA-256 fingerprint. For the demo project *Les Voix
  de Carthage*, an analysis of official sources: saved searches, eligibility in three
  states, quotes, questions, and reassessment without a connection.
- **Festivals & distribution**: selection, world premiere conflicts, list of documents
  and a draft application.
- **Location map**: an offline base map of Tunisia, scouting, measuring and drawing
  tools, saved views, PNG and GeoJSON export, imported GeoJSON layers, and distances
  between locations and services.
- **Production**: assignments, scouting calendar, tickets, and field reports that can be
  reviewed and printed to PDF.
- **Team**: local accounts, single-use invitations, roles, and shared files with
  revision checks.
- **Professional network**: contacts with CSV import and export (Name, Role, Company,
  Country, Email, Notes). Files with the earlier French headings can still be imported.
- **Monitoring**: a list of sources to watch, with changes detected by fingerprint,
  a history and retries.

The workspace is saved in the browser. **About & credits** exports a full JSON backup
and restores it in another browser. Team files and official funding results are in
SQLite.

## Architecture

| Folder | Role |
| --- | --- |
| `apps/web` | Interface in Next.js 16 and React 19, with MapLibre. Its API routes relay the local services. |
| `apps/api` | NestJS API with Prisma and SQLite: queue of funding searches, permanent assessments, team accounts. |
| `services/intelligence` | Search planning, SearXNG, a collector of public pages (robots.txt, checked redirects, size limits on PDFs), Ollama extraction validated with Zod, eligibility engine. |
| `packages/contracts`, `packages/map-engine` | Shared types and map helpers. |
| `infra/searxng` | SearXNG configuration. |
| `tests` | Playwright tests. The API and Intelligence services also have their own `node:test` suites. |

## Run it

You need Node.js 22 or later. Ollama and SearXNG are optional.

### Windows

The scripts install the optional services natively, without Docker or WSL, on drive D:
by default.

```powershell
# 1. Local model (optional, needed to extract facts from funding rules)
.\scripts\start-ollama.ps1 -Pull qwen3.5:9b

# 2. Local search engine (optional, widens the web search)
.\scripts\start-searxng.ps1

# 3. Application: interface, API with SQLite, and Intelligence service
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
.\scripts\start-solution.ps1 -FundingCapture
```

Open http://127.0.0.1:3031. The script installs missing dependencies, builds the
services, migrates SQLite and writes its logs to `.agora`. `-FundingCapture` imports the
official demo capture when the database is created; leave it out for an empty workspace.
`-SkipBuild` reuses an existing build. The ports and the data folder can be changed.

### Interface only

```sh
npm ci
npm run dev:web
```

### From another device on your Tailscale network

```powershell
tailscale cert --cert-file D:\agora-tls\agora.crt --key-file D:\agora-tls\agora.key <machine>.<tailnet>.ts.net
node scripts/tailnet-proxy.mjs --cert D:\agora-tls\agora.crt --key D:\agora-tls\agora.key --host <machine>.<tailnet>.ts.net --bind <Tailscale IP>
```

The HTTPS relay only listens on the Tailscale address and only relays the interface, on
port 3000. It refuses requests from another origin. The API and the AI services stay on
the loopback interface. HTTPS is needed because, outside localhost, the browser blocks
the cryptographic functions used to create projects and contacts.

## Local models

The default is `qwen3.5:9b` (variable `OLLAMA_MODEL`). It fits on a GPU with 8 to 10 GB
and a window of 8,192 tokens.

`npm run benchmark -w @cine/intelligence -- <model> …` compares Ollama models on eight
annotated funding texts in French and English. They contain traps: a budget presented as
a grant, an announcement date instead of a deadline, an instruction injection, several
sessions, excluded stages. The five models tested, and the validation on the real
official sources, are in [docs/MODELS.md](docs/MODELS.md).

## Test it

```powershell
npm run prisma:generate -w @cine/api
npm run build
npm run check
npm run lint
npm run test -w @cine/api
npm run test -w @cine/intelligence
node --test apps/web/lib/research-monitor.test.mjs
npx playwright install chromium --only-shell
# With the application running on port 3000 and a new database:
$env:CINE_FUNDING_E2E = '1'; $env:CINE_TEAM_E2E = '1'
npx playwright test
```

Official evidence can only be reassessed for 24 hours after it was collected. The
capture in the repository dates from 15 November 2026, so the test "reads the official
assessments and reuses the evidence without a web search" stops with a `409` when it
reaches the reassessment, unless a newer capture is imported.

`CINE_FUNDING_LIVE=1` adds the real search, which needs Ollama, SearXNG and the
Intelligence service. `npm run validate:live -w @cine/intelligence` measures the
extraction on the official sources.

## Known limits

- The official funding analysis covers a single demo project. General extraction for any
  project, for festivals and for locations is still to be extended.
- On the official documents, the recommended model keeps one to three fields out of 28
  per programme. The system is careful rather than exhaustive.
- Automatic monitoring only runs while the Monitoring page is open.
- The security model is local, for one user. Do not expose it on a network without
  authentication and a check of who owns each project.
- A person must always review a quoted extract, especially dates, amounts and
  exceptions.

## Documentation

- [Funding in the interface](apps/web/FUNDING.md)
- [Funding API](apps/api/FUNDING.md) and [integration guide](apps/api/FUNDING_HANDOFF.md)
- [Assessing eligibility](services/intelligence/FUNDING_ELIGIBILITY.md)
- [Comparison of the local models](docs/MODELS.md)
- [Credits for the images and fonts](apps/web/public/assets/ASSETS.md)

## Team

Names as they appear in the git history: youssefrekik1, Rami Troudi and
hamzasammoud11-dotcom.
