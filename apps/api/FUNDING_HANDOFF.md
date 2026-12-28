# Funding integration guide

The backend is ready for a local integration with one user. The interface can show
results and send answers even when the search services are stopped, as long as SQLite
holds recent evidence that applies. A new search needs the local Intelligence service,
Ollama and preferably SearXNG.

## Reproducible demo

From the root of the repository, build the API and import the reviewed official Phase
5 capture into a **new temporary SQLite database**. The import command always creates
its own database, whatever the `DATABASE_URL` of the caller.

```powershell
npm run prisma:generate -w @cine/api
npm run build -w @cine/api
$demo = npm run demo:funding -w @cine/api --silent | ConvertFrom-Json
$env:DATABASE_URL = $demo.databaseUrl
$env:HOST = '127.0.0.1'
npm run dev:api
```

The capture holds the official URLs, the document fingerprints, the extracts and the
real observations of Phase 5. Its capture date and the fingerprint of the source audit
are in `diagnostics.archive`. On import, the database is reassessed at the capture date
and compared with the five recorded verdicts. It is about Les Voix de Carthage, a
72-minute Tunisian documentary in development. Four programmes need a review. The IDFA
IBF Europe call of January 2027 rules out the development stage, because it requires
post-production, from the editing stage through to rough cut. `demo: false` describes
the official source; the film itself is the demo project of Agora.

In a second terminal, use Swagger at `http://127.0.0.1:3001/api/docs` or run the
commands below against the demo API.

```powershell
$base = 'http://127.0.0.1:3001/api/projects/les-voix-de-carthage'
$headers = @{}
if ($env:CINE_WRITE_TOKEN) { $headers['x-cine-write-token'] = $env:CINE_WRITE_TOKEN }
$project = Invoke-RestMethod $base -Headers $headers
$items = Invoke-RestMethod "$base/funding-opportunities" -Headers $headers
$items | Select-Object @{n='program';e={$_.program.id}},eligibility,callStatus,score
$eacea = $items | Where-Object { $_.program.id -eq 'eacea:tv-online-documentary' }
$idfa = $items | Where-Object { $_.program.id -eq 'idfa:ibf-europe' }
$detail = Invoke-RestMethod "$base/funding-opportunities/$($idfa.id)" -Headers $headers
$detail.failedRules | ForEach-Object { $_.evidence }
$eacea.questions

# New key for this submission of hypothetical answers.
$sourceRunId = $eacea.runId
$headers['Idempotency-Key'] = [guid]::NewGuid().ToString()
$body = @{
  reuseRunId = $sourceRunId
  eligibilityProfile = @{primaryExploitation='TV';creativeDocumentary=$true;fundingForProduction=$true}
} | ConvertTo-Json
$job = Invoke-RestMethod "$base/funding-runs" -Method Post -ContentType 'application/json' -Body $body -Headers $headers
while ($job.status -in @('QUEUED','RUNNING')) {
  Start-Sleep -Seconds 1
  $job = Invoke-RestMethod "$base/funding-runs/$($job.id)" -Headers $headers
}
$current = Invoke-RestMethod "$base/funding-opportunities" -Headers $headers
($current | Where-Object { $_.program.id -eq 'eacea:tv-online-documentary' }).rules |
  Select-Object id,status,actual,expected
```

The three answers resolve the EACEA scope: the 72-minute running time check goes from
`UNKNOWN` to `PASS` against the 50-minute rule on page 12 of the PDF. The overall
decision stays `NEEDS_REVIEW`, because the list of mandatory conditions is incomplete.
The id of the earlier assessment still returns the original result.

If the capture is more than 24 hours old, an ordinary reassessment returns
`409 funding_evidence_stale`; the original results can still be read. For an offline
demo that can be reproduced at any date, run the import again with `-- --answered`. It
imports into a new database the original assessment and a hypothetical one, clearly
marked, at the capture date. The manifest gives the ids of both. The list then shows
the hypothetical run, whose diagnostics carry `HYPOTHETICAL_ANSWERS`. Historical dates
are kept, and a past decision is not presented as current.

## HTTP contract

All the paths below use the prefix `/api/projects/{projectId}`. A `GET` on the prefix
itself returns the project.

| Method and path | Response |
| --- | --- |
| `POST /funding-runs` | `202 FundingJob`. Starts a new search with an empty body or a simple eligibility profile. With `reuseRunId`, queues a deterministic reassessment from SQLite. |
| `GET /funding-runs/{runId}` | `200 FundingJob`, limited to the project. |
| `GET /funding-opportunities` | `200 FundingEvaluation[]`. Latest assessment for each canonical call, up to 100. `?history=1&callId={callId}` returns up to 100 permanent assessments of that call, newest first. |
| `GET /funding-opportunities/{id}` | `200 FundingEvaluation & { documents: DocumentReport[] }`. `id` is the permanent id of an assessment. |

```ts
type Country = string // recognised ISO alpha-2 code, case-insensitive
type EligibilityProfile = {
  applicantCountry?: Country | null
  directorNationality?: Country | null
  directorResidence?: Country | null
  producerNationality?: Country | null
  producerResidence?: Country | null
  applicantLegalStatus?: 'INDIVIDUAL' | 'PRODUCTION_COMPANY' | 'NONPROFIT' | 'OTHER' | null
  primaryExploitation?: 'TV' | 'ONLINE' | 'THEATRICAL' | 'OTHER' | null
  creativeDocumentary?: boolean | null
  fundingForProduction?: boolean | null
  hasCoproduction?: boolean | null
}
type StartFundingRun = { reuseRunId?: string; eligibilityProfile?: EligibilityProfile }
type CallStatus = 'OPEN' | 'CLOSED' | 'UPCOMING' | 'UNKNOWN'
type Eligibility = 'ELIGIBLE' | 'INELIGIBLE' | 'NEEDS_REVIEW'
type JobStatus = 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'PARTIAL_SUCCESS' | 'FAILED'
type FundingJob = {
  id: string; projectId: string; status: JobStatus; attempts: number
  engineRunId: string | null; errorCode: string | null
  createdAt: string; startedAt: string | null; completedAt: string | null
  diagnostics: null | {
    reuseRunId?: string
    analysisStatus?: 'FAILED' | 'PARTIAL_SUCCESS' | 'NO_EXTRACTED_OPPORTUNITIES' | 'SUCCESS'
    demo?: boolean; programs?: number; warnings?: string[]; extractionErrors?: string[]
    metrics?: { totalMs: number; searchMs: number; collectionMs: number; modelMs: number
      modelRequests: number; cacheHits: number; discoveredPrograms: string[]; evaluatedCandidates: number }
    archive?: { capturedAt: string; sourceAuditSha256: string; scenario: 'ORIGINAL' | 'HYPOTHETICAL_ANSWERS' }
  }
}
```

```ts
type Edition = {
  status: 'CURRENT' | 'HISTORICAL' | 'UNKNOWN'
  edition: string | null; cycle: string | null; officialUrl: string; retrievedAt: string
  reason: string; contentSha256?: string
  [sourceMetadata: string]: unknown
}
type Citation = {
  sourceUrl: string; excerpt: string; page: number | null; section: string | null
  value: unknown; retrievedAt: string; verifiedAt: string; extractedAt?: string
  sha256?: string; documentApplicability: Edition
  scopeContext?: { page: number | null; excerpt: string; rule: string }
}
type Rule = {
  id: string; field: string; explanation: string; reason: string
  status: 'PASS' | 'FAIL' | 'UNKNOWN'
  applicability: 'APPLICABLE' | 'NOT_APPLICABLE' | 'UNRESOLVED' | 'UNVERIFIED' | 'CONFLICT'
  evidence: Citation[]; originalCondition: string | string[]; originalContext?: string
  operator?: 'IN' | 'MIN' | 'MAX' | 'EQUALS'; expected?: unknown; actual?: unknown
  unverifiedEvidence?: Citation[]
  [ruleMetadata: string]: unknown
}
type Question = {
  field: string; type: 'COUNTRY_CODE' | 'BOOLEAN' | 'SELECT' | 'PROJECT_FIELD'
  prompt: string; profileField?: keyof EligibilityProfile; options?: string[]; ruleIds: string[]
}
type FundingEvaluation = {
  id: string; projectId: string; runId: string; callId: string; programKey: string
  program: { id: string; name: string; organization: string; officialUrl: string | null; sourceQuality: 'OFFICIAL' | 'DEMO' }
  cycle: string | null; demo: boolean; callStatus: CallStatus; eligibility: Eligibility
  score: number | null; evaluatedAt: string; rulesetComplete: boolean; explanation: string
  archive?: { capturedAt: string; scenario: 'ORIGINAL' | 'HYPOTHETICAL_ANSWERS' }
  rulesVersion: string; scoringVersion: string; scoreBreakdown: Record<string, unknown>
  rules: Rule[]; verifiedRules: Rule[]; failedRules: Rule[]
  missingInformation: string[]; questions?: Question[]; reviewBlockers?: string[]
  evidenceGaps: Array<{ code: string; ruleId?: string; sourceUrl?: string; documentApplicability?: Edition }>
  recommendedActions: Array<{ action: string; field?: string; ruleId?: string }>
  observedFundingFacts: Array<{ field: string; value: unknown; evidence: Citation[] }>
  evidence: Record<string, Citation[]>
}
type DocumentReport = {
  requestedUrl: string; finalUrl?: string; programKey?: string | null; sourceRegistryId: string
  status: 'COLLECTED' | 'DUPLICATE' | 'FAILED'; sha256?: string; retrievedAt?: string
  applicability?: Edition; error?: { code: string; message: string }
  [sourceMetadata: string]: unknown
}
```

Dates use the ISO 8601 format. The public search id and `reuseRunId` are UUIDv4.
`engineRunId` is internal provenance and can repeat across reassessments. `program.id`
is the stable key of the registry, for example `idfa:ibf-europe`. `callId` identifies a
canonical cycle in this database. The `id` of an assessment is used for the detail URL.
The ids of a demo database change at each import.

During a search, ask for the state every two to five seconds. `PARTIAL_SUCCESS` is a
final state that can hold usable verified results. A `FAILED` refresh leaves the earlier
assessments readable. A reassessment covers the programmes of the original run, uses the
saved film and the profile sent, checks the document windows again, and calls neither the
web search nor the model. Only send the answers confirmed for this submission. A
reassessment does not extend the validity of the original documents.

Show the call status and the eligibility separately. A null score is a missing score.
Show the exact extract, the official URL, the page or section, the edition and the
verification date. Keep `UNVERIFIED` observations apart from the evidence that supports a
verified rule. Use `profileField` to send the profile answers, and the project record for
the `PROJECT_FIELD` questions. An old assessment without a `questions` array can be treated
as having none. Evidence blockers, such as an unknown edition or an incomplete list of
conditions, call for a review of the sources.

## Errors and deployment

- `400` for a malformed id, idempotency key or body. An invalid profile or reuse id
  returns `invalid_funding_eligibility_profile`.
- `403` for a host, origin or relayed headers that are not allowed, or for a wrong
  `x-cine-write-token` when one is set.
- `404` for a project, search, assessment or source run that is unknown in the requested
  project.
- `409 funding_evidence_unavailable` if the source run has no usable snapshot;
  `409 funding_evidence_stale` if the collected evidence is older than the reuse window.
  In that case start a new search explicitly, with the local services running.
- `409 { "error": "funding_run_already_active", "runId": "…" }` for another key during an
  active search: follow that search. The original key replays its result, and a request
  without a key reuses the active search. Use a new key for a new set of answers after the
  end.
- `503` if the bounded SQLite queue is full or busy: try the same key again after a delay.
  Failures are returned by GET with `status: FAILED` and an `errorCode`. The worker already
  retries the internal states "engine busy" and "run expired" within its limit of attempts.

These routes only accept the loopback interface. A browser on another origin, including
another local port, cannot call them directly: go through trusted server code on the same
machine or same-origin requests. Keep the optional token on the server side. There is no
multi-user identity and no check of who owns a project. A single API process avoids SQLite
conflicts. A new search can take several minutes and needs the local services; reads and the
reassessment of recent evidence stay available when these services are stopped.
