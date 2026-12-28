# Funding in the local application

On the **Funding** page, the **Funding project** selector opens **Les Voix de
Carthage**. The project lives in the Prisma database and its assessments use
official sources. The **Local catalogue** mode opens the records saved in the
browser and examples that are marked as such. It can collect a public extract for
review and works without an AI model.

## Run the application with PowerShell

From the root of the repository, install the dependencies and prepare a temporary
SQLite database with the five assessments from the official Phase 5 capture.

```powershell
npm ci
npm run prisma:generate -w @cine/api
npm run build -w @cine/api
$demo = npm run demo:funding -w @cine/api --silent | ConvertFrom-Json
$env:DATABASE_URL = $demo.databaseUrl
$env:HOST = '127.0.0.1'
$env:INTELLIGENCE_URL = 'http://127.0.0.1:3100'
$env:FUNDING_ANALYSIS_TIMEOUT_MS = '960000'
node apps/api/dist/main.js
```

To keep the results after a restart, start NestJS again with the same
`DATABASE_URL`. Running the import again creates another database with new ids. For
a new database without the capture, run `node scripts/prisma.cjs migrate deploy`
from `apps/api` and create the Prisma project in it before you use the selector.

In a second terminal, at the root of the repository, start Next.js.

```powershell
$env:CINE_API_URL = 'http://127.0.0.1:3001'
npm run dev:web
```

If the API uses `CINE_WRITE_TOKEN`, set the same variable in both terminals. It
stays on the server side. Open
[Funding, Les Voix de Carthage](http://127.0.0.1:3000/financements?project=les-voix-de-carthage).

### Read a capture offline

Reading the five assessments and their history works with Next.js, NestJS and the
SQLite database. In the IDFA IBF Europe file, open the stage condition to compare
**Development** and **Post-production**. In the EACEA file, open the evidence from
page 12 of the guidelines, then answer **Television**, **Yes** for the creative
documentary and **Yes** for the production activity. After the reassessment, the
running time criterion shows **Met** (72 minutes for the 50 required). Eligibility
stays **To check** because the list of mandatory conditions is incomplete. The
history menu opens the first assessment, and the latest one stays visible after a
reload.

The API only allows reuse for 24 hours after the documents were collected. If the
capture is older, start a new search or import the capture again with
`npm run demo:funding -w @cine/api --silent -- --answered` and use the
`databaseUrl` it returns. This option imports a simulation of the three answers at
the date of the capture, so that the two archived assessments can be compared in the
history. The simulated answers are not verified information about the applicant.

### Run the real search with Qwen and SearXNG

Ollama and SearXNG are installed natively on Windows, without Docker or WSL. Both
scripts put the code, the models and the caches on D: by default and only listen on
the loopback interface (Ollama with `OLLAMA_NO_CLOUD=1`).

```powershell
.\scripts\start-ollama.ps1 -Pull qwen3.5:9b
.\scripts\start-searxng.ps1
(Invoke-RestMethod http://127.0.0.1:11434/api/tags).models.name
(Invoke-RestMethod 'http://127.0.0.1:8080/search?q=fonds+cinema+documentaire+Tunisie&format=json').results.Count
```

In a third terminal, start the Intelligence service with a window of 8,192 tokens
and a global time limit that leaves room for a full analysis.

```powershell
$env:HOST = '127.0.0.1'
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
$env:OLLAMA_URL = 'http://127.0.0.1:11434'
$env:OLLAMA_MODEL = 'qwen3.5:9b'
$env:FUNDING_MAX_RUN_MS = '900000'
$env:FUNDING_OLLAMA_TIMEOUT_MS = '120000'
$env:FUNDING_OLLAMA_CONTEXT_TOKENS = '8192'
npm run start -w @cine/intelligence
```

Check `Invoke-RestMethod http://127.0.0.1:3100/health`, then click **Search for
funding**. The search runs in the background. Tracking resumes after the same tab is
reloaded. Partial results can still be read, and a failure leaves the earlier
assessments available.

## Contract on the browser side

Next.js passes requests to the MVP project `les-voix-de-carthage` through the local
server. The gateway only accepts the operations below, the loopback domain and
same-origin requests from the browser.

| Next.js interface | NestJS route under `/api/projects/les-voix-de-carthage` |
| --- | --- |
| `GET /api/funding/project` | `GET` on the project |
| `POST /api/funding/runs` | `POST /funding-runs` |
| `GET /api/funding/runs/:id` | `GET /funding-runs/:runId` |
| `GET /api/funding/opportunities` | `GET /funding-opportunities` |
| `GET /api/funding/opportunities/:id` | `GET /funding-opportunities/:id` |
| `GET /api/funding/opportunities?history=1&callId=:callId` | The same history request on the list route |

The full schema, the queue states, the errors and the freshness rules are in the
[API contract](../api/FUNDING_HANDOFF.md). This MVP uses a single Prisma project,
open to one local user. It has no multi-user identity and no permissions per owner.
The search depends on the official websites and can take several minutes.

## Check the flows

```powershell
npx playwright install chromium
npm run check
npm run lint
npm run build
npm run test --workspaces --if-present
npm test
```

The reassessment test changes the demo database. Use a first import that is still
inside the 24-hour window. Stop the Intelligence service, Ollama and SearXNG to
check the offline reassessment, and that the five assessments are kept when a new
search fails.

```powershell
$env:CINE_FUNDING_E2E = '1'
$env:CINE_FUNDING_SCREENSHOTS = Join-Path $env:TEMP 'cinecopilot-funding-screenshots'
npx playwright test tests/funding.spec.ts --grep-invert 'starts a real search'
```

To test a real search with the services running, run the dedicated test next. It adds
its assessments to the same database.

```powershell
$env:CINE_FUNDING_LIVE = '1'
npx playwright test tests/funding.spec.ts -g 'starts a real search'
```
