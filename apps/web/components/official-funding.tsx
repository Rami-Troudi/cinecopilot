"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import {
  FundingApiError,
  fundingApi,
  fundingDate,
  fundingError,
  fundingJobError,
  officialLink,
  officialProjectId,
  type FundingEvaluation,
  type FundingJob,
  type ProfileAnswers,
  type ProjectSummary,
} from "../lib/funding-api";
import {
  FundingStatuses,
  OfficialFundingDetail,
} from "./official-funding-detail";
import styles from "./official-funding.module.css";

const storageKey = "cine:funding-run:" + officialProjectId;
const jobLabels = {
  QUEUED: "Search in the queue",
  RUNNING: "Analysis running",
  COMPLETED: "Analysis finished",
  PARTIAL_SUCCESS: "Analysis finished with partial results",
  FAILED: "The analysis failed",
};
const officialOnly = (items: FundingEvaluation[]) =>
  items.filter(
    (item) => !item.demo && item.program.sourceQuality === "OFFICIAL",
  );

export function OfficialFunding() {
  const [project, setProject] = useState<ProjectSummary>();
  const [items, setItems] = useState<FundingEvaluation[]>();
  const [openCall, setOpenCall] = useState<string>();
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [pollError, setPollError] = useState("");
  const [revision, setRevision] = useState(0);
  const [runId, setRunId] = useState<string | null>(null);
  const [job, setJob] = useState<FundingJob>();
  const [submitting, setSubmitting] = useState(false);
  const sending = useRef(false);
  const previousRequest = useRef<{ body: string; key: string } | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    setRunId(sessionStorage.getItem(storageKey));
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fundingApi.project(controller.signal),
      fundingApi.list(controller.signal),
    ])
      .then(([savedProject, results]) => {
        if (controller.signal.aborted) return;
        if (savedProject.id !== officialProjectId)
          throw new Error("unexpected funding project");
        setProject(savedProject);
        setItems(officialOnly(results));
        setLoadError("");
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(fundingError(error));
      });
    return () => controller.abort();
  }, [revision]);

  const follow = useCallback((id: string | null) => {
    setRunId(id);
    if (id) sessionStorage.setItem(storageKey, id);
    else sessionStorage.removeItem(storageKey);
  }, []);

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const state = await fundingApi.job(runId, controller.signal);
        if (controller.signal.aborted) return;
        setPollError("");
        setJob(state);
        if (state.status === "QUEUED" || state.status === "RUNNING") {
          timer = setTimeout(poll, 2000);
          return;
        }
        follow(null);
        if (state.status !== "FAILED") setRevision((value) => value + 1);
      } catch (error) {
        if (controller.signal.aborted) return;
        setPollError(fundingError(error));
        if (error instanceof FundingApiError && error.status === 404) {
          setJob(undefined);
          follow(null);
        } else timer = setTimeout(poll, 5000);
      }
    };
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [follow, runId]);

  async function start(body: {
    reuseRunId?: string;
    eligibilityProfile?: ProfileAnswers;
  }) {
    if (sending.current || runId || !project) return false;
    sending.current = true;
    setSubmitting(true);
    setJob(undefined);
    setActionError("");
    setPollError("");
    const serialized = JSON.stringify(body);
    const key =
      previousRequest.current?.body === serialized
        ? previousRequest.current.key
        : crypto.randomUUID();
    previousRequest.current = { body: serialized, key };
    try {
      const started = await fundingApi.start(body, key);
      previousRequest.current = null;
      if (!mounted.current) {
        sessionStorage.setItem(storageKey, started.id);
        return true;
      }
      setJob(started);
      follow(started.id);
      return true;
    } catch (error) {
      if (
        error instanceof FundingApiError &&
        error.status === 409 &&
        error.runId
      ) {
        previousRequest.current = null;
        if (mounted.current) {
          setJob(undefined);
          follow(error.runId);
          setActionError(
            "An analysis is already running for this project. Its tracking has resumed.",
          );
        } else sessionStorage.setItem(storageKey, error.runId);
        return false;
      }
      if (mounted.current) setActionError(fundingError(error));
      return false;
    } finally {
      sending.current = false;
      if (mounted.current) setSubmitting(false);
    }
  }

  const active = submitting || !!runId;
  const selected = items?.find((item) => item.callId === openCall);
  const reuse = job?.diagnostics?.reuseRunId;
  const status = job && jobLabels[job.status];
  return (
    <>
      <section
        className={"panel " + styles.toolbar}
        aria-label="Official search"
      >
        <div>
          <h3>{project?.title ?? "Les Voix de Carthage"}</h3>
          <p className="muted">
            Demonstration project saved in the local API · Official sources
          </p>
        </div>
        <button
          className="button primary"
          disabled={active || !project}
          onClick={() => void start({})}
        >
          <Search size={16} /> Search for funding
        </button>
        {(status || active || pollError) && (
          <p className={styles.jobState} role="status">
            {reuse ? "Reassessment · " : ""}
            {status ?? (active ? "Connecting to the analysis…" : "")}
            {job?.status === "FAILED" ? fundingJobError(job.errorCode) : ""}
            {!active &&
            job?.diagnostics?.programs !== undefined &&
            job.status !== "FAILED"
              ? " · " + job.diagnostics.programs + (job.diagnostics.programs === 1 ? " programme analysed" : " programmes analysed")
              : ""}
            {job?.attempts && job.attempts > 1
              ? " · Attempt " + job.attempts
              : ""}
            {pollError && (
              <span>
                {" "}
                {pollError}
                {runId && " Tracking will resume automatically."}
              </span>
            )}
          </p>
        )}
      </section>
      {loadError && (
        <p className="notice" role="alert">
          {loadError}{" "}
          <button
            className="button"
            onClick={() => setRevision((value) => value + 1)}
          >
            Try again
          </button>
        </p>
      )}
      {actionError && !selected && (
        <p className="notice" role="alert">
          {actionError}
        </p>
      )}
      {items && (
        <>
          <p className="results-count" aria-live="polite">
            {items.length} official assessment{items.length === 1 ? "" : "s"}{" "}
            saved
          </p>
          <div className="funding-list standalone-funding">
            {items.map((item) => {
              const site = officialLink(item.program.officialUrl);
              return (
                <article
                  key={item.id}
                  className={"funding-row cobalt-edge " + styles.result}
                >
                  <div className={styles.summary}>
                    <div className="muted">
                      {item.program.organization ?? "Organisation not entered"}
                    </div>
                    <h3>{item.program.name}</h3>
                    <FundingStatuses item={item} />
                    <p className="muted">
                      Cycle {item.cycle ?? "not established"} · Assessed on{" "}
                      {fundingDate(item.evaluatedAt)}
                    </p>
                    {item.archive?.scenario === "HYPOTHETICAL_ANSWERS" && (
                      <p className="muted">
                        Simulated answers for the demonstration
                      </p>
                    )}
                  </div>
                  <div className={styles.resultActions}>
                    {item.score !== null && (
                      <span className="compatibility">
                        <strong>{item.score} %</strong>
                        <small>Compatibility</small>
                      </span>
                    )}
                    <button
                      className="button"
                      onClick={() => {
                        setActionError("");
                        setOpenCall(item.callId);
                      }}
                      aria-label={"Details of " + item.program.name}
                    >
                      Details and evidence
                    </button>
                    {site && (
                      <a
                        className="source-button"
                        href={site}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Official source <ExternalLink size={14} />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {!items.length && (
            <p className="notice">
              No official assessment is saved for this project.
            </p>
          )}
        </>
      )}
      {!items && !loadError && (
        <p role="status" className="notice">
          Loading the saved assessments…
        </p>
      )}
      {selected && (
        <OfficialFundingDetail
          key={selected.callId}
          latest={selected}
          busy={active}
          progress={status}
          error={
            actionError ||
            pollError ||
            (job?.status === "FAILED"
              ? status + fundingJobError(job.errorCode)
              : "")
          }
          onClose={() => setOpenCall(undefined)}
          onSubmit={(eligibilityProfile) =>
            start({ reuseRunId: selected.runId, eligibilityProfile })
          }
        />
      )}
    </>
  );
}
