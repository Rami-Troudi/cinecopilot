# Funding API

For the demo database, the exact contract used by the interface and offline
reassessment, see the [integration guide](FUNDING_HANDOFF.md).

## Prepare SQLite

Use a new SQLite database or upgrade the existing one. `DATABASE_URL` is
`file:./dev.db` by default, a path resolved from
`apps/api/prisma/schema.prisma`. An absolute path works well for an isolated test.

```powershell
# Optional isolated database
$testDb = Join-Path ([IO.Path]::GetTempPath()) ('agora-funding-' + [guid]::NewGuid() + '.db')
$env:DATABASE_URL = 'file:' + ($testDb -replace '\\', '/')
npm run db:migrate -w @cine/api
npm run prisma:generate -w @cine/api
```

For a database created earlier by `prisma db push` with the old schema, stop the
API, back up the SQLite file and check that it holds the tables `FilmProject`,
`Opportunity`, `Evidence` and `Match` with no migration history. Run
`npm run db:baseline -w @cine/api` once, then `npm run db:migrate -w @cine/api`,
and generate the client. The baseline records the existing schema in the history.
A new database, or one already managed by these migrations, only needs
`db:migrate`.

The funding migration adds `FundingProgram`, `FundingCall`, `FundingRun`,
`FundingDocument` and `FundingEvaluation`. Programmes are identified by their
registry key and their demo flag. Calls have a canonical cycle key, and an unknown
cycle stays separate from a verified one. Assessments never change once written:
there is one per run and per call. Rule results, quotes, applicability and
explanations are stored in the assessment snapshot. Document reports keep the URL,
fingerprints, edition and timestamps. The tables `Opportunity` and `Match` keep
their earlier meaning.

## Run locally

Start Ollama (and SearXNG if you have it), then in the Intelligence terminal:

```powershell
$env:FUNDING_MAX_RUN_MS = '900000'
$env:FUNDING_OLLAMA_TIMEOUT_MS = '120000'
$env:OLLAMA_URL = 'http://127.0.0.1:11434'
$env:SEARXNG_URL = 'http://127.0.0.1:8080'
npm run dev:intelligence
```

In the API terminal, reuse the `DATABASE_URL` from the migration:

```powershell
$env:INTELLIGENCE_URL = 'http://127.0.0.1:3100'
$env:HOST = '127.0.0.1'
npm run dev:api
```

Open Swagger at `http://127.0.0.1:3001/api/docs`, then the Funding Intelligence
group, with the project id `les-voix-de-carthage`. An empty POST body starts a
search with the saved project. If `CINE_WRITE_TOKEN` is set, every funding route
requires it. PowerShell example:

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

New assessments return `reviewBlockers`: missing official evidence, historical or
unknown edition, incomplete list of mandatory conditions, contradictory sources,
unresolved scope, missing project data. The `questions` array gives each question a
prompt, a stable `field`, an input `type`, optional `options` and `profileField`,
and the `ruleIds` it concerns. The interface can show these questions separately
from the editorial actions that need up-to-date official evidence.

After an answer, use a new idempotency key and send the completed fields in
`eligibilityProfile`. Add `reuseRunId` to reassess evidence less than 24 hours old
without a new search. Project fields such as `stage` and `runtimeMinutes` always
come from the project. Leave unanswered fields out, or set them to null.

```json
{
  "eligibilityProfile": {
    "primaryExploitation": "TV",
    "creativeDocumentary": true,
    "fundingForProduction": true
  }
}
```

The profile also accepts `applicantCountry`, `directorNationality`,
`directorResidence`, `producerNationality`, `producerResidence`,
`applicantLegalStatus` and `hasCoproduction`. Countries use two-letter ISO codes.
The accepted legal statuses are `INDIVIDUAL`, `PRODUCTION_COMPANY`, `NONPROFIT` and
`OTHER`. `hasCoproduction` says whether a co-production exists. Future rules about
each partner, the shares they hold or several directors will need a structured
extension of the profile. The profile is saved with its run so that the result can
be reproduced, and it is only sent to the local evaluator.

## Search queue and data

- POST returns `202`. A request without a key during an active search reuses that
  search. The same key replays its original search, even once finished. Another key
  during an active search gets `409` and the active id. A new key after the end
  creates a new history entry on purpose.
- One worker per API process runs the searches one after the other. SQLite keeps a
  queue limited to 16 active projects. The lease is renewed during the work. A
  clean stop puts interrupted work back in the queue; after a crash, an expired
  lease is picked up at the next check. A busy engine, or a run that has expired
  from memory, is retried up to three times.
- The analysis has its own time limit of 16 minutes, set with
  `FUNDING_ANALYSIS_TIMEOUT_MS`. The assessment has a separate limit of 30 seconds.
  A partial result can hold useful verified assessments, with the limits of the
  sources or of the model in the diagnostics.
- The list returns the latest saved assessment for each call, up to 100. The detail
  takes the permanent id of an assessment and includes its document reports. Both
  reads use SQLite. `evaluatedAt` is the date of the saved decision and call status.
- The public search only receives recognised values for country, format and stage.
  The local assessment adds the running time, a budget in euros and the answers
  given.
- The security model is local, for one user. Funding routes require a loopback
  connection and a local host header. Requests that are relayed or come from another
  origin are refused. Each search and each assessment is limited to its project. A
  deployment for several users would need authentication and a check of who owns
  each project.
