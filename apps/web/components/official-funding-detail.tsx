"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import {
  callLabels,
  eligibilityLabels,
  fundingApi,
  fundingDate,
  fundingError,
  officialLink,
  type Citation,
  type FundingEvaluation,
  type ProfileAnswers,
  type Question,
  type Rule,
} from "../lib/funding-api";
import { Modal } from "./ui/modal";
import styles from "./official-funding.module.css";

const ruleLabels: Record<string, string> = {
  "documentary-runtime": "Documentary running time",
  "documentary-format": "Documentary format",
  "primary-tv-online": "Main outlet",
  "creative-documentary": "Creative documentary",
  "production-activity": "Production activity",
  "january-2027-post-production-required": "Production stage",
  "observed-allowedFormats": "Formats mentioned",
  "observed-legalEntityRequirement": "Legal status mentioned",
  "observed-runtimeMin": "Minimum running time mentioned",
};
const ruleStatuses = { PASS: "Met", FAIL: "Not met", UNKNOWN: "To check" };
const applicability = {
  APPLICABLE: "Applicable",
  NOT_APPLICABLE: "Out of scope",
  UNRESOLVED: "Scope to confirm",
  UNVERIFIED: "Condition not verified",
  CONFLICT: "Contradictory sources",
};
const editionLabels = {
  CURRENT: "Applicable when checked",
  HISTORICAL: "Historical",
  UNKNOWN: "Applicability unknown",
};
const blockers: Record<string, string> = {
  MANDATORY_INVENTORY_INCOMPLETE:
    "The list of mandatory conditions is still incomplete.",
  SOURCE_EDITION_UNKNOWN:
    "The applicable edition of at least one source is still to be confirmed.",
  HISTORICAL_SOURCE: "Some sources are historical.",
  OFFICIAL_RULE_EVIDENCE_MISSING:
    "Some conditions have no applicable official evidence.",
  PROJECT_DATA_MISSING: "Information about the project is required.",
  RULE_SCOPE_UNRESOLVED:
    "The scope of some conditions is still to be confirmed.",
  CONFLICTING_EDITION: "The sources disagree on the edition.",
};
const values: Record<string, string> = {
  TV: "Television",
  ONLINE: "Online",
  THEATRICAL: "In cinemas",
  OTHER: "Other",
  INDIVIDUAL: "Individual",
  PRODUCTION_COMPANY: "Production company",
  NONPROFIT: "Non-profit organisation",
  DOCUMENTARY: "Documentary",
  DEVELOPMENT: "Development",
  PRODUCTION: "Production",
  POST_PRODUCTION: "Post-production",
};

export function FundingStatuses({ item }: { item: FundingEvaluation }) {
  return (
    <div className={styles.statuses}>
      <span className="status">Call · {callLabels[item.callStatus]}</span>
      <span
        className={
          item.eligibility === "ELIGIBLE" ? "status present" : "status"
        }
      >
        Eligibility · {eligibilityLabels[item.eligibility]}
      </span>
    </div>
  );
}

function formatValue(value: unknown): string {
  if (value == null) return "Not entered";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(formatValue).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  const text = String(value);
  return values[text] ?? text;
}

function citationKey(citation: Citation) {
  return JSON.stringify([citation.sourceUrl, citation.page, citation.excerpt]);
}

function Evidence({ citation }: { citation: Citation }) {
  const link = officialLink(citation.sourceUrl, citation.page);
  const edition = citation.documentApplicability;
  return (
    <figure className={styles.citation}>
      <blockquote>{citation.excerpt}</blockquote>
      {citation.scopeContext &&
        citation.scopeContext.excerpt !== citation.excerpt && (
          <blockquote className="muted">
            {citation.scopeContext.excerpt}
          </blockquote>
        )}
      <figcaption>
        {link && (
          <a href={link} target="_blank" rel="noreferrer">
            Official source{citation.page ? " · page " + citation.page : ""}{" "}
            <ExternalLink size={13} />
          </a>
        )}
        {citation.section && <small>{citation.section}</small>}
        <small>
          Edition {edition.edition ?? "not established"} ·{" "}
          {editionLabels[edition.status]}
          {edition.cycle && " · Cycle " + edition.cycle}
        </small>
        <small>
          {citation.verifiedAt
            ? "Checked on " + fundingDate(citation.verifiedAt)
            : "Check date not entered · Collected on " +
              fundingDate(citation.retrievedAt)}
        </small>
      </figcaption>
    </figure>
  );
}

function FundingRule({ rule }: { rule: Rule }) {
  const duration = rule.id === "documentary-runtime";
  return (
    <article
      className={styles.rule}
      data-rule={rule.id}
      data-status={rule.status}
    >
      <div className={styles.statuses}>
        <strong>{ruleLabels[rule.id] ?? "Eligibility condition"}</strong>
        <span className={rule.status === "PASS" ? "status present" : "status"}>
          {ruleStatuses[rule.status]}
        </span>
      </div>
      <p>{rule.explanation}</p>
      <small className="muted">{applicability[rule.applicability]}</small>
      {(rule.expected !== undefined || rule.actual !== undefined) && (
        <dl className="provenance">
          <dt>Project</dt>
          <dd>
            {formatValue(rule.actual)}
            {duration && typeof rule.actual === "number" && " min"}
          </dd>
          <dt>{duration ? "Required minimum" : "Expected condition"}</dt>
          <dd>
            {formatValue(rule.expected)}
            {duration && typeof rule.expected === "number" && " min"}
          </dd>
        </dl>
      )}
      {rule.evidence.map((citation) => (
        <Evidence key={citationKey(citation)} citation={citation} />
      ))}
      {!rule.evidence.length && (
        <small className="muted">No verified quote for this condition.</small>
      )}
    </article>
  );
}

function Questions({
  questions,
  busy,
  onSubmit,
}: {
  questions: Question[];
  busy: boolean;
  onSubmit: (answers: ProfileAnswers) => Promise<boolean>;
}) {
  const [answers, setAnswers] = useState<ProfileAnswers>({});
  const canAnswer = questions.some(
    (question) => question.profileField && question.type !== "PROJECT_FIELD",
  );
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !Object.keys(answers).length) return;
    void onSubmit(answers);
  }
  function answer(question: Question, raw: string) {
    const field = question.profileField;
    if (!field) return;
    setAnswers((current) => {
      const next = { ...current };
      if (!raw) delete next[field];
      else next[field] = question.type === "BOOLEAN" ? raw === "true" : raw;
      return next;
    });
  }
  return (
    <form onSubmit={submit} className={styles.questions}>
      <h3>Questions about the project</h3>
      {canAnswer && (
        <p>
          The answers are used to assess the rules again from the saved
          evidence, if it can still be reused.
        </p>
      )}
      {questions.map((question) => {
        const field = question.profileField;
        if (!field || question.type === "PROJECT_FIELD") {
          return (
            <p key={question.field}>
              {question.prompt} Enter this information in the saved project.
            </p>
          );
        }
        const value = String(answers[field] ?? "");
        return (
          <label key={question.field}>
            {question.prompt}
            {question.type === "COUNTRY_CODE" ? (
              <input
                className="search-field"
                value={value}
                placeholder="Country code, e.g. TN"
                maxLength={2}
                pattern="[a-zA-Z]{2}"
                disabled={busy}
                onChange={(event) =>
                  answer(question, event.target.value.toUpperCase())
                }
              />
            ) : (
              <select
                disabled={busy}
                value={value}
                onChange={(event) => answer(question, event.target.value)}
              >
                <option value="">Not entered</option>
                {question.type === "BOOLEAN" ? (
                  <>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </>
                ) : (
                  question.options?.map((option) => (
                    <option key={option} value={option}>
                      {formatValue(option)}
                    </option>
                  ))
                )}
              </select>
            )}
          </label>
        );
      })}
      {canAnswer && (
        <button
          className="button primary"
          disabled={busy || !Object.keys(answers).length}
        >
          Reassess with these answers
        </button>
      )}
    </form>
  );
}

export function OfficialFundingDetail({
  latest,
  busy,
  progress,
  error,
  onClose,
  onSubmit,
}: {
  latest: FundingEvaluation;
  busy: boolean;
  progress?: string;
  error: string;
  onClose: () => void;
  onSubmit: (answers: ProfileAnswers) => Promise<boolean>;
}) {
  const [previousId, setPreviousId] = useState("");
  const [detail, setDetail] = useState<FundingEvaluation>();
  const [history, setHistory] = useState<FundingEvaluation[]>();
  const [detailError, setDetailError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [revision, setRevision] = useState(0);
  const id = previousId || latest.id;

  useEffect(() => {
    const controller = new AbortController();
    fundingApi
      .detail(id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setDetail(value);
          setDetailError("");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setDetailError(fundingError(error));
      });
    return () => controller.abort();
  }, [id, revision]);

  useEffect(() => {
    const controller = new AbortController();
    fundingApi
      .history(latest.callId, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setHistory(
            value.filter(
              (item) => !item.demo && item.program.sourceQuality === "OFFICIAL",
            ),
          );
          setHistoryError("");
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setHistoryError(fundingError(error));
      });
    return () => controller.abort();
  }, [latest.callId, latest.id, revision]);

  const item = detail?.id === id ? detail : undefined;
  const ruleEvidence = new Set(
    item?.rules.flatMap((rule) => rule.evidence.map(citationKey)),
  );
  const otherEvidence = new Map(
    Object.values(item?.evidence ?? {})
      .flat()
      .map((citation) => [citationKey(citation), citation]),
  );
  return (
    <Modal title={latest.program.name} onClose={onClose}>
      <p className="muted">{latest.program.organization}</p>
      <label className={styles.history}>
        Assessment history
        <select
          value={previousId}
          onChange={(event) => {
            setPreviousId(event.target.value);
            setDetailError("");
          }}
          disabled={busy || !history}
        >
          <option value="">Latest assessment</option>
          {history
            ?.filter((entry) => entry.id !== latest.id)
            .map((entry) => (
              <option key={entry.id} value={entry.id}>
                {fundingDate(entry.evaluatedAt)} ·{" "}
                {eligibilityLabels[entry.eligibility]}
              </option>
            ))}
        </select>
      </label>
      {(detailError || historyError) && (
        <p className="notice" role="alert">
          {detailError || historyError}{" "}
          <button
            className="button"
            onClick={() => setRevision((value) => value + 1)}
          >
            Try again
          </button>
        </p>
      )}
      {item ? (
        <>
          <FundingStatuses item={item} />
          <p>{item.explanation}</p>
          {item.archive?.scenario === "HYPOTHETICAL_ANSWERS" && (
            <p className="notice">
              Simulated answers for the demonstration · Captured on{" "}
              {fundingDate(item.archive.capturedAt)}
            </p>
          )}
          <small className="muted">
            Assessment saved on {fundingDate(item.evaluatedAt)} · Cycle{" "}
            {item.cycle ?? "not established"}
          </small>
          {item.reviewBlockers?.length ? (
            <>
              <h3>Points to check</h3>
              <ul>
                {item.reviewBlockers.map((code) => (
                  <li key={code}>{blockers[code] ?? code}</li>
                ))}
              </ul>
            </>
          ) : null}
          {item.questions?.length && !previousId ? (
            <Questions
              key={item.id}
              questions={item.questions}
              busy={busy}
              onSubmit={onSubmit}
            />
          ) : null}
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          {busy && <p role="status">{progress ?? "Adding to the queue…"}</p>}
          <h3>Conditions and evidence</h3>
          {item.rules.map((rule) => (
            <FundingRule key={rule.id} rule={rule} />
          ))}
          {!item.rules.length && <p>No usable official condition was saved.</p>}
          {[...otherEvidence.keys()].some((key) => !ruleEvidence.has(key)) && (
            <details className={styles.otherEvidence}>
              <summary>Other collected excerpts</summary>
              <p>
                These passages go with the file. Whether they matter for the
                result depends on the edition and the applicable rule.
              </p>
              {[...otherEvidence.entries()]
                .filter(([key]) => !ruleEvidence.has(key))
                .map(([key, citation]) => (
                  <Evidence key={key} citation={citation} />
                ))}
            </details>
          )}
        </>
      ) : (
        !detailError && <p role="status">Loading the evidence…</p>
      )}
    </Modal>
  );
}
