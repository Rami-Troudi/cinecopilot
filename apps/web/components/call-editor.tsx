"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { dateLabel } from "../data/demo";
import {
  formats,
  stages,
  localDate,
  trackingStatuses,
  type Festival,
  type FundingCall,
  type Source,
  type TrackingStatus,
} from "../lib/workspace";
import { useWorkspace } from "./workspace-provider";
import { Modal } from "./ui/modal";
import { SourceDiscovery } from "./source-discovery";
import type { CollectedPage } from "@cine/intelligence/public-sources";

type Props =
  | { kind: "funding"; item?: FundingCall; onClose: () => void }
  | { kind: "festivals"; item?: Festival; onClose: () => void };

export function CallEditor(props: Props) {
  const { kind, item, onClose } = props;
  const { saveRecord, removeRecord } = useWorkspace();
  const [error, setError] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const festival = kind === "festivals";
  const [title, setTitle] = useState(item?.name ?? "");
  const [sourceUrl, setSourceUrl] = useState(item?.source?.url ?? "");
  const [excerptText, setExcerpt] = useState(item?.source?.excerpt ?? "");
  const [selectedPage, setSelectedPage] = useState<CollectedPage | null>(null);
  const [collection, setCollection] = useState<{
    pages: CollectedPage[];
    warnings: string[];
  } | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [collectionError, setCollectionError] = useState("");
  const collectionRequest = useRef<AbortController | null>(null);
  useEffect(() => () => collectionRequest.current?.abort(), []);

  function changeSource(url: string) {
    collectionRequest.current?.abort();
    setCollecting(false);
    setCollection(null);
    setCollectionError("");
    setSourceUrl(url);
  }

  async function collect() {
    collectionRequest.current?.abort();
    const request = new AbortController();
    collectionRequest.current = request;
    setCollecting(true);
    setCollection(null);
    setCollectionError("");
    try {
      const response = await fetch("/api/source-collection", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: request.signal,
        body: JSON.stringify({ url: sourceUrl.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Collecte indisponible.");
      if (!request.signal.aborted) setCollection(data);
    } catch (error) {
      if (!request.signal.aborted) {
        setCollectionError(
          error instanceof Error ? error.message : "Collecte indisponible.",
        );
      }
    } finally {
      if (!request.signal.aborted) setCollecting(false);
    }
  }

  function applyExcerpt(page: CollectedPage) {
    setSourceUrl(page.url);
    setSelectedPage(page);
    setExcerpt(page.excerpt);
    setTitle((value) => (value.trim() ? value : page.title));
    setCollection(null);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const name = field("name");
    const organization = field("organization");
    const url = field("source");
    const checkedOn = field("checkedOn");
    const excerpt = field("excerpt");
    const minDuration = Number(field("minDuration")) || undefined;
    const maxDuration = Number(field("maxDuration")) || undefined;
    if (
      !name ||
      (!festival && !organization) ||
      !excerpt ||
      !/^https?:\/\//i.test(url) ||
      !checkedOn ||
      checkedOn > localDate()
    ) {
      setError(
        "Renseignez le nom, l’extrait, une URL HTTP(S) et une date de vérification valide.",
      );
      return;
    }
    if (minDuration && maxDuration && minDuration > maxDuration) {
      setError(
        "La durée maximale doit être supérieure ou égale à la durée minimale.",
      );
      return;
    }
    const worldPremiere = data.get("worldPremiere") === "on";
    const rules = {
      stage: field("stage"),
      format: field("format"),
      country: field("eligibleCountry"),
      minDuration,
      maxDuration,
      worldPremiere,
    };
    const shared = {
      id: item?.id ?? crypto.randomUUID(),
      name,
      country: field("country"),
      deadline: field("deadline"),
      rules,
      source: {
        url,
        checkedOn,
        excerpt,
        ...(selectedPage &&
        url === selectedPage.url &&
        selectedPage.excerpt.includes(excerpt)
          ? {
              retrievedAt: selectedPage.retrievedAt,
              checksum: selectedPage.checksum,
            }
          : item?.source?.url === url && item.source.excerpt === excerpt
            ? {
                retrievedAt: item.source.retrievedAt,
                checksum: item.source.checksum,
              }
            : {}),
      },
    };
    if (festival) {
      saveRecord("festivals", {
        ...shared,
        type: field("category"),
        description: field("notes"),
        premiere: worldPremiere
          ? "Première mondiale exigée"
          : "Consulter le règlement pour les conditions de première",
      });
    } else {
      saveRecord("funding", {
        ...shared,
        organization,
        short: organization,
        amount: Number(field("amount")),
        stage: rules.stage,
        criteria: field("notes")
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
      });
    }
    onClose();
  }
  return (
    <Modal
      title={
        item
          ? "Modifier l’appel"
          : festival
            ? "Ajouter un festival"
            : "Ajouter un financement"
      }
      onClose={onClose}
    >
      <form className="catalog-editor" onSubmit={submit}>
        <div className="form-grid">
          <label className="span-two">
            Nom de l’appel
            <input
              name="name"
              required
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          {props.kind === "funding" && (
            <>
              <label>
                Organisme
                <input
                  name="organization"
                  required
                  maxLength={160}
                  defaultValue={props.item?.organization}
                />
              </label>
              <label>
                Montant maximal (€)
                <input
                  name="amount"
                  type="number"
                  min="0"
                  max="2000000000"
                  defaultValue={props.item?.amount || ""}
                />
              </label>
            </>
          )}
          {props.kind === "festivals" && (
            <label>
              Catégorie
              <input
                name="category"
                maxLength={80}
                defaultValue={props.item?.type}
              />
            </label>
          )}
          <label>
            Pays de l’organisme
            <input name="country" maxLength={80} defaultValue={item?.country} />
          </label>
          <label>
            Échéance
            <input
              name="deadline"
              type="date"
              required
              defaultValue={item?.deadline}
            />
          </label>
          <label>
            Stade requis
            <select name="stage" defaultValue={item?.rules?.stage ?? ""}>
              <option value="">Tout stade</option>
              {stages.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Format requis
            <select name="format" defaultValue={item?.rules?.format ?? ""}>
              <option value="">Tout format</option>
              {formats.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Pays admissible
            <input
              name="eligibleCountry"
              maxLength={80}
              defaultValue={item?.rules?.country}
            />
          </label>
          {festival && (
            <>
              <label>
                Durée minimale (min)
                <input
                  type="number"
                  name="minDuration"
                  min="1"
                  max="999"
                  defaultValue={item?.rules?.minDuration}
                />
              </label>
              <label>
                Durée maximale (min)
                <input
                  type="number"
                  name="maxDuration"
                  min="1"
                  max="999"
                  defaultValue={item?.rules?.maxDuration}
                />
              </label>
              <label className="span-two checkbox-label">
                <input
                  type="checkbox"
                  name="worldPremiere"
                  defaultChecked={item?.rules?.worldPremiere}
                />{" "}
                Première mondiale exigée
              </label>
            </>
          )}
          <SourceDiscovery kind={kind} onPick={changeSource} />
          <label className="span-two">
            URL de la source
            <input
              name="source"
              type="url"
              required
              maxLength={2048}
              value={sourceUrl}
              onChange={(event) => changeSource(event.target.value)}
            />
          </label>
          <div className="span-two collection-controls">
            <button
              className="button"
              type="button"
              disabled={collecting || !/^https?:\/\//i.test(sourceUrl.trim())}
              onClick={collect}
            >
              Collecter la source
            </button>
            {collecting && <p role="status">Lecture des pages publiques…</p>}
            {collectionError && <p role="alert">{collectionError}</p>}
            {collection && (
              <div className="collection-preview">
                {collection.pages.map((page) => (
                  <article key={page.url}>
                    <h3>{page.title}</h3>
                    <p className="collection-excerpt">{page.excerpt}</p>
                    <button
                      className="button"
                      type="button"
                      onClick={() => applyExcerpt(page)}
                    >
                      Utiliser cet extrait
                    </button>
                  </article>
                ))}
                {!collection.pages.length && (
                  <p>
                    Aucun extrait disponible. Vous pouvez saisir l’extrait à la
                    main.
                  </p>
                )}
                {collection.warnings.map((warning, index) => (
                  <small key={index}>{warning}</small>
                ))}
              </div>
            )}
          </div>
          <label>
            Date de vérification
            <input
              name="checkedOn"
              type="date"
              required
              max={localDate()}
              defaultValue={item?.source?.checkedOn ?? localDate()}
            />
          </label>
          <label className="span-two">
            Extrait du règlement
            <textarea
              name="excerpt"
              required
              rows={3}
              maxLength={4000}
              value={excerptText}
              onChange={(event) => setExcerpt(event.target.value)}
            />
          </label>
          <label className="span-two">
            {festival ? "Notes" : "Pièces et conditions complémentaires"}
            <textarea
              name="notes"
              rows={3}
              maxLength={4000}
              defaultValue={
                props.kind === "festivals"
                  ? props.item?.description
                  : props.item?.criteria.join("\n")
              }
            />
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="form-footer">
          <button className="button primary" type="submit">
            Enregistrer l’appel
          </button>
          {item && (
            <button
              className="button"
              type="button"
              onClick={() => setConfirmRemove(true)}
            >
              Supprimer
            </button>
          )}
        </div>
        {confirmRemove && item && (
          <div className="notice">
            <p>Supprimer cet appel et son suivi dans vos projets ?</p>
            <button
              className="button"
              type="button"
              onClick={() => {
                removeRecord(kind, item.id);
                onClose();
              }}
            >
              Confirmer la suppression
            </button>
          </div>
        )}
      </form>
    </Modal>
  );
}

export function SourceDetails({ source }: { source: Source }) {
  return (
    <>
      <dl className="provenance">
        <dt>Vérification manuelle</dt>
        <dd>{dateLabel(source.checkedOn)}</dd>
        <dt>Extrait du règlement</dt>
        <dd>{source.excerpt}</dd>
        {source.retrievedAt && (
          <>
            <dt>Collecté le</dt>
            <dd>{dateLabel(source.retrievedAt.slice(0, 10))}</dd>
            <dt>Empreinte SHA-256</dt>
            <dd>{source.checksum}</dd>
          </>
        )}
      </dl>
      <a className="button" href={source.url} target="_blank" rel="noreferrer">
        Ouvrir le règlement <ExternalLink size={16} />
      </a>
    </>
  );
}

export function CallTracking({ id }: { id: string }) {
  const { work, setTracking } = useWorkspace();
  return (
    <label className="catalog-status">
      Suivi de la candidature
      <select
        value={work.tracking[id] ?? "À préparer"}
        onChange={(event) =>
          setTracking(id, event.target.value as TrackingStatus)
        }
      >
        {trackingStatuses.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </label>
  );
}
