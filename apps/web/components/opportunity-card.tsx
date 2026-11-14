import type { OpportunityMatch } from '@cine/contracts';
import { Icon } from './icons';

const labels = {
  FUNDING: 'Financement',
  FESTIVAL: 'Festival',
  MARKET: 'Marché',
  LOCATION: 'Lieu',
  INDUSTRY_CONTACT: 'Partenaire',
} as const;

export function OpportunityCard({ match }: { match: OpportunityMatch }) {
  const evidence = match.opportunity.evidence[0];
  const deadline = match.opportunity.deadline
    ? new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(match.opportunity.deadline))
    : null;

  return (
    <article className="opportunity-card">
      <div className="card-top">
        <span className={`type-badge ${match.opportunity.type.toLowerCase()}`}>{labels[match.opportunity.type]}</span>
        <div className="score-block"><span>Match</span><b>{match.score}%</b></div>
      </div>
      <h3>{match.opportunity.name}</h3>
      <p className="muted">{match.opportunity.organization} · {match.opportunity.country}</p>
      {deadline && <div className="deadline-line">Échéance · <b>{deadline}</b></div>}
      <p>{match.opportunity.summary}</p>
      <div className="reason-list">
        {match.reasons.slice(0, 2).map((x) => <span key={x}>✓ {x}</span>)}
      </div>
      {match.warnings[0] && <div className="warning">À vérifier · {match.warnings[0]}</div>}
      <div className="source-row">
        <Icon name="source" />
        {evidence && !evidence.demo && evidence.sourceUrl && evidence.sourceUrl !== '#' && !evidence.sourceUrl.includes('example.invalid') ? (
          <a href={evidence.sourceUrl} target="_blank" rel="noreferrer">
            {evidence.sourceLabel ?? 'Source'} · confiance indicative {Math.round((evidence.confidence ?? 0) * 100)}%
          </a>
        ) : (
          <span>{evidence?.demo ? 'Donnée de démonstration' : evidence?.sourceLabel ?? 'Source non disponible'} · {evidence?.demo ? 'score indicatif' : 'confiance'} {Math.round((evidence?.confidence ?? 0) * 100)}%</span>
        )}
      </div>
    </article>
  );
}
