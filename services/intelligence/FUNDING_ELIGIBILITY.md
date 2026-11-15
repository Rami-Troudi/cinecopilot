# Funding eligibility integration

The internal service evaluates previously collected official evidence. The request stays inside the service. Evaluation makes no calls to Ollama, SearXNG, or source websites.

## HTTP contract

Call `POST /research/funding/analyze` with its existing search profile. Use the returned `runId` in `POST /research/funding/evaluate`. The optional `programKey` selects one opportunity from the run.

```json
{
  "runId": "69d5db85-f3ab-4cae-9534-3dbdf843aee5",
  "programKey": "eacea:tv-online-documentary",
  "project": {
    "format": "DOCUMENTARY",
    "stage": "DEVELOPMENT",
    "projectCountry": "TN",
    "runtimeMinutes": 72,
    "budget": { "amount": 120000, "currency": "EUR" }
  }
}
```

The example run ID is illustrative. The service keeps up to eight analysis runs in memory for 30 minutes. A restart clears them. A missing or expired run returns `404 FUNDING_RUN_NOT_FOUND`. An unrecognized program in a retained run returns `404 FUNDING_PROGRAM_NOT_FOUND`. A payload that fails schema validation returns `400 INVALID_FUNDING_EVALUATION`. The caller supplies project data and a run ID. The service loads the rules and evidence from its own registry and retained analysis.

Normalize country and nationality fields to ISO two-letter codes in the calling backend. Keep project country, applicant country, director and producer nationality, and director and producer residence distinct. Use an explicit amount and currency for budget. `runtimeMinutes` is the total running time of the submitted work in minutes, including all episodes when the rule applies to a series. `primaryExploitation` is the primary intended destination of the submitted work. For reviewed boolean conditions inside `productionRequirements`, `distributionRequirements`, or `mandatoryRestrictions`, send `true` or `false` only when the project data establishes the condition. Omit unavailable data or use `null`.

Response fields include `evaluations`, `ranking`, and `evaluatedAt`. Each evaluation includes:

- `eligibility` and the independent `callStatus` from the analysis.
- `rules` with `PASS`, `FAIL`, or `UNKNOWN`, applicability, expected and actual values where known, original wording, explanations, and supporting citations. Evidence for definitive rules includes source URL, page, retrieval date, cycle, edition, and document hash.
- `missingInformation`, `evidenceGaps`, `recommendedActions`, and unconfirmed funding observations.
- The scoring version and separate relevance, funding suitability, application readiness, and evidence confidence dimensions. The weighted score uses the observed dimensions. An unresolved or ineligible opportunity has a null score. An eligible opportunity with no observed suitability dimensions also has a null score. Ranking includes eligible opportunities only and prioritizes call availability before score.

## Rule review

The reviewed policy is code-owned. Pin each mandatory rule to its program, cycle, edition, and exact supporting passage. PDF reviews pin the raw document SHA-256. For a dynamic HTML announcement, an explicit review can pin the SHA-256 of the full selected sections in order. Changes to those sections require another review. Evidence still records the raw hash of the retrieved document. Bind each rule to `currentFacts` and an observation that supports the precise condition. Declare a complete mandatory inventory only after reviewing all applicable official requirements. Unknown, conflicting, or historical editions stay in evidence gaps. Context-dependent requirements are evaluated only when their scope is established.

The EACEA policy covers the verified portion of the documentary topic. An applicant who confirms creative documentary status, production activity, and TV or online exploitation can be checked against the 50-minute threshold. The remaining mandatory requirements still need review.

IBF Classic and IBF Europe have separate program identities. The January 2027 IBF Europe announcement establishes a post-production prerequisite for that round. Reporting a later project stage still leaves the editing-to-rough-cut window and the other mandatory conditions to verify. The Sundance, CNC and IDFA Classic observations still require a current call or edition review. The OIF general regulation, IBF Europe country list, and closed Franco-Tunisian bilateral fund are recorded separately from active call candidates.

## Extraction timing

The service caches informative, schema-validated extraction for 30 minutes in the same process. The key includes the official URL, SHA-256, page, exact input text and extraction scope context. Collection and current edition checks still run. Reused observations preserve their initial `extractedAt` and receive a new `verifiedAt`. Empty or failed extraction is retried. Job diagnostics include search, collection and model duration, model requests, cache hits and the candidate program keys.

Run `npm run validate:live -w @cine/intelligence -- --compare-cache` to compare two passes on the same engine process. The JSON report includes literal citation checks and deterministic evaluations of the project against each pass.

## Backend persistence

NestJS starts a durable funding job from an existing project. SQLite stores the evaluation, rule version, and immutable evidence snapshot per run and canonical program cycle. The funding API exposes the three-state eligibility, separate call status, and nullable score. See the [funding API setup and migration guide](../../apps/api/FUNDING.md).

The existing `Match.eligible` and `Match.score` still serve legacy matches. Funding consumers use the separate evaluation endpoints.
