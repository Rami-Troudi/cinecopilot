# Funding Intelligence API

For the shareable demo database, exact frontend contract and offline re-evaluation, see the [frontend handoff](FUNDING_HANDOFF.md).

## SQLite setup

Use a new SQLite database or upgrade the existing CineCopilot database in place. `DATABASE_URL` defaults to `file:./dev.db`, resolved relative to `apps/api/prisma/schema.prisma`. An absolute SQLite path works for an isolated test.

```powershell
# Optional isolated database
$testDb = Join-Path ([IO.Path]::GetTempPath()) ('cine-funding-' + [guid]::NewGuid() + '.db')
$env:DATABASE_URL = 'file:' + ($testDb -replace '\\', '/')
npm run db:migrate -w @cine/api
npm run prisma:generate -w @cine/api
```

For a database previously created by `prisma db push` from the pre-Phase-4 schema, stop the API, back up the SQLite database, and confirm it contains the original `FilmProject`, `Opportunity`, `Evidence`, and `Match` schema without migration history. Run `npm run db:baseline -w @cine/api` once, then run `npm run db:migrate -w @cine/api` and generate the client. The baseline records the existing schema in migration history. Use `db:migrate` alone for a fresh database or a database already managed by these migrations.

The funding migration adds `FundingProgram`, `FundingCall`, `FundingRun`, `FundingDocument`, and `FundingEvaluation`. Programs are keyed by registry identity and demo status. Calls have a canonical cycle key. An unknown cycle stays separate from a verified one. Evaluations are immutable per run and call. Rule outcomes, citations, applicability, and explanatory fields live in the evaluation snapshot. Document reports retain URLs, hashes, edition and timestamps. The existing opportunity and match tables keep their legacy semantics.

## Run locally

Start the existing local Ollama and SearXNG services using the project setup. In the Intelligence terminal:

```powershell
$env:FUNDING_MAX_RUN_MS = '900000'
$env:FUNDING_OLLAMA_TIMEOUT_MS = '120000'
$env:OLLAMA_URL = 'http://127.0.0.1:11434'
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
npm run dev:intelligence
```

In the API terminal, use the same `DATABASE_URL` as the migration.

```powershell
$env:INTELLIGENCE_URL = 'http://127.0.0.1:3100'
$env:HOST = '127.0.0.1'
npm run dev:api
```

Open Swagger at `http://127.0.0.1:3001/api/docs`, then use the Funding Intelligence group with project ID `les-voix-de-carthage`. An empty POST body starts a run with the saved project. If configured, the local `CINE_WRITE_TOKEN` is required on all funding routes. PowerShell example:

```powershell
$base = 'http://127.0.0.1:3001/api/projects/les-voix-de-carthage'
$headers = @{ 'Idempotency-Key' = [guid]::NewGuid().ToString() }
if ($env:CINE_WRITE_TOKEN) { $headers['x-cine-write-token'] = $env:CINE_WRITE_TOKEN }
$job = Invoke-RestMethod "$base/funding-runs" -Method Post -ContentType 'application/json' -Body '{}' -Headers $headers
do {
  Start-Sleep -Seconds 5
  $job = Invoke-RestMethod "$base/funding-runs/$($job.id)" -Headers $headers
  $job | Select-Object id,status,attempts,errorCode,diagnostics
} while ($job.status -in @('QUEUED','RUNNING'))
$items = @(Invoke-RestMethod "$base/funding-opportunities" -Headers $headers)
$items | Select-Object id,cycle,callStatus,eligibility,score,demo
if ($items.Count) { Invoke-RestMethod "$base/funding-opportunities/$($items[0].id)" -Headers $headers }
```

## Eligibility questions

New evaluations return `reviewBlockers` for missing official evidence, historical or unknown editions, incomplete mandatory inventories, source conflicts, unresolved scope, and missing project data. The `questions` array attaches a prompt, stable `field`, input `type`, optional `options` and `profileField`, and the affected `ruleIds`. The UI can render these questions independently of the editorial actions that require current official evidence.

After answering, use a new idempotency key and send the supplied fields in `eligibilityProfile`. Include the original backend `reuseRunId` to evaluate saved evidence less than 24 hours old without repeating research. Saved project fields such as `stage` and `runtimeMinutes` still come from the project. Leave unanswered fields absent or null.

```json
{
  "eligibilityProfile": {
    "primaryExploitation": "TV",
    "creativeDocumentary": true,
    "fundingForProduction": true
  }
}
```

The profile can also carry `applicantCountry`, `directorNationality`, `directorResidence`, `producerNationality`, `producerResidence`, `applicantLegalStatus`, and `hasCoproduction`. Use ISO alpha-2 country codes. The accepted legal-status categories are `INDIVIDUAL`, `PRODUCTION_COMPANY`, `NONPROFIT`, and `OTHER`. `hasCoproduction` records whether a coproduction exists. Future rules about individual partners, ownership shares, or multiple directors need a structured profile extension. The optional profile is stored with its run for reproducibility and sent only to the local evaluator.

## Job and data behavior

- POST returns `202`. An active request with no key reuses the project’s active run. The same key replays its original run even after completion. A different key during an active run receives `409` and the active run ID. A new key after completion intentionally creates a new evaluation history.
- One worker per API process runs jobs sequentially. SQLite stores the bounded queue of up to 16 active projects. A lease is renewed during work. Graceful shutdown requeues interrupted work, and an expired lease is recovered on polling after a crash. Engine busy responses and expired in-memory analysis IDs retry up to three attempts. A retry after engine expiry runs a new analysis.
- The analysis uses its own 16-minute backend deadline, configurable with `FUNDING_ANALYSIS_TIMEOUT_MS`. Evaluation uses a separate 30-second deadline. Legacy research and chat keep their existing timeout. A partial result can contain useful verified evaluations and source or model limitations in diagnostics.
- The list returns the latest persisted assessment per call, up to 100. Detail accepts the immutable evaluation ID and includes its document reports. Both reads use SQLite. `evaluatedAt` specifies when the saved decision and call status were evaluated.
- Public discovery receives only recognized country, format and stage values. The local evaluation request adds runtime, an explicit EUR budget and supplied profile answers when present.
- The app has a local single-user security model. Funding routes require a loopback connection and local host header. Forwarded and cross-origin requests are rejected. Projects scope every run and evaluation lookup. Deploying these routes for multiple users requires authenticated project ownership checks before enabling network access.
