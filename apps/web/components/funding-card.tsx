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
import { type Funding, money, dateLabel } from "../data/demo";
import { useDemo } from "./demo-provider";
import { Modal } from "./ui/modal";
export function FundingCard({ item }: { item: Funding }) {
  const { favorites, toggleFavorite } = useDemo(),
    [details, setDetails] = useState(false),
    [source, setSource] = useState(false);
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
            Jusqu’à {money(item.amount)}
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
          <strong>{item.score} %</strong>
          <small>Compatibilité</small>
        </div>
        <button
          className={"icon-button favorite " + (saved ? "is-saved" : "")}
          aria-pressed={saved}
          aria-label={
            (saved ? "Retirer " : "Ajouter ") +
            item.short +
            (saved ? " des favoris" : " aux favoris")
          }
          onClick={() => toggleFavorite(item.id)}
        >
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
        <button className="source-button" onClick={() => setSource(true)}>
          Voir la source <ExternalLink size={14} />
        </button>
      </article>
      {details && (
        <Modal title={item.name} onClose={() => setDetails(false)}>
          <p className="demo-label">Données de démonstration · non vérifiées</p>
          <h3>{item.organization}</h3>
          <div className="detail-stats">
            <span>{money(item.amount)}</span>
            <span>{item.score} % de compatibilité illustrative</span>
          </div>
          <p className="notice">
            {item.eligible
              ? "Critères illustratifs compatibles — éligibilité réelle à vérifier."
              : "Éligibilité à confirmer : le stade Production peut bloquer la candidature malgré le score."}
          </p>
          <h3>Critères et pièces à vérifier</h3>
          <ul>
            {item.criteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p>Échéance illustrative : {dateLabel(item.deadline)}.</p>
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
        </Modal>
      )}
      {source && (
        <Modal title="Source et provenance" onClose={() => setSource(false)}>
          <p className="demo-label">Exemple fictif — aucune preuve vérifiée</p>
          <h3>{item.organization}</h3>
          <p>
            Ce programme, son montant, sa date et son score servent à illustrer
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
        </Modal>
      )}
    </>
  );
}
