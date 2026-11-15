# Funding frontend handoff

The backend is ready for a local, single-user integration. The frontend can display results and submit answers while the research services are offline if SQLite has recent applicable evidence. New research needs the local Intelligence service, SearXNG and Ollama.

## Reproducible demonstration

From the repository root, build the API and import the reviewed Phase 5 capture into a **new temporary SQLite database**. The seed command always creates its own database, regardless of the caller's `DATABASE_URL`.

```powershell
npm run prisma:generate -w @cine/api
npm run build -w @cine/api
$demo = npm run demo:funding -w @cine/api --silent | ConvertFrom-Json
$env:DATABASE_URL = $demo.databaseUrl
$env:HOST = '127.0.0.1'
npm run dev:api
```

The bundled capture contains the actual official URLs, document hashes, excerpts and observations from the Phase 5 run. Its capture time and source audit digest appear in `diagnostics.archive`. The baseline is re-evaluated at the capture timestamp during import and checked against the five recorded verdicts. It includes Les Voix de Carthage, a 72-minute Tunisian documentary in development. Four programs require review. The January 2027 IDFA IBF Europe call rejects the development stage because it requires post-production from editing through rough cut. `demo: false` refers to the official source, and the film itself is the CineCopilot demonstration project.

In a second terminal, either use Swagger at `http://127.0.0.1:3001/api/docs` or run the following against the demo API.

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

# Use a new key for this submission of hypothetical answers.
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

The three answers resolve the EACEA scope and change its 72-minute check from `UNKNOWN` to `PASS` against the 50-minute rule on PDF page 12. The overall decision stays `NEEDS_REVIEW` because the mandatory inventory is incomplete. The previous evaluation ID still returns the original result.

If the capture is older than 24 hours, the ordinary replay returns `409 funding_evidence_stale`. The original results remain readable. For a reproducible offline demonstration on any date, run the same seed command with `-- --answered` to import both the original and a clearly labelled hypothetical evaluation at the capture date into a fresh database. The manifest gives the evaluation IDs for both runs. Retrieve each with the detail endpoint and compare its rules. The latest list then shows the hypothetical run. Its run diagnostics record `HYPOTHETICAL_ANSWERS`. This preserves historical dates and avoids presenting a historical decision as current.

## HTTP contract

All paths below use the prefix `/api/projects/{projectId}`. Read the project with `GET` on the prefix itself.

| Method and path | Response |
| --- | --- |
| `POST /funding-runs` | `202 FundingJob`. Starts fresh research with an empty body or with only an eligibility profile. With `reuseRunId`, queues a deterministic SQLite re-evaluation. |
| `GET /funding-runs/{runId}` | `200 FundingJob` scoped to the project. |
| `GET /funding-opportunities` | `200 FundingEvaluation[]`. Latest evaluation per canonical call, up to 100. Optional `?history=1&callId={callId}` returns up to 100 immutable evaluations for that call, newest first. |
| `GET /funding-opportunities/{id}` | `200 FundingEvaluation & { documents: DocumentReport[] }`. `id` is an immutable evaluation ID. |

```ts
type Country = string // recognized ISO alpha-2 code, accepted case-insensitively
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

Date strings are ISO 8601. The public job ID and `reuseRunId` are UUIDv4 values. `engineRunId` is internal provenance and can repeat across re-evaluations. `program.id` is the stable registry key such as `idfa:ibf-europe`. `callId` identifies a canonical program cycle in this database. `id` in an evaluation is the detail URL ID. IDs minted in a demo database differ across imports.

Poll every two to five seconds during research. `PARTIAL_SUCCESS` is terminal and can have usable verified results. A `FAILED` refresh leaves earlier evaluations readable. A replay covers the seed run's programs, uses the current saved film and the supplied profile, rechecks document windows, and does not call web search or Qwen. Supply only the answers confirmed for that submission. Replaying cannot extend the age of the original documents.

Render call status and eligibility independently. Keep a null score as an absent score. Show the exact excerpt, official URL, page or section, edition and verification date. Mark `UNVERIFIED` observations separately from evidence supporting a verified rule. Use `profileField` to send answers for supported profile fields and the normal project editor for `PROJECT_FIELD` questions. An absent `questions` array on a legacy evaluation can be treated as empty. Evidence blockers such as unknown edition or incomplete inventory need source review.

## Errors and deployment

- `400` for malformed IDs, idempotency keys or bodies. A bad profile or reuse ID returns `invalid_funding_eligibility_profile`.
- `403` for disallowed host, origin, forwarded headers or an invalid configured `x-cine-write-token`.
- `404` for an unknown project, run, evaluation or source run in the requested project.
- `409 funding_evidence_unavailable` if the source run lacks a usable completed snapshot. `409 funding_evidence_stale` if the collected evidence is older than the reuse window. Start fresh research explicitly when the local services are available.
- `409 { "error": "funding_run_already_active", "runId": "…" }` for a different key while a run is active. Poll that run. The original key replays its result, and a request without a key reuses the active job. Use a new key for a new set of answers after completion.
- `503` if the bounded SQLite queue is full or busy. Retry the same key with backoff. Job failures are returned by GET as `status: FAILED` with `errorCode`. The worker already retries internal busy or expired-engine-run conditions within its attempt budget.

The API is loopback-only for these routes. A browser on a different origin, including a different local port, cannot call them directly. Plan integration through trusted same-machine server-side code or same-origin requests. Keep the optional token server-side. There is no multi-user identity or project ownership authorization. A single API process avoids SQLite contention. New research can take minutes and requires the local providers. Existing reads and recent-evidence re-evaluation stay available when those providers are down.
