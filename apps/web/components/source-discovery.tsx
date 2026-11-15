"use client";

import { useEffect, useRef, useState } from "react";
import type { DiscoveryResult } from "@cine/intelligence/public-sources";

export function SourceDiscovery({
  kind,
  onPick,
}: {
  kind: "funding" | "festivals";
  onPick: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [terms, setTerms] = useState("");
  const [results, setResults] = useState<DiscoveryResult[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);

  async function search() {
    const controller = new AbortController();
    activeRequest.current?.abort();
    activeRequest.current = controller;
    setLoading(true);
    setError("");
    setResults(null);
    try {
      const response = await fetch("/api/source-discovery", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, terms: terms.trim() }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Recherche indisponible.");
      if (!controller.signal.aborted) setResults(data.results);
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          error instanceof Error ? error.message : "Recherche indisponible.",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <div className="span-two collection-controls">
      <button
        type="button"
        className="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Rechercher des sources
      </button>
      {open && (
        <>
          <label className="catalog-status">
            Mots-clés publics
            <input
              value={terms}
              maxLength={240}
              onChange={(event) => setTerms(event.target.value)}
            />
          </label>
          <small>La recherche envoie ces mots-clés à SearXNG.</small>
          <button
            type="button"
            className="button"
            disabled={loading || terms.trim().length < 3}
            onClick={search}
          >
            Lancer la recherche
          </button>
          {loading && <p role="status">Recherche en cours…</p>}
          {error && <p role="alert">{error}</p>}
          {results && (
            <div className="collection-preview">
              {results.map((result) => (
                <article key={result.url}>
                  <h3>{result.title}</h3>
                  <p>{result.excerpt}</p>
                  <small>{result.url}</small>
                  <button
                    type="button"
                    className="button"
                    aria-label={"Sélectionner " + result.title}
                    onClick={() => {
                      onPick(result.url);
                      setOpen(false);
                    }}
                  >
                    Sélectionner
                  </button>
                </article>
              ))}
              {!results.length && <p>Aucune source trouvée.</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
