'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Icon } from './icons';
import { getIntelligenceHealth } from '../lib/api';

const nav = [
  ['/', 'project', 'Projet'],
  ['/opportunities', 'spark', 'Opportunités'],
  ['/map', 'map', 'Repérage'],
  ['/network', 'network', 'Réseau'],
  ['/copilot', 'chat', 'Copilote'],
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [engine, setEngine] = useState<'checking' | 'llm' | 'fallback' | 'offline'>('checking');

  useEffect(() => {
    let active = true;
    getIntelligenceHealth()
      .then((health) => {
        if (!active) return;
        setEngine(health.dependencies.ollama.reachable ? 'llm' : 'fallback');
      })
      .catch(() => active && setEngine('offline'));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && path !== '/map') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, [path]);

  function submitSearch(event: FormEvent) {
    event.preventDefault();
    const value = query.trim();
    if (!value) return;
    router.push(`/opportunities?q=${encodeURIComponent(value)}`);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="Agora">
          <img src="/assets/logo.svg" alt="" width="88" height="88" />
          <span>
            Agora
            <small>Production intelligence</small>
          </span>
        </Link>

        <div className="project-switch">
          <div className="project-switch-head">
            <span className="eyebrow">Projet actif</span>
            <span className="status-dot" aria-label="Projet actif" />
          </div>
          <b>Les Voix de Carthage</b>
          <small>Documentaire · Développement</small>
          <div className="project-mini-progress"><span /></div>
          <small>74% du profil complété</small>
        </div>

        <nav aria-label="Navigation principale">
          {nav.map(([href, icon, label]) => (
            <Link
              key={href}
              href={href}
              className={path === href ? 'nav-item active' : 'nav-item'}
              aria-label={label}
              aria-current={path === href ? 'page' : undefined}
            >
              <Icon name={icon} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div>
            <span className={`local-dot ${engine === 'offline' ? 'offline' : ''}`} />
            {engine === 'checking' ? 'Vérification du moteur…'
              : engine === 'llm' ? 'LLM local connecté'
              : engine === 'fallback' ? 'Mode déterministe local'
              : 'Service Intelligence hors ligne'}
          </div>
          <small>{engine === 'llm' ? 'Ollama actif · données privées' : 'Aucun LLM externe utilisé'}</small>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <form className="search" onSubmit={submitSearch}>
            <Icon name="search" />
            <input
              ref={searchRef}
              aria-label="Rechercher"
              placeholder="Rechercher une opportunité, un lieu ou un partenaire"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <kbd>⌘ K</kbd>
            <button className="search-submit" type="submit" aria-label="Lancer la recherche">↵</button>
          </form>
          <div className="topbar-status prototype">Mode prototype</div>
          <button className="icon-btn" aria-label="Notifications" disabled title="Notifications à venir"><Icon name="bell" /></button>
          <div className="avatar">CP</div>
        </header>
        {children}
      </main>
    </div>
  );
}
