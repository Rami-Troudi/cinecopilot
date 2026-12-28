"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Coins, Film, MapPin, Search } from "lucide-react";
import type {
  ResearchMode,
  ResearchResponse,
} from "@cine/intelligence/research-command";

const categories = [
  {
    id: "locations",
    title: "Locations",
    icon: MapPin,
    example: "Find troglodyte villages for a shoot in Tunisia.",
  },
  {
    id: "funding",
    title: "Funding",
    icon: Coins,
    example: "Look for funds for a Tunisian documentary in development.",
  },
  {
    id: "festivals",
    title: "Festivals and distribution",
    icon: Film,
    example: "Look for festivals and markets for a short documentary.",
  },
] as const;

export function ResearchHome() {
  const [mode, setMode] = useState<ResearchMode>();
  const [command, setCommand] = useState("");
  const [data, setData] = useState<ResearchResponse>();
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    setReady(true);
    return () => request.current?.abort();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (command.trim().length < 3 || loading) return;
    const operation = new AbortController();
    request.current = operation;
    setData(undefined);
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ command: command.trim(), mode }),
        signal: operation.signal,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Search is not available.");
      if (!operation.signal.aborted) setData(result);
    } catch (err) {
      if (!operation.signal.aborted)
        setError(
          err instanceof Error ? err.message : "Search is not available.",
        );
    } finally {
      if (!operation.signal.aborted) setLoading(false);
    }
  }
  const example =
    categories.find((category) => category.id === mode)?.example ??
    categories[0].example;

  return (
    <div className="research-home">
      <header className="research-header">
        <Link href="/" className="research-brand" aria-label="Agora · Home">
          <img src="/assets/logo.svg" alt="" width="43" height="43" /> Agora
        </Link>
        <Link href="/espace" className="research-workspace">
          Workspace <ArrowUpRight size={15} />
        </Link>
      </header>
      <section className="research-main">
        <h1>What does your film need?</h1>
        <p>
          Describe what you need. Agora reads public sources and brings back the
          useful links and excerpts.
        </p>
        <form onSubmit={submit} className="research-form">
          <div
            className="research-categories"
            role="group"
            aria-label="Type of search"
          >
            {categories.map(({ id, title, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                disabled={!ready}
                onClick={() => setMode(id)}
              >
                <Icon size={18} aria-hidden="true" />
                {title}
              </button>
            ))}
          </div>
          <label htmlFor="research-command">Your request</label>
          <textarea
            id="research-command"
            disabled={!ready}
            rows={3}
            maxLength={240}
            required
            minLength={3}
            value={command}
            placeholder={example}
            onChange={(event) => setCommand(event.target.value)}
          />
          <div className="research-form-actions">
            <small>The keywords are used to query public sources.</small>
            {loading ? (
              <button
                type="button"
                className="research-cancel"
                onClick={() => {
                  request.current?.abort();
                  setLoading(false);
                }}
              >
                Cancel
              </button>
            ) : (
              <button
                type="submit"
                className="research-submit"
                disabled={!ready || command.trim().length < 3}
              >
                <Search size={18} aria-hidden="true" /> Start the search
              </button>
            )}
          </div>
        </form>
        {loading && (
          <p className="research-status" role="status">
            Searching and reading the sources…
          </p>
        )}
        {error && (
          <p className="research-error" role="alert">
            {error}
          </p>
        )}
        {data && (
          <section
            className="research-results"
            aria-labelledby="research-results-title"
          >
            <h2 id="research-results-title">
              {data.results.length
                ? `${data.results.length} result${data.results.length === 1 ? "" : "s"}`
                : "No result for this request"}
            </h2>
            {!!data.warnings.length && (
              <details className="research-coverage">
                <summary>Coverage of this search</summary>
                <ul>
                  {data.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </details>
            )}
            {data.results.map((item) => (
              <article key={item.url} className="research-result">
                <div className="research-source">
                  <span>{item.source}</span>
                  <span>
                    {item.kind === "document"
                      ? "Page read"
                      : item.kind === "place"
                        ? "Indexed place"
                        : "Indexed result"}
                    {item.checkedAt &&
                      " · " +
                        new Intl.DateTimeFormat("en-GB", {
                          dateStyle: "medium",
                          timeZone: "UTC",
                        }).format(new Date(item.checkedAt))}
                    {item.page && " · page " + item.page}
                  </span>
                </div>
                <h3>{item.title}</h3>
                {item.excerpt && <p>{item.excerpt}</p>}
                <div className="research-result-links">
                  <a
                    href={
                      item.page ? item.url + "#page=" + item.page : item.url
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open the source <ArrowUpRight size={15} />
                  </a>
                  {item.coordinates && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${item.coordinates.latitude}&mlon=${item.coordinates.longitude}#map=14/${item.coordinates.latitude}/${item.coordinates.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View on the map <ArrowUpRight size={15} />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}
      </section>
    </div>
  );
}
