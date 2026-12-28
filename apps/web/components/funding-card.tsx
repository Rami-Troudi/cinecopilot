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
          aria-label={"Details of " + item.short}
        >
          <span className="organization-mark" aria-hidden="true">
            {item.short.slice(0, 2).toUpperCase()}
          </span>
          <span>
            <strong>{item.organization}</strong>
            <small>
              {item.short === "CNCI" ? "CNCI · Tunisia" : item.country}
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
              ? "Up to " + money(item.amount)
              : "Amount to look up"}
          </span>
          <span>
            <UserRound size={14} />
            {item.stage}
          </span>
          <span>
            <CalendarDays size={14} />
            Deadline: {dateLabel(item.deadline)}
          </span>
        </button>
        <div className="compatibility">
          <strong className="rule-result" data-result={match.label}>
            {match.label}
          </strong>
          <small>{item.source ? "Criteria entered" : "Example"}</small>
        </div>
        <button
          className={"icon-button favorite " + (saved ? "is-saved" : "")}
          aria-pressed={saved}
          aria-label={
            (saved ? "Remove " : "Add ") +
            item.short +
            (saved ? " from favourites" : " to favourites")
          }
          onClick={() => toggle("favorites", item.id)}
        >
          <Bookmark size={20} fill={saved ? "currentColor" : "none"} />
        </button>
        <button className="source-button" onClick={() => setSource(true)}>
          View the source <ExternalLink size={14} />
        </button>
      </article>
      {details && (
        <Modal title={item.name} onClose={() => setDetails(false)}>
          {!item.source && (
            <p className="demo-label">Example · illustrative rules</p>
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
          <h3>Criteria and documents to check</h3>
          <ul>
            {item.criteria.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <p>Deadline: {dateLabel(item.deadline)}.</p>
          <button
            className="button"
            onClick={() => {
              setDetails(false);
              setSource(true);
            }}
          >
            <Info size={16} />
            Sources and evidence
          </button>
          <button
            className="button"
            onClick={() => {
              setDetails(false);
              setApplication(true);
            }}
          >
            Prepare a file
          </button>
          {item.source && (
            <button
              className="button"
              onClick={() => {
                setDetails(false);
                setEditing(true);
              }}
            >
              Edit the call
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
        <Modal title="Source and origin" onClose={() => setSource(false)}>
          {item.source ? (
            <SourceDetails source={item.source} />
          ) : (
            <>
              <p className="demo-label">
                Fictional example: no verified evidence
              </p>
              <h3>{item.organization}</h3>
              <p>
                This programme, its amount and its date only illustrate the
                interface. Do not use them to decide on a real application.
              </p>
              <dl className="provenance">
                <dt>Programme source</dt>
                <dd>Not entered (demonstration)</dd>
                <dt>Last check</dt>
                <dd>None</dd>
                <dt>Evidence excerpt</dt>
                <dd>Not available</dd>
                <dt>Confidence</dt>
                <dd>Not assessed</dd>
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
                  Organisation website <ArrowUpRight size={16} />
                </a>
              )}
              <small className="muted">
                The organisation's website does not confirm the fictional
                information shown here.
              </small>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
