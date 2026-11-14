'use client';

import { useState } from 'react';
import { runResearch } from '../lib/api';

const kinds = [
  ['FUNDING', 'Financements'],
  ['FESTIVAL', 'Festivals'],
  ['MARKET', 'Marchés & labs'],
  ['INDUSTRY_CONTACT', 'Partenaires'],
  ['LOCATION', 'Lieux'],
] as const;

export function ResearchAction() {
  const [kind, setKind] = useState('FUNDING');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof runResearch>> | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setLoading(true);
    setError(null);
    try {
      setResult(await runResearch(kind));
    } catch {
      setError('Le service de recherche est indisponible.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="research-action">
      <div className="research-controls">
        <select aria-label="Type de recherche" value={kind} onChange={(event) => setKind(event.target.value)}>
          {kinds.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button className="primary" onClick={run} disabled={loading}>{loading ? 'Recherche…' : 'Lancer une recherche'}</button>
      </div>
      {(result || error) && (
        <div className="research-popover" role="status">
          <div className="research-popover-head">
            <b>{result?.providerAvailable ? 'Résultats web' : 'Recherche locale indisponible'}</b>
            <button onClick={() => { setResult(null); setError(null); }} aria-label="Fermer">×</button>
          </div>
          {error && <p>{error}</p>}
          {result && !result.providerAvailable && (
            <p>SearXNG n’est pas démarré sur cette machine. Le backend reste opérationnel et aucune donnée n’a été inventée.</p>
          )}
          {result?.results.slice(0, 5).map((item) => (
            <a key={item.url} href={item.url} target="_blank" rel="noreferrer">
              <b>{item.title || item.url}</b>
              <span>{item.content || item.url}</span>
            </a>
          ))}
          {result && result.results.length === 0 && result.providerAvailable && <p>Aucun résultat trouvé.</p>}
        </div>
      )}
    </div>
  );
}
