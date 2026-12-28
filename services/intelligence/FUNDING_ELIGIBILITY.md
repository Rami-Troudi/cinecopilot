# Assessing funding eligibility

The internal service assesses official evidence that has already been collected.
The request stays inside the service: the assessment does not call Ollama, SearXNG
or the source websites.

## HTTP contract

Call `POST /research/funding/analyze` with the usual search profile, then pass the
`runId` it returns to `POST /research/funding/evaluate`. The optional field
`programKey` selects a single opportunity from the run.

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

The run id above is an example. The service keeps up to eight runs in memory for 30
minutes, and a restart clears them. A missing or expired run returns
`404 FUNDING_RUN_NOT_FOUND`. A programme that is not in a kept run returns
`404 FUNDING_PROGRAM_NOT_FOUND`. An invalid request returns
`400 INVALID_FUNDING_EVALUATION`. The caller supplies the project data and the run
id; the service loads the rules and the evidence itself, from its registry and the
kept run.

Normalise countries and nationalities to two-letter ISO codes in the calling
backend. Keep apart the country of the project, the country of the applicant, and
the nationality and residence of the director and the producer. Give the budget as an
explicit amount and currency. `runtimeMinutes` is the total running time of the work
submitted, episodes included when the rule is about a series. `primaryExploitation`
is the main intended outlet. For the reviewed yes or no conditions in
`productionRequirements`, `distributionRequirements` or `mandatoryRestrictions`, only
send `true` or `false` when the project data establishes it. Otherwise leave the
field out or use `null`.

The response contains `evaluations`, `ranking` and `evaluatedAt`. Each assessment
has:

- `eligibility` and, separately, the `callStatus` from the run;
- the `rules` with `PASS`, `FAIL` or `UNKNOWN`, their applicability, the expected and
  actual values, the original wording, the explanations and the quotes. A final rule
  cites the source URL, the page, the collection date, the cycle, the edition and the
  fingerprint of the document;
- `missingInformation`, `evidenceGaps`, `recommendedActions` and the funding
  observations that are not confirmed;
- the scoring version and the separate dimensions: relevance, financial fit,
  readiness of the application and confidence in the evidence. The weighted score only
  uses the dimensions that were observed. An unresolved or ineligible opportunity has
  a null score, and so does an eligible one with no fit dimension observed. The
  ranking only keeps eligible opportunities and puts the availability of the call
  before the score.

## Review of the rules

The reviewed policy is defined in the code. Each mandatory rule is tied to its
programme, its cycle, its edition and the exact passage that supports it. The review
of a PDF fixes the SHA-256 fingerprint of the raw document. For a dynamic HTML
announcement, an explicit review can fix the fingerprint of the chosen sections, in
order; any change to these sections requires a new review. The evidence keeps the
fingerprint of the collected document. Each rule relies on `currentFacts` and on an
observation that establishes the precise condition. A list of mandatory conditions
is only declared complete after every official requirement that applies has been
reviewed. Unknown, contradictory or historical editions stay in the evidence gaps.
Requirements that depend on a context are only assessed once that context is
established.

The EACEA policy covers the verified part of the documentary strand. An applicant who
confirms creative documentary status, a production activity and a television or online
outlet can be compared with the 50-minute threshold. The other mandatory requirements
are still to be checked.

IBF Classic and IBF Europe have separate programme identities. The IBF Europe
announcement for January 2027 requires post-production for that session. Declaring a
later stage still leaves the window "from the editing stage through to rough cut" and
the other mandatory conditions to check. The Sundance, CNC and IDFA Classic
observations always need the review of a current call or edition. The general rules of
the OIF, the IBF Europe country list and the closed French-Tunisian bilateral fund are
recorded apart from the active calls.

## Extraction time

The service caches informative extractions that pass the schema for 30 minutes, in
the same process. The key covers the official URL, the SHA-256 fingerprint, the page,
the exact text and the extraction context. Collection and the check of the current
edition always run. A reused observation keeps its first `extractedAt` and gets a new
`verifiedAt`. An empty or failed extraction is run again. The diagnostics give the
search, collection and inference times, the number of requests to the model, the cache
hits and the candidate programmes.

`npm run validate:live -w @cine/intelligence -- --compare-cache` compares two passes in
the same process. The JSON report contains the word for word checks of the quotes and
the deterministic assessments of the project for each pass.

## Storage on the backend

NestJS starts a durable search from an existing project. SQLite keeps the assessment,
the version of the rules and the permanent snapshot of the evidence for each run and
each canonical programme cycle. The API exposes three-state eligibility, a separate
call status and the optional score. See the
[Funding API guide](../../apps/api/FUNDING.md).

The older fields `Match.eligible` and `Match.score` still serve the matches of the
earlier catalogue. Official funding uses the dedicated assessment routes.
