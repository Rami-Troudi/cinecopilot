import { AppShell } from '../../components/app-shell';
import { getNetwork } from '../../lib/api';
import Link from 'next/link';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const people = await getNetwork();
  const countries = new Set(people.map((match) => match.opportunity.country).filter(Boolean));

  return (
    <AppShell>
      <div className="page">
        <div className="page-head">
          <div>
            <span className="eyebrow">Écosystème professionnel</span>
            <h1>Réseau</h1>
            <p>Partenaires publics classés selon leur pertinence pour le projet actif.</p>
          </div>
          <Link className="secondary" href="/opportunities?type=INDUSTRY_CONTACT">Explorer l’écosystème</Link>
        </div>

        <section className="network-overview">
          <div><b>{people.length}</b><span>partenaires potentiels</span></div>
          <div><b>{people.filter((match) => match.score >= 85).length}</b><span>forte compatibilité</span></div>
          <div><b>{countries.size}</b><span>zones couvertes</span></div>
        </section>

        <div className="network-list">
          {people.map((match) => {
            const n = match.opportunity.name;
            return (
              <article className="network-row" key={match.opportunity.id}>
                <div className="company-avatar">{n.split(' ').map((word) => word[0]).join('').slice(0, 2)}</div>
                <div className="grow">
                  <h3>{n}</h3>
                  <p>{match.opportunity.organization} · {match.opportunity.country}</p>
                  <div className="tag-row compact">{match.opportunity.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
                </div>
                <div className="match-reason">
                  <small>Pourquoi ce match</small>
                  <span>{match.reasons[0] ?? 'Compatibilité projet détectée'}</span>
                </div>
                <div className="network-score"><b>{match.score}%</b><small>match</small></div>
                <details className="network-profile">
                  <summary className="secondary">Voir le profil</summary>
                  <div className="network-profile-card">
                    <b>{match.opportunity.name}</b>
                    <p>{match.opportunity.summary}</p>
                    <span>{match.reasons.join(' · ')}</span>
                    {match.warnings.length > 0 && <small>À vérifier : {match.warnings.join(' · ')}</small>}
                  </div>
                </details>
              </article>
            );
          })}
          {!people.length && <div className="empty-state">Aucun partenaire trouvé pour le projet actif.</div>}
        </div>
      </div>
    </AppShell>
  );
}
