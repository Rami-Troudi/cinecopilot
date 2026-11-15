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

The reviewed policy is code-owned. Pin each mandatory rule to its program, cycle, edition, document hash, and exact supporting passage. Bind the rule to a Phase 2.5 fact in `currentFacts` and an observation that supports the precise condition. Declare a complete mandatory inventory only after reviewing all applicable official requirements. Unknown, conflicting, or historical editions stay in evidence gaps. Context-dependent requirements are evaluated only when their scope is established.

The initial EACEA policy covers the verified portion of the documentary topic. The Sundance, CNC, and IDFA HTML observations lack current edition verification. IDFA’s 2026 annex remains historical. All four opportunities require review for the seeded project. An EACEA scenario that confirms creative documentary status, production activity, and TV or online exploitation passes the 50-minute threshold at 72 minutes. The remaining official requirements still need review.

## Backend persistence

NestJS starts a durable funding job from an existing project. SQLite stores the evaluation, rule version, and immutable evidence snapshot per run and canonical program cycle. The funding API exposes the three-state eligibility, separate call status, and nullable score. See the [funding API setup and migration guide](../../apps/api/FUNDING.md).

The existing `Match.eligible` and `Match.score` still serve legacy matches. Funding consumers use the separate evaluation endpoints.
