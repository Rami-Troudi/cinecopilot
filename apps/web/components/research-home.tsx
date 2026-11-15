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
    title: "Lieux",
    icon: MapPin,
    example: "Trouve des villages troglodytes pour un tournage en Tunisie.",
  },
  {
    id: "funding",
    title: "Financements",
    icon: Coins,
    example:
      "Cherche des fonds pour un documentaire tunisien en développement.",
  },
  {
    id: "festivals",
    title: "Festivals et diffusion",
    icon: Film,
    example: "Cherche des festivals et des marchés pour un court documentaire.",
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
        throw new Error(result.error || "Recherche indisponible.");
      if (!operation.signal.aborted) setData(result);
    } catch (err) {
      if (!operation.signal.aborted)
        setError(
          err instanceof Error ? err.message : "Recherche indisponible.",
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
        <Link href="/" className="research-brand" aria-label="Agora · Accueil">
          <img src="/assets/logo.svg" alt="" width="43" height="43" /> Agora
        </Link>
        <Link href="/espace" className="research-workspace">
          Espace de travail <ArrowUpRight size={15} />
        </Link>
      </header>
      <section className="research-main">
        <h1>Que cherchez-vous pour votre film&nbsp;?</h1>
        <p>
          Décrivez votre besoin. Agora consulte les sources publiques et vous
          ramène les liens et les extraits utiles.
        </p>
        <form onSubmit={submit} className="research-form">
          <div
            className="research-categories"
            role="group"
            aria-label="Type de recherche"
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
          <label htmlFor="research-command">Votre demande</label>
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
            <small>
              Les mots-clés servent à interroger des sources publiques.
            </small>
            {loading ? (
              <button
                type="button"
                className="research-cancel"
                onClick={() => {
                  request.current?.abort();
                  setLoading(false);
                }}
              >
                Annuler
              </button>
            ) : (
              <button
                type="submit"
                className="research-submit"
                disabled={!ready || command.trim().length < 3}
              >
                <Search size={18} aria-hidden="true" /> Lancer la recherche
              </button>
            )}
          </div>
        </form>
        {loading && (
          <p className="research-status" role="status">
            Recherche et lecture des sources en cours…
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
                ? `${data.results.length} résultat${data.results.length > 1 ? "s" : ""}`
                : "Aucun résultat pour cette demande"}
            </h2>
            {!!data.warnings.length && (
              <details className="research-coverage">
                <summary>Couverture de cette recherche</summary>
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
                      ? "Page consultée"
                      : item.kind === "place"
                        ? "Lieu indexé"
                        : "Résultat indexé"}
                    {item.checkedAt &&
                      " · " +
                        new Intl.DateTimeFormat("fr-FR", {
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
                    Ouvrir la source <ArrowUpRight size={15} />
                  </a>
                  {item.coordinates && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${item.coordinates.latitude}&mlon=${item.coordinates.longitude}#map=14/${item.coordinates.latitude}/${item.coordinates.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Voir sur la carte <ArrowUpRight size={15} />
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
