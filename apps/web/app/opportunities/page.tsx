import Link from 'next/link';
import { AppShell } from '../../components/app-shell';
import { OpportunityCard } from '../../components/opportunity-card';
import { getOpportunities } from '../../lib/api';
import { ResearchAction } from '../../components/research-action';

export const dynamic = 'force-dynamic';

const validTypes = new Set(['FUNDING', 'FESTIVAL', 'MARKET', 'INDUSTRY_CONTACT']);

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const params = await searchParams;
  const type = params.type && validTypes.has(params.type) ? params.type : undefined;
  const allMatches = await getOpportunities();
  const typedMatches = type
    ? allMatches.filter((match) => match.opportunity.type === type)
    : allMatches;
  const query = params.q?.trim().toLowerCase() ?? '';
  const matches = query
    ? typedMatches.filter((match) => [
        match.opportunity.name,
        match.opportunity.organization,
        match.opportunity.country,
        match.opportunity.summary,
        ...match.opportunity.tags,
      ].some((value) => value?.toLowerCase().includes(query)))
    : typedMatches;
  const count = (candidate: string) => allMatches.filter((match) => match.opportunity.type === candidate).length;
  const best = matches[0]?.score ?? 0;
  const urgent = matches.filter((match) => {
    const deadline = match.opportunity.deadline ? new Date(match.opportunity.deadline).getTime() : 0;
    const remaining = deadline - Date.now();
    return deadline > 0 && remaining > 0 && remaining <= 30 * 24 * 60 * 60 * 1000;
  }).length;
  const filterHref = (next?: string) => {
    const target = new URLSearchParams();
    if (query) target.set('q', params.q ?? '');
    if (next) target.set('type', next);
    const suffix = target.toString();
    return `/opportunities${suffix ? `?${suffix}` : ''}`;
  };

  return (
    <AppShell>
      <div className="page">
        <div className="page-head">
          <div>
            <div className="head-meta">
              <span className="eyebrow">Intelligence projet</span>
              <span className="status-pill subtle">Données backend locales</span>
            </div>
            <h1>Opportunités</h1>
            <p>
              {query
                ? <>Résultats pour « <b>{params.q}</b> ».</>
                : 'Financements, festivals, marchés et partenaires classés pour le projet actif.'}
            </p>
          </div>
          <ResearchAction />
        </div>

        <section className="opportunity-summary">
          <div><b>{matches.length}</b><span>résultats affichés</span></div>
          <div><b>{matches.filter((match) => match.eligible).length}</b><span>éligibles sans réserve</span></div>
          <div><b>{urgent}</b><span>échéances sous 30 jours</span></div>
          <div><b>{best}%</b><span>meilleur match</span></div>
        </section>

        <div className="filter-row" aria-label="Filtrer les opportunités">
          <Link className={`chip ${!type ? 'active' : ''}`} href={filterHref()}>Toutes</Link>
          <Link className={`chip ${type === 'FUNDING' ? 'active' : ''}`} href={filterHref('FUNDING')}>Financements <span>{count('FUNDING')}</span></Link>
          <Link className={`chip ${type === 'FESTIVAL' ? 'active' : ''}`} href={filterHref('FESTIVAL')}>Festivals <span>{count('FESTIVAL')}</span></Link>
          <Link className={`chip ${type === 'MARKET' ? 'active' : ''}`} href={filterHref('MARKET')}>Marchés <span>{count('MARKET')}</span></Link>
          <Link className={`chip ${type === 'INDUSTRY_CONTACT' ? 'active' : ''}`} href={filterHref('INDUSTRY_CONTACT')}>Partenaires <span>{count('INDUSTRY_CONTACT')}</span></Link>
          {query && <Link className="chip clear" href={type ? filterHref(type).replace(/([?&])q=[^&]*&?/, '$1').replace(/[?&]$/, '') : '/opportunities'}>Effacer la recherche ×</Link>}
        </div>

        {matches.length ? (
          <div className="cards opportunity-grid">{matches.map((match) => <OpportunityCard key={match.opportunity.id} match={match} />)}</div>
        ) : (
          <div className="empty-state">Aucune opportunité ne correspond à ces critères.</div>
        )}
      </div>
    </AppShell>
  );
}
