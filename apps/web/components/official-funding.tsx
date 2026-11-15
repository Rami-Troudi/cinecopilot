"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Search } from "lucide-react";
import {
  FundingApiError, fundingApi, fundingDate, fundingError,
  officialLink, officialProjectId, type FundingEvaluation, type FundingJob, type ProfileAnswers, type ProjectSummary,
} from "../lib/funding-api";
import { FundingStatuses, OfficialFundingDetail } from "./official-funding-detail";
import styles from "./official-funding.module.css";

const storageKey = "cine:funding-run:" + officialProjectId;
const jobLabels = {
  QUEUED: "Recherche en file d’attente",
  RUNNING: "Analyse en cours",
  COMPLETED: "Analyse terminée",
  PARTIAL_SUCCESS: "Analyse terminée avec des résultats partiels",
  FAILED: "L’analyse a échoué",
};
const officialOnly = (items: FundingEvaluation[]) =>
  items.filter((item) => !item.demo && item.program.sourceQuality === "OFFICIAL");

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
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fundingApi.project(controller.signal), fundingApi.list(controller.signal)])
      .then(([savedProject, results]) => {
        if (controller.signal.aborted) return;
        if (savedProject.id !== officialProjectId) throw new Error("unexpected funding project");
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

  async function start(body: { reuseRunId?: string; eligibilityProfile?: ProfileAnswers }) {
    if (sending.current || runId || !project) return false;
    sending.current = true;
    setSubmitting(true);
    setJob(undefined);
    setActionError("");
    setPollError("");
    const serialized = JSON.stringify(body);
    const key = previousRequest.current?.body === serialized ? previousRequest.current.key : crypto.randomUUID();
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
      if (error instanceof FundingApiError && error.status === 409 && error.runId) {
        previousRequest.current = null;
        if (mounted.current) {
          setJob(undefined);
          follow(error.runId);
          setActionError("Une analyse est déjà en cours pour ce projet. Son suivi a été repris.");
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
      <section className={"panel " + styles.toolbar} aria-label="Recherche officielle">
        <div>
          <h3>{project?.title ?? "Les Voix de Carthage"}</h3>
          <p className="muted">Projet de démonstration enregistré dans l’API locale · Sources officielles</p>
        </div>
        <button className="button primary" disabled={active || !project} onClick={() => void start({})}>
          <Search size={16} /> Rechercher des financements
        </button>
        {(status || active || pollError) && (
          <p className={styles.jobState} role="status">
            {reuse ? "Réévaluation · " : ""}{status ?? (active ? "Connexion à l’analyse…" : "")}
            {job?.errorCode && job.status === "FAILED" ? " · " + job.errorCode : ""}
            {!active && job?.diagnostics?.programs !== undefined && job.status !== "FAILED"
              ? " · " + job.diagnostics.programs + " programme(s) analysé(s)" : ""}
            {job?.attempts && job.attempts > 1 ? " · Tentative " + job.attempts : ""}
            {pollError && <span> {pollError}{runId && " Le suivi reprendra automatiquement."}</span>}
          </p>
        )}
      </section>
      {loadError && <p className="notice" role="alert">{loadError} <button className="button" onClick={() => setRevision((value) => value + 1)}>Réessayer</button></p>}
      {actionError && !selected && <p className="notice" role="alert">{actionError}</p>}
      {items && (
        <>
          <p className="results-count" aria-live="polite">
            {items.length} évaluation{items.length > 1 ? "s" : ""} officielle{items.length > 1 ? "s" : ""} enregistrée{items.length > 1 ? "s" : ""}
          </p>
          <div className="funding-list standalone-funding">
            {items.map((item) => {
              const site = officialLink(item.program.officialUrl);
              return (
                <article key={item.id} className={"funding-row cobalt-edge " + styles.result}>
                  <div className={styles.summary}>
                    <div className="muted">{item.program.organization ?? "Organisme non renseigné"}</div>
                    <h3>{item.program.name}</h3>
                    <FundingStatuses item={item} />
                    <p className="muted">Cycle {item.cycle ?? "non établi"} · Évalué le {fundingDate(item.evaluatedAt)}</p>
                    {item.archive?.scenario === "HYPOTHETICAL_ANSWERS" && <p className="muted">Réponses simulées pour la démonstration</p>}
                  </div>
                  <div className={styles.resultActions}>
                    {item.score !== null && <span className="compatibility"><strong>{item.score} %</strong><small>Compatibilité</small></span>}
                    <button className="button" onClick={() => { setActionError(""); setOpenCall(item.callId); }}
                      aria-label={"Détails de " + item.program.name}>Détails et preuves</button>
                    {site && <a className="source-button" href={site} target="_blank" rel="noreferrer">Source officielle <ExternalLink size={14} /></a>}
                  </div>
                </article>
              );
            })}
          </div>
          {!items.length && <p className="notice">Aucune évaluation officielle enregistrée pour ce projet.</p>}
        </>
      )}
      {!items && !loadError && <p role="status" className="notice">Chargement des évaluations enregistrées…</p>}
      {selected && <OfficialFundingDetail key={selected.callId} latest={selected} busy={active}
        progress={status} error={actionError || pollError ||
          (job?.status === "FAILED" ? status + (job.errorCode ? " · " + job.errorCode : "") : "")} onClose={() => setOpenCall(undefined)}
        onSubmit={(eligibilityProfile) => start({ reuseRunId: selected.runId, eligibilityProfile })} />}
    </>
  );
}
