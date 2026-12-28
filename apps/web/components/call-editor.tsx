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
      if (!response.ok)
        throw new Error(data.error || "Collection not available.");
      if (!request.signal.aborted) setCollection(data);
    } catch (error) {
      if (!request.signal.aborted) {
        setCollectionError(
          error instanceof Error ? error.message : "Collection not available.",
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
        "Enter the name, the excerpt, an HTTP(S) URL and a valid check date.",
      );
      return;
    }
    if (minDuration && maxDuration && minDuration > maxDuration) {
      setError(
        "The maximum running time must be at least the minimum running time.",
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
          ? "World premiere required"
          : "See the rules for the premiere conditions",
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
        item ? "Edit the call" : festival ? "Add a festival" : "Add funding"
      }
      onClose={onClose}
    >
      <form className="catalog-editor" onSubmit={submit}>
        <div className="form-grid">
          <label className="span-two">
            Name of the call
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
                Organisation
                <input
                  name="organization"
                  required
                  maxLength={160}
                  defaultValue={props.item?.organization}
                />
              </label>
              <label>
                Maximum amount (€)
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
              Category
              <input
                name="category"
                maxLength={80}
                defaultValue={props.item?.type}
              />
            </label>
          )}
          <label>
            Country of the organisation
            <input name="country" maxLength={80} defaultValue={item?.country} />
          </label>
          <label>
            Deadline
            <input
              name="deadline"
              type="date"
              required
              defaultValue={item?.deadline}
            />
          </label>
          <label>
            Required stage
            <select name="stage" defaultValue={item?.rules?.stage ?? ""}>
              <option value="">Any stage</option>
              {stages.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Required format
            <select name="format" defaultValue={item?.rules?.format ?? ""}>
              <option value="">Any format</option>
              {formats.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            Eligible country
            <input
              name="eligibleCountry"
              maxLength={80}
              defaultValue={item?.rules?.country}
            />
          </label>
          {festival && (
            <>
              <label>
                Minimum running time (min)
                <input
                  type="number"
                  name="minDuration"
                  min="1"
                  max="999"
                  defaultValue={item?.rules?.minDuration}
                />
              </label>
              <label>
                Maximum running time (min)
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
                World premiere required
              </label>
            </>
          )}
          <SourceDiscovery kind={kind} onPick={changeSource} />
          <label className="span-two">
            Source URL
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
              Collect the source
            </button>
            {collecting && <p role="status">Reading public pages…</p>}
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
                      Use this excerpt
                    </button>
                  </article>
                ))}
                {!collection.pages.length && (
                  <p>No excerpt available. You can enter it by hand.</p>
                )}
                {collection.warnings.map((warning, index) => (
                  <small key={index}>{warning}</small>
                ))}
              </div>
            )}
          </div>
          <label>
            Date checked
            <input
              name="checkedOn"
              type="date"
              required
              max={localDate()}
              defaultValue={item?.source?.checkedOn ?? localDate()}
            />
          </label>
          <label className="span-two">
            Excerpt from the rules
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
            {festival ? "Notes" : "Other documents and conditions"}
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
            Save the call
          </button>
          {item && (
            <button
              className="button"
              type="button"
              onClick={() => setConfirmRemove(true)}
            >
              Delete
            </button>
          )}
        </div>
        {confirmRemove && item && (
          <div className="notice">
            <p>Delete this call and its tracking in your projects?</p>
            <button
              className="button"
              type="button"
              onClick={() => {
                removeRecord(kind, item.id);
                onClose();
              }}
            >
              Confirm deletion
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
        <dt>Checked by hand</dt>
        <dd>{dateLabel(source.checkedOn)}</dd>
        <dt>Excerpt from the rules</dt>
        <dd>{source.excerpt}</dd>
        {source.retrievedAt && (
          <>
            <dt>Collected on</dt>
            <dd>{dateLabel(source.retrievedAt.slice(0, 10))}</dd>
            <dt>SHA-256 fingerprint</dt>
            <dd>{source.checksum}</dd>
          </>
        )}
      </dl>
      <a className="button" href={source.url} target="_blank" rel="noreferrer">
        Open the rules <ExternalLink size={16} />
      </a>
    </>
  );
}

export function CallTracking({ id }: { id: string }) {
  const { work, setTracking } = useWorkspace();
  return (
    <label className="catalog-status">
      Application tracking
      <select
        value={work.tracking[id] ?? "To prepare"}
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
