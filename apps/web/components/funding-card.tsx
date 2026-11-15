"use client";
import { useState } from "react";
import {
  Bookmark,
  ExternalLink,
  Coins,
  UserRound,
  CalendarDays,
  ArrowUpRight,
  Info,
} from "lucide-react";
import { money, dateLabel } from "../data/demo";
import { matchCall, type FundingCall } from "../lib/workspace";
import { CallEditor, CallTracking, SourceDetails } from "./call-editor";
import { Application } from "./application";
import { useWorkspace } from "./workspace-provider";
import { Modal } from "./ui/modal";
export function FundingCard({ item }: { item: FundingCall }) {
  const { favorites, toggle, project } = useWorkspace(),
    [details, setDetails] = useState(false),
    [source, setSource] = useState(false),
    [editing, setEditing] = useState(false),
    [application, setApplication] = useState(false);
  const match = matchCall(item, project);
  const saved = favorites.includes(item.id);
  return (
    <>
      <article
        className={
          "funding-row " + (item.id === "cnci" ? "crimson-edge" : "cobalt-edge")
        }
      >
        <button
          className="organization"
          onClick={() => setDetails(true)}
          aria-label={"Détails de " + item.short}
        >
          {item.id === "cnci" ? (
            <span className="cnci-mark" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : (
            <span className="organization-mark">
              {item.id === "if" ? (
                <>
                  INSTITUT
                  <br />
                  FRANÇAIS
                </>
              ) : (
                item.short.slice(0, 2).toUpperCase()
              )}
            </span>
          )}
          <span>
            <strong>{item.organization}</strong>
            <small>
              {item.short === "CNCI" ? "CNCI · Tunisie" : item.country}
            </small>
          </span>
        </button>
        <button
          className="funding-description"
          onClick={() => setDetails(true)}
        >
          <strong>{item.name}</strong>
          <span>
            <Coins size={14} />
            {item.amount > 0
              ? "Jusqu’à " + money(item.amount)
              : "Montant à consulter"}
          </span>
          <span>
            <UserRound size={14} />
            {item.stage}
          </span>
          <span>
            <CalendarDays size={14} />
            Échéance : {dateLabel(item.deadline)}
          </span>
        </button>
        <div className="compatibility">
          <strong className="rule-result" data-result={match.label}>
            {match.label}
          </strong>
          <small>{item.source ? "Critères saisis" : "Exemple"}</small>
        </div>
        <button
          className={"icon-button favorite " + (saved ? "is-saved" : "")}
          aria-pressed={saved}
          aria-label={
            (saved ? "Retirer " : "Ajouter ") +
            item.short +
            (saved ? " des favoris" : " aux favoris")
          }
          onClick={() => toggle("favorites", item.id)}
        >
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
        <button className="source-button" onClick={() => setSource(true)}>
          Voir la source <ExternalLink size={14} />
        </button>
      </article>
      {details && (
        <Modal title={item.name} onClose={() => setDetails(false)}>
          {!item.source && (
            <p className="demo-label">Exemple · règles illustratives</p>
          )}
          <h3>{item.organization}</h3>
          <p className="notice">
            <strong>{match.label}</strong>
          </p>
          {[...match.failures, ...match.unknown, ...match.checks].map(
            (reason) => (
              <p key={reason}>{reason}</p>
            ),
          )}
          <CallTracking id={item.id} />
          <h3>Critères et pièces à vérifier</h3>
          <ul>
            {item.criteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p>Échéance : {dateLabel(item.deadline)}.</p>
          <button
            className="button"
            onClick={() => {
              setDetails(false);
              setSource(true);
            }}
          >
            <Info size={16} />
            Sources et preuves
          </button>
          <button
            className="button"
            onClick={() => {
              setDetails(false);
              setApplication(true);
            }}
          >
            Préparer un dossier
          </button>
          {item.source && (
            <button
              className="button"
              onClick={() => {
                setDetails(false);
                setEditing(true);
              }}
            >
              Modifier l’appel
            </button>
          )}
        </Modal>
      )}
      {editing && (
        <CallEditor
          kind="funding"
          item={item}
          onClose={() => setEditing(false)}
        />
      )}
      {application && (
        <Application
          callName={item.name}
          onClose={() => setApplication(false)}
        />
      )}
      {source && (
        <Modal title="Source et provenance" onClose={() => setSource(false)}>
          {item.source ? (
            <SourceDetails source={item.source} />
          ) : (
            <>
              <p className="demo-label">
                Exemple fictif — aucune preuve vérifiée
              </p>
              <h3>{item.organization}</h3>
              <p>
                Ce programme, son montant et sa date servent à illustrer
                l’interface. Ils ne doivent pas être utilisés pour décider d’une
                candidature réelle.
              </p>
              <dl className="provenance">
                <dt>Source du programme</dt>
                <dd>Non renseignée — démonstration</dd>
                <dt>Dernière vérification</dt>
                <dd>Aucune</dd>
                <dt>Extrait de preuve</dt>
                <dd>Non disponible</dd>
                <dt>Confiance</dt>
                <dd>Non évaluée</dd>
              </dl>
              {["cnci", "if"].includes(item.id) && (
                <a
                  className="button"
                  href={
                    item.id === "cnci"
                      ? "https://www.cnci.tn/"
                      : "https://www.institutfrancais.com/"
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Site de l’organisme <ArrowUpRight size={16} />
                </a>
              )}
              <small className="muted">
                Le site de l’organisme ne valide pas les informations fictives
                affichées ici.
              </small>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
