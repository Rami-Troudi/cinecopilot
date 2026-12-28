export const officialProjectId = "les-voix-de-carthage";

export type Eligibility = "ELIGIBLE" | "INELIGIBLE" | "NEEDS_REVIEW";
type CallStatus = "OPEN" | "CLOSED" | "UPCOMING" | "UNKNOWN";
type JobStatus = "QUEUED" | "RUNNING" | "COMPLETED" | "PARTIAL_SUCCESS" | "FAILED";
export type FundingJob = {
  id: string;
  status: JobStatus;
  attempts: number;
  errorCode: string | null;
  diagnostics: null | {
    programs?: number;
    reuseRunId?: string;
    archive?: { capturedAt: string; scenario: "ORIGINAL" | "HYPOTHETICAL_ANSWERS" };
  };
};
export type ProjectSummary = { id: string; title: string };
export type ProfileAnswers = Record<string, string | boolean>;
type Edition = {
  status: "CURRENT" | "HISTORICAL" | "UNKNOWN";
  edition: string | null;
  cycle: string | null;
};
export type Citation = {
  sourceUrl: string;
  excerpt: string;
  page: number | null;
  section: string | null;
  verifiedAt?: string;
  retrievedAt: string;
  documentApplicability: Edition;
  scopeContext?: { page: number | null; excerpt: string };
};
export type Rule = {
  id: string;
  status: "PASS" | "FAIL" | "UNKNOWN";
  applicability: "APPLICABLE" | "NOT_APPLICABLE" | "UNRESOLVED" | "UNVERIFIED" | "CONFLICT";
  explanation: string;
  originalCondition: string | string[];
  evidence: Citation[];
  expected?: unknown;
  actual?: unknown;
};
export type Question = {
  field: string;
  type: "COUNTRY_CODE" | "BOOLEAN" | "SELECT" | "PROJECT_FIELD";
  prompt: string;
  profileField?: string;
  options?: string[];
};
export type FundingEvaluation = {
  id: string;
  runId: string;
  callId: string;
  program: { id: string; name: string; organization: string | null; officialUrl: string | null; sourceQuality: "OFFICIAL" | "DEMO" };
  cycle: string | null;
  demo: boolean;
  callStatus: CallStatus;
  eligibility: Eligibility;
  score: number | null;
  evaluatedAt: string;
  archive?: NonNullable<FundingJob["diagnostics"]>["archive"];
  rulesetComplete: boolean;
  explanation: string;
  rules: Rule[];
  questions?: Question[];
  reviewBlockers?: string[];
  observedFundingFacts: { field: string; value: unknown; evidence: Citation[] }[];
  evidence: Record<string, Citation[]>;
};

export class FundingApiError extends Error {
  constructor(public status: number, message: string, public runId?: string) {
    super(message);
  }
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/funding/" + path, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new FundingApiError(response.status, data?.error ?? data?.message ?? "funding_api_unavailable", data?.runId);
  }
  return data as T;
}

export const fundingApi = {
  project: (signal: AbortSignal) => request<ProjectSummary>("project", { signal }),
  list: (signal?: AbortSignal) => request<FundingEvaluation[]>("opportunities", { signal }),
  detail: (id: string, signal: AbortSignal) => request<FundingEvaluation>("opportunities/" + id, { signal }),
  history: (callId: string, signal: AbortSignal) =>
    request<FundingEvaluation[]>("opportunities?callId=" + encodeURIComponent(callId) + "&history=1", { signal }),
  job: (id: string, signal: AbortSignal) => request<FundingJob>("runs/" + id, { signal }),
  start: (body: { reuseRunId?: string; eligibilityProfile?: ProfileAnswers }, key: string) =>
    request<FundingJob>("runs", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(body),
    }),
};

export const eligibilityLabels: Record<Eligibility, string> = {
  ELIGIBLE: "Eligible",
  INELIGIBLE: "Not eligible",
  NEEDS_REVIEW: "To check",
};

export const callLabels: Record<CallStatus, string> = {
  OPEN: "Open",
  CLOSED: "Closed",
  UPCOMING: "Upcoming",
  UNKNOWN: "Status unknown",
};

export function fundingDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
  }).format(new Date(value)) + " UTC";
}

export function fundingError(error: unknown) {
  if (!(error instanceof FundingApiError)) return "The funding service cannot be reached.";
  switch (error.message) {
    case "invalid_funding_eligibility_profile": return "Check the format of the answers, two-letter country codes in particular.";
    case "funding_evidence_stale": return "The evidence is too old to be reused. Start a new search to update it.";
    case "funding_evidence_unavailable": return "This file has no reusable evidence.";
    case "funding_project_not_found": return "This project is not in the local database.";
    case "funding_queue_full":
    case "funding_queue_busy": return "The search queue is busy. Try again in a moment.";
    default:
      if (error.status === 403) return "Access to the local funding service is refused.";
      if (error.status === 404) return "This assessment or search is no longer available.";
      return "The funding service did not answer. Check the local API and try again.";
  }
}

export function officialLink(raw: string | null, page?: number | null) {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    if (page && !url.hash) url.hash = "page=" + page;
    return url.href;
  } catch {
    return null;
  }
}

const jobErrors: Record<string, string> = {
  MODEL_UNAVAILABLE: "the local Ollama model is not available",
  ANALYSIS_TIMEOUT: "the analysis went over its time limit",
  SEARCH_UNAVAILABLE: "the local search engine is not available",
  FUNDING_COLLECTION_FAILED: "collecting the sources failed",
  FUNDING_ENGINE_BUSY: "the analysis engine is busy",
  FUNDING_ENGINE_UNAVAILABLE: "the analysis engine cannot be reached",
  FUNDING_ENGINE_TIMEOUT: "the analysis engine did not answer in time",
  FUNDING_ENGINE_RUN_EXPIRED: "the result of the analysis has expired",
  FUNDING_RUN_INTERRUPTED: "the search was interrupted",
  FUNDING_JOB_FAILED: "the search failed",
};

export function fundingJobError(code: string | null | undefined) {
  if (!code) return "";
  return " · " + (jobErrors[code] ?? "technical error (" + code + ")");
}
