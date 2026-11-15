"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import {
  callLabels, eligibilityLabels, fundingApi, fundingDate, fundingError, officialLink,
  type Citation, type FundingEvaluation, type ProfileAnswers, type Question, type Rule,
} from "../lib/funding-api";
import { Modal } from "./ui/modal";
import styles from "./official-funding.module.css";

const ruleLabels: Record<string, string> = {
  "documentary-runtime": "Durée du documentaire",
  "documentary-format": "Format documentaire",
  "primary-tv-online": "Diffusion principale",
  "creative-documentary": "Documentaire de création",
  "production-activity": "Activité de production",
  "january-2027-post-production-required": "Stade de production",
  "observed-allowedFormats": "Formats mentionnés",
  "observed-legalEntityRequirement": "Statut juridique mentionné",
  "observed-runtimeMin": "Durée minimale mentionnée",
};
const ruleStatuses = { PASS: "Satisfaite", FAIL: "Non satisfaite", UNKNOWN: "À vérifier" };
const applicability = {
  APPLICABLE: "Applicable", NOT_APPLICABLE: "Hors périmètre",
  UNRESOLVED: "Périmètre à confirmer", UNVERIFIED: "Condition non vérifiée", CONFLICT: "Sources contradictoires",
};
const editionLabels = { CURRENT: "Applicable à la vérification", HISTORICAL: "Historique", UNKNOWN: "Applicabilité inconnue" };
const blockers: Record<string, string> = {
  MANDATORY_INVENTORY_INCOMPLETE: "La liste des conditions obligatoires reste incomplète.",
  SOURCE_EDITION_UNKNOWN: "L’édition applicable d’au moins une source reste à confirmer.",
  HISTORICAL_SOURCE: "Certaines sources sont historiques.",
  OFFICIAL_RULE_EVIDENCE_MISSING: "Certaines conditions n’ont pas de preuve officielle applicable.",
  PROJECT_DATA_MISSING: "Des informations sur le projet sont requises.",
  RULE_SCOPE_UNRESOLVED: "Le périmètre de certaines conditions reste à confirmer.",
  CONFLICTING_EDITION: "Les sources se contredisent sur l’édition.",
};
const values: Record<string, string> = {
  TV: "Télévision", ONLINE: "En ligne", THEATRICAL: "En salles", OTHER: "Autre",
  INDIVIDUAL: "Personne physique", PRODUCTION_COMPANY: "Société de production", NONPROFIT: "Organisme à but non lucratif",
  DOCUMENTARY: "Documentaire", DEVELOPMENT: "Développement", PRODUCTION: "Production", POST_PRODUCTION: "Post-production",
};

export function FundingStatuses({ item }: { item: FundingEvaluation }) {
  return (
    <div className={styles.statuses}>
      <span className="status">Appel · {callLabels[item.callStatus]}</span>
      <span className={item.eligibility === "ELIGIBLE" ? "status present" : "status"}>
        Éligibilité · {eligibilityLabels[item.eligibility]}
      </span>
    </div>
  );
}

function formatValue(value: unknown): string {
  if (value == null) return "Non renseigné";
  if (typeof value === "boolean") return value ? "Oui" : "Non";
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
      {citation.scopeContext && citation.scopeContext.excerpt !== citation.excerpt &&
        <blockquote className="muted">{citation.scopeContext.excerpt}</blockquote>}
      <figcaption>
        {link && <a href={link} target="_blank" rel="noreferrer">
          Source officielle{citation.page ? " · page " + citation.page : ""} <ExternalLink size={13} />
        </a>}
        {citation.section && <small>{citation.section}</small>}
        <small>Édition {edition.edition ?? "non établie"} · {editionLabels[edition.status]}
          {edition.cycle && " · Cycle " + edition.cycle}</small>
        <small>{citation.verifiedAt
          ? "Vérification le " + fundingDate(citation.verifiedAt)
          : "Date de vérification non renseignée · Collecte le " + fundingDate(citation.retrievedAt)}</small>
      </figcaption>
    </figure>
  );
}

function FundingRule({ rule }: { rule: Rule }) {
  const duration = rule.id === "documentary-runtime";
  return (
    <article className={styles.rule} data-rule={rule.id} data-status={rule.status}>
      <div className={styles.statuses}>
        <strong>{ruleLabels[rule.id] ?? "Condition d’éligibilité"}</strong>
        <span className={rule.status === "PASS" ? "status present" : "status"}>{ruleStatuses[rule.status]}</span>
      </div>
      <p>{rule.explanation}</p>
      <small className="muted">{applicability[rule.applicability]}</small>
      {(rule.expected !== undefined || rule.actual !== undefined) && <dl className="provenance">
        <dt>Projet</dt><dd>{formatValue(rule.actual)}{duration && typeof rule.actual === "number" && " min"}</dd>
        <dt>{duration ? "Minimum requis" : "Condition attendue"}</dt>
        <dd>{formatValue(rule.expected)}{duration && typeof rule.expected === "number" && " min"}</dd>
      </dl>}
      {rule.evidence.map((citation) => <Evidence key={citationKey(citation)} citation={citation} />)}
      {!rule.evidence.length && <small className="muted">Aucune citation de règle vérifiée pour cette condition.</small>}
    </article>
  );
}

function Questions({ questions, busy, onSubmit }: {
  questions: Question[];
  busy: boolean;
  onSubmit: (answers: ProfileAnswers) => Promise<boolean>;
}) {
  const [answers, setAnswers] = useState<ProfileAnswers>({});
  const canAnswer = questions.some((question) => question.profileField && question.type !== "PROJECT_FIELD");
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
      <h3>Questions sur le projet</h3>
      {canAnswer && <p>Les réponses servent à réévaluer les règles à partir des preuves enregistrées, si elles sont encore réutilisables.</p>}
      {questions.map((question) => {
        const field = question.profileField;
        if (!field || question.type === "PROJECT_FIELD") {
          return <p key={question.field}>{question.prompt} Cette information se renseigne dans le projet enregistré.</p>;
        }
        const value = String(answers[field] ?? "");
        return (
          <label key={question.field}>
            {question.prompt}
            {question.type === "COUNTRY_CODE" ? (
              <input className="search-field" value={value} placeholder="Code pays, ex. TN" maxLength={2} pattern="[a-zA-Z]{2}"
                disabled={busy} onChange={(event) => answer(question, event.target.value.toUpperCase())} />
            ) : (
              <select disabled={busy} value={value} onChange={(event) => answer(question, event.target.value)}>
                <option value="">Non renseigné</option>
                {question.type === "BOOLEAN" ?
                  <><option value="true">Oui</option><option value="false">Non</option></> :
                  question.options?.map((option) => <option key={option} value={option}>{formatValue(option)}</option>)}
              </select>
            )}
          </label>
        );
      })}
      {canAnswer && <button className="button primary" disabled={busy || !Object.keys(answers).length}>Réévaluer avec ces réponses</button>}
    </form>
  );
}

export function OfficialFundingDetail({ latest, busy, progress, error, onClose, onSubmit }: {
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
    fundingApi.detail(id, controller.signal).then((value) => {
      if (!controller.signal.aborted) {
        setDetail(value);
        setDetailError("");
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setDetailError(fundingError(error));
    });
    return () => controller.abort();
  }, [id, revision]);

  useEffect(() => {
    const controller = new AbortController();
    fundingApi.history(latest.callId, controller.signal).then((value) => {
      if (!controller.signal.aborted) {
        setHistory(value.filter((item) => !item.demo && item.program.sourceQuality === "OFFICIAL"));
        setHistoryError("");
      }
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setHistoryError(fundingError(error));
    });
    return () => controller.abort();
  }, [latest.callId, latest.id, revision]);

  const item = detail?.id === id ? detail : undefined;
  const ruleEvidence = new Set(item?.rules.flatMap((rule) => rule.evidence.map(citationKey)));
  const otherEvidence = new Map(Object.values(item?.evidence ?? {}).flat().map((citation) => [citationKey(citation), citation]));
  return (
    <Modal title={latest.program.name} onClose={onClose}>
      <p className="muted">{latest.program.organization}</p>
      <label className={styles.history}>
        Historique des évaluations
        <select value={previousId} onChange={(event) => {
          setPreviousId(event.target.value);
          setDetailError("");
        }} disabled={busy || !history}>
          <option value="">Dernière évaluation</option>
          {history?.filter((entry) => entry.id !== latest.id).map((entry) =>
            <option key={entry.id} value={entry.id}>{fundingDate(entry.evaluatedAt)} · {eligibilityLabels[entry.eligibility]}</option>)}
        </select>
      </label>
      {(detailError || historyError) && <p className="notice" role="alert">{detailError || historyError}{" "}
        <button className="button" onClick={() => setRevision((value) => value + 1)}>Réessayer</button></p>}
      {item ? (
        <>
          <FundingStatuses item={item} />
          <p>{item.explanation}</p>
          {item.archive?.scenario === "HYPOTHETICAL_ANSWERS" &&
            <p className="notice">Réponses simulées pour la démonstration · Capture du {fundingDate(item.archive.capturedAt)}</p>}
          <small className="muted">Évaluation enregistrée le {fundingDate(item.evaluatedAt)} · Cycle {item.cycle ?? "non établi"}</small>
          {item.reviewBlockers?.length ? <>
            <h3>Points à vérifier</h3>
            <ul>{item.reviewBlockers.map((code) => <li key={code}>{blockers[code] ?? code}</li>)}</ul>
          </> : null}
          {item.questions?.length && !previousId ?
            <Questions key={item.id} questions={item.questions} busy={busy} onSubmit={onSubmit} /> : null}
          {error && <p className="notice" role="alert">{error}</p>}
          {busy && <p role="status">{progress ?? "Mise en file d’attente…"}</p>}
          <h3>Conditions et preuves</h3>
          {item.rules.map((rule) => <FundingRule key={rule.id} rule={rule} />)}
          {!item.rules.length && <p>Aucune condition officielle exploitable n’a été enregistrée.</p>}
          {[...otherEvidence.keys()].some((key) => !ruleEvidence.has(key)) &&
            <details className={styles.otherEvidence}>
              <summary>Autres extraits collectés</summary>
              <p>Ces passages accompagnent le dossier. Leur pertinence pour le verdict dépend de l’édition et de la règle applicable.</p>
              {[...otherEvidence.entries()].filter(([key]) => !ruleEvidence.has(key)).map(([key, citation]) =>
                <Evidence key={key} citation={citation} />)}
            </details>}
        </>
      ) : !detailError && <p role="status">Chargement des preuves…</p>}
    </Modal>
  );
}
