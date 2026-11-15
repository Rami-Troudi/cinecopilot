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
  ELIGIBLE: "Éligible",
  INELIGIBLE: "Inéligible",
  NEEDS_REVIEW: "À vérifier",
};

export const callLabels: Record<CallStatus, string> = {
  OPEN: "Ouvert",
  CLOSED: "Clôturé",
  UPCOMING: "À venir",
  UNKNOWN: "Statut inconnu",
};

export function fundingDate(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
  }).format(new Date(value)) + " UTC";
}

export function fundingError(error: unknown) {
  if (!(error instanceof FundingApiError)) return "Le service de financement est inaccessible.";
  switch (error.message) {
    case "invalid_funding_eligibility_profile": return "Vérifiez le format des réponses, notamment les codes pays à deux lettres.";
    case "funding_evidence_stale": return "Les preuves ont dépassé leur durée de réutilisation. Lancez une nouvelle recherche pour les actualiser.";
    case "funding_evidence_unavailable": return "Ce dossier ne contient pas de preuves réutilisables.";
    case "funding_project_not_found": return "Ce projet n’est pas disponible dans la base locale.";
    case "funding_queue_full":
    case "funding_queue_busy": return "La file de recherche est occupée. Réessayez dans quelques instants.";
    default:
      if (error.status === 403) return "L’accès au service de financement local est refusé.";
      if (error.status === 404) return "Cette évaluation ou cette recherche n’est plus disponible.";
      return "Le service de financement n’a pas répondu. Vérifiez l’API locale et réessayez.";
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
  MODEL_UNAVAILABLE: "le modèle local Ollama est indisponible",
  ANALYSIS_TIMEOUT: "l’analyse a dépassé sa durée maximale",
  SEARCH_UNAVAILABLE: "le moteur de recherche local est indisponible",
  FUNDING_COLLECTION_FAILED: "la collecte des sources a échoué",
  FUNDING_ENGINE_BUSY: "le moteur d’analyse est occupé",
  FUNDING_ENGINE_UNAVAILABLE: "le moteur d’analyse est injoignable",
  FUNDING_ENGINE_TIMEOUT: "le moteur d’analyse n’a pas répondu à temps",
  FUNDING_ENGINE_RUN_EXPIRED: "le résultat de l’analyse a expiré",
  FUNDING_RUN_INTERRUPTED: "la recherche a été interrompue",
  FUNDING_JOB_FAILED: "la recherche a échoué",
};

export function fundingJobError(code: string | null | undefined) {
  if (!code) return "";
  return " · " + (jobErrors[code] ?? "erreur technique (" + code + ")");
}
