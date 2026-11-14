import Link from 'next/link';
import { AppShell } from '../components/app-shell';
import { OpportunityCard } from '../components/opportunity-card';
import { Icon } from '../components/icons';
import { getDashboard } from '../lib/api';
import { ProjectEditor } from '../components/project-editor';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const { project, priorityMatches, stats } = await getDashboard();
  const pct = Math.round(((project.financedEur ?? 0) / Math.max(project.budgetEur ?? 1, 1)) * 100);
  const top = priorityMatches[0];

  return (
    <AppShell>
      <div className="page dashboard-page">
        <div className="page-head project-head">
          <div>
            <div className="head-meta">
              <span className="eyebrow">Projet audiovisuel</span>
              <span className="status-pill">En développement</span>
            </div>
            <h1>{project.title}</h1>
            <p>{project.format === 'DOCUMENTARY' ? 'Documentaire' : project.format} · {project.runtimeMinutes ?? '—'} min · {project.country} · {project.languages.join(' / ')}</p>
          </div>
          <ProjectEditor project={project} />
        </div>

        <section className="hero-grid">
          <div className="next-action">
            <div className="card-kicker">
              <span className="eyebrow">Prochaine meilleure action</span>
              <span className="deadline-pill">{top ? `${top.score}% match` : 'À analyser'}</span>
            </div>
            <div className="action-row">
              <div className="action-icon"><Icon name="spark" /></div>
              <div>
                <h2>{top ? `Prioriser : ${top.opportunity.name}` : 'Aucune priorité disponible'}</h2>
                <p>{top?.warnings[0] ?? 'Le moteur analysera la prochaine action à partir des opportunités actives.'}</p>
              </div>
              <Link className="primary" href="/opportunities">Voir les opportunités <Icon name="arrow" /></Link>
            </div>
            {top && <div className="action-checks">{top.reasons.slice(0, 3).map((reason) => <span key={reason}>✓ {reason}</span>)}</div>}
          </div>

          <div className="funding-card">
            <div className="card-kicker"><span className="eyebrow">Plan de financement</span><span className="quiet-label">{pct}% sécurisé</span></div>
            <div className="big-number">{(project.financedEur ?? 0) / 1000}k€ <small>/ {(project.budgetEur ?? 0) / 1000}k€</small></div>
            <div className="progress"><span style={{ width: `${Math.min(100, pct)}%` }} /></div>
            <div className="funding-split">
              <span><b>{(project.financedEur ?? 0) / 1000}k€</b> sécurisé</span>
              <span><b>{Math.max(0, (project.budgetEur ?? 0) - (project.financedEur ?? 0)) / 1000}k€</b> à rechercher</span>
            </div>
          </div>
        </section>

        <section className="project-signal-grid">
          <article><span className="eyebrow">Éligibilité</span><b>{stats.eligible} opportunités</b><small>compatibles sans blocage</small></article>
          <article><span className="eyebrow">Diffusion</span><b>{stats.festivals} priorités</b><small>festivals suivis</small></article>
          <article><span className="eyebrow">Repérage</span><b>{stats.locations} lieux</b><small>dans le projet actif</small></article>
          <article><span className="eyebrow">Réseau</span><b>{stats.contacts} contacts</b><small>partenaires classés</small></article>
        </section>

        <section>
          <div className="section-title">
            <div><span className="eyebrow">Intelligence projet</span><h2>Opportunités prioritaires</h2></div>
            <Link href="/opportunities">Voir toutes →</Link>
          </div>
          {priorityMatches.length ? <div className="cards">{priorityMatches.map((match) => <OpportunityCard key={match.opportunity.id} match={match} />)}</div> : <div className="empty-state">Aucune opportunité disponible.</div>}
        </section>

        <section className="metrics">
          <div><b>{stats.funding}</b><span>fonds actifs</span></div>
          <div><b>{stats.festivals}</b><span>festivals compatibles</span></div>
          <div><b>{stats.contacts}</b><span>partenaires potentiels</span></div>
          <div><b>{stats.locations}</b><span>lieux de tournage</span></div>
        </section>
      </div>
    </AppShell>
  );
}
