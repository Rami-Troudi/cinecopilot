"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { Bell, ExternalLink, RefreshCw } from "lucide-react";
import {
  addSource,
  dueSources,
  recordRun,
  SOURCE_LIMIT,
  type CheckStatus,
  type CheckTrigger,
  type CollectionResult,
  type MonitoredSource,
} from "../lib/research-monitor.mjs";
import {
  getBrowserMonitor,
  getServerMonitor,
  subscribeToMonitor,
  updateMonitor,
  type MonitorState,
} from "../lib/research-monitor-storage";
import styles from "./research-monitor.module.css";

const statusLabels: Record<CheckStatus, string> = {
  baseline: "First collection",
  unchanged: "No change",
  changed: "Change detected",
  partial: "Partial collection",
  failed: "Collection failed",
};
const triggerLabels: Record<CheckTrigger, string> = {
  manual: "By hand",
  retry: "New attempt",
  automatic: "Automatic",
};
const dateFormat = new Intl.DateTimeFormat("fr-TN", {
  dateStyle: "short",
  timeStyle: "short",
});

function LocalTime({ value }: { value: string }) {
  return (
    <time dateTime={value} suppressHydrationWarning>
      {dateFormat.format(new Date(value))}
    </time>
  );
}

function SourceCard({
  source,
  busy,
  checkedUrl,
  onCheck,
  onRemove,
}: {
  source: MonitoredSource;
  busy: boolean;
  checkedUrl: string;
  onCheck: (trigger: CheckTrigger) => void;
  onRemove: () => void;
}) {
  const heading = useId();
  const latest = source.runs[0];
  const problem = latest?.status === "failed" || latest?.status === "partial";
  const alerts = source.runs.filter((run) => run.unread);

  return (
    <article className={styles.card} aria-labelledby={heading}>
      <div className={styles.sourceHeading}>
        <div>
          <h3 id={heading}>{source.label || new URL(source.url).hostname}</h3>
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className={styles.link}
          >
            {source.url} <ExternalLink aria-hidden size={13} />
          </a>
        </div>
        <span className={styles.status} data-state={latest?.status}>
          {latest ? statusLabels[latest.status] : "Never checked"}
        </span>
      </div>
      {latest && (
        <p className={styles.quiet}>
          Checked on <LocalTime value={latest.completedAt} />
        </p>
      )}
      {latest?.warnings.map((warning, index) => (
        <p key={index} className={styles.warning}>
          {warning}
        </p>
      ))}
      {alerts.map((run, index) => (
        <ul key={index} className={styles.changes}>
          {run.changes.map((change) => (
            <li key={change.url}>
              <span>
                {change.kind === "added" ? "New document" : "Document changed"}
              </span>
              <a
                className={styles.link}
                href={change.url}
                target="_blank"
                rel="noreferrer"
              >
                {change.title} <ExternalLink aria-hidden size={13} />
              </a>
              <LocalTime value={run.completedAt} />
            </li>
          ))}
        </ul>
      ))}
      {source.documents.length > 0 && (
        <details className={styles.details}>
          <summary>Documents found ({source.documents.length})</summary>
          <ul className={styles.documentList}>
            {source.documents.map((item) => (
              <li key={item.url}>
                <a
                  className={styles.link}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {item.title} <ExternalLink aria-hidden size={13} />
                </a>
                {item.excerpt && <p>{item.excerpt}</p>}
                <small title={item.checksum}>
                  Found on <LocalTime value={item.retrievedAt} /> · SHA-256{" "}
                  {item.checksum.slice(0, 12)}
                </small>
              </li>
            ))}
          </ul>
        </details>
      )}
      {source.runs.length > 0 && (
        <details className={styles.details}>
          <summary>Check history ({source.runs.length})</summary>
          <ol className={styles.history}>
            {source.runs.map((run, index) => (
              <li key={index}>
                <div className={styles.historyRow}>
                  <strong>{statusLabels[run.status]}</strong>
                  <LocalTime value={run.completedAt} />
                  <span>
                    {triggerLabels[run.trigger]} · {run.count}{" "}
                    {run.count > 1 ? "documents" : "document"}
                  </span>
                </div>
                {run.warnings.map((warning, warningIndex) => (
                  <p key={warningIndex}>{warning}</p>
                ))}
                {run.changes.map((change) => (
                  <p key={change.url}>
                    {change.kind === "added"
                      ? "New document"
                      : "Document changed"}{" "}
                    ·{" "}
                    <a
                      className={styles.link}
                      href={change.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {change.title}
                    </a>
                  </p>
                ))}
              </li>
            ))}
          </ol>
        </details>
      )}
      <div className={styles.actions}>
        <button
          className="button"
          type="button"
          disabled={busy}
          onClick={() => onCheck(problem ? "retry" : "manual")}
        >
          <RefreshCw aria-hidden size={15} />{" "}
          {checkedUrl === source.url
            ? "Checking…"
            : problem
              ? "Try again"
              : "Check"}
        </button>
        <button
          className={styles.remove}
          type="button"
          disabled={checkedUrl === source.url}
          onClick={onRemove}
        >
          Stop following
        </button>
      </div>
    </article>
  );
}

export function ResearchMonitor() {
  const monitor = useSyncExternalStore(
    subscribeToMonitor,
    getBrowserMonitor,
    getServerMonitor,
  );
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [formError, setFormError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [checkedUrl, setCheckedUrl] = useState("");
  const busy = Boolean(checkedUrl);
  const active = useRef<AbortController | null>(null);

  const save = useCallback(
    (update: (current: MonitorState) => MonitorState) => {
      setStorageError(!updateMonitor(update));
    },
    [],
  );

  const verify = useCallback(
    async (sources: MonitoredSource[], trigger: CheckTrigger) => {
      if (active.current || !sources.length) return;
      const controller = new AbortController();
      active.current = controller;
      try {
        for (const source of sources) {
          if (controller.signal.aborted) break;
          if (trigger === "automatic" && document.visibilityState !== "visible")
            break;
          if (
            !getBrowserMonitor().sources.some(({ url }) => url === source.url)
          )
            continue;
          setCheckedUrl(source.url);
          let result: CollectionResult;
          try {
            const response = await fetch("/api/source-monitor", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ url: source.url }),
              signal: controller.signal,
            });
            const data = await response.json();
            if (!response.ok)
              throw new Error(data.error || "Check not available.");
            result = data;
          } catch (error) {
            result = {
              pages: [],
              warnings: [
                error instanceof Error ? error.message : "Check not available.",
              ],
            };
          }
          if (controller.signal.aborted) break;
          const completedAt = new Date().toISOString();
          save((current) => ({
            ...current,
            sources: current.sources.map((entry) =>
              entry.url === source.url
                ? recordRun(entry, result, completedAt, trigger)
                : entry,
            ),
          }));
        }
      } finally {
        if (active.current === controller) {
          active.current = null;
          if (!controller.signal.aborted) setCheckedUrl("");
        }
      }
    },
    [save],
  );

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!monitor.minutes) return;
    const checkDue = () => {
      if (document.visibilityState === "visible") {
        const { sources, minutes } = getBrowserMonitor();
        void verify(dueSources(sources, minutes, Date.now()), "automatic");
      }
    };
    const timer = window.setInterval(checkDue, 30_000);
    document.addEventListener("visibilitychange", checkDue);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkDue);
    };
  }, [monitor.minutes, verify]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    try {
      save((current) => ({
        ...current,
        sources: addSource(current.sources, url, name),
      }));
      setUrl("");
      setName("");
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "The source could not be added.",
      );
    }
  }

  const newChanges = monitor.sources.reduce(
    (total, source) =>
      total +
      source.runs.reduce(
        (count, run) => count + (run.unread ? run.changes.length : 0),
        0,
      ),
    0,
  );

  return (
    <div className="page-content">
      <header className="page-heading">
        <div>
          <h2>Source monitoring</h2>
          <p>Follow official pages and spot new documents or changed rules.</p>
        </div>
      </header>
      <div className={styles.setup}>
        <section className={styles.card} aria-labelledby="monitor-add">
          <h3 id="monitor-add">Add a source</h3>
          <form className={styles.form} onSubmit={submit}>
            <label>
              Source name <small>(optional)</small>
              <input
                value={name}
                maxLength={100}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              Public URL
              <input
                type="url"
                value={url}
                maxLength={2048}
                placeholder="https://festival.fr/appel"
                required
                onChange={(event) => setUrl(event.target.value)}
              />
            </label>
            <button
              className="button primary"
              type="submit"
              disabled={monitor.sources.length >= SOURCE_LIMIT}
            >
              Follow the source
            </button>
            {formError && <p role="alert">{formError}</p>}
            {monitor.sources.length >= SOURCE_LIMIT && (
              <p>Limit of {SOURCE_LIMIT} sources reached.</p>
            )}
          </form>
        </section>
        <section className={styles.card} aria-labelledby="monitor-cadence">
          <h3 id="monitor-cadence">Automatic checks</h3>
          <label className={styles.cadence}>
            Frequency
            <select
              value={monitor.minutes}
              onChange={(event) =>
                save((current) => ({
                  ...current,
                  minutes: Number(event.target.value),
                }))
              }
            >
              <option value={0}>Off</option>
              <option value={15}>Every 15 minutes</option>
              <option value={60}>Every hour</option>
              <option value={1440}>Every day</option>
            </select>
          </label>
          <p className={styles.quiet}>
            Automatic checks run while this page is open and visible. Alerts and
            history are kept in this browser.
          </p>
        </section>
      </div>
      {storageError && (
        <p role="alert" className="notice">
          The browser could not save the monitoring data. Changes may be lost
          when you reload.
        </p>
      )}
      {newChanges > 0 && (
        <div className={styles.alertBar}>
          <p role="status">
            <Bell aria-hidden size={18} /> {newChanges}{" "}
            {newChanges === 1 ? "change to review" : "changes to review"}
          </p>
          <button
            className="button"
            type="button"
            onClick={() =>
              save((state) => ({
                ...state,
                sources: state.sources.map((source) => ({
                  ...source,
                  runs: source.runs.map((run) => ({ ...run, unread: false })),
                })),
              }))
            }
          >
            Mark the alerts as read
          </button>
        </div>
      )}
      <section aria-labelledby="monitor-sources" className={styles.sources}>
        <header className={styles.sourceHeading}>
          <div>
            <h3 id="monitor-sources">
              Followed sources ({monitor.sources.length})
            </h3>
            <p className={styles.quiet}>
              Each check compares up to three documents of the site by their
              SHA-256 fingerprint.
            </p>
          </div>
          <button
            className="button"
            type="button"
            disabled={busy || !monitor.sources.length}
            onClick={() => void verify(monitor.sources, "manual")}
          >
            <RefreshCw aria-hidden size={15} /> Check every source
          </button>
        </header>
        {!monitor.sources.length && (
          <p className={styles.empty}>
            Add the URL of a call for projects, a festival or a set of rules to
            begin.
          </p>
        )}
        {monitor.sources.map((source) => (
          <SourceCard
            key={source.url}
            source={source}
            busy={busy}
            checkedUrl={checkedUrl}
            onCheck={(trigger) => void verify([source], trigger)}
            onRemove={() =>
              save((current) => ({
                ...current,
                sources: current.sources.filter(
                  (entry) => entry.url !== source.url,
                ),
              }))
            }
          />
        ))}
      </section>
    </div>
  );
}
