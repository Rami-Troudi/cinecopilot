'use client';

import { FormEvent, useState } from 'react';
import type { FilmProject } from '@cine/contracts';
import { askCopilot } from '../lib/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: 'local-llm' | 'deterministic-fallback';
}

export function CopilotClient({ project }: { project: FilmProject }) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Je peux analyser les opportunités déjà enregistrées pour ce projet. Les réponses restent limitées aux données disponibles.',
      mode: 'deterministic-fallback',
    },
  ]);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    const user: Message = { id: crypto.randomUUID(), role: 'user', text: trimmed };
    setMessages((current) => [...current, user]);
    setQuestion('');
    setLoading(true);
    setError(null);
    try {
      const answer = await askCopilot(trimmed, project.id);
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: 'assistant',
        text: answer.text,
        mode: answer.mode,
      }]);
    } catch {
      setError('Le Copilote est temporairement indisponible.');
    } finally {
      setLoading(false);
    }
  }

  function ask(text: string) {
    setQuestion(text);
  }

  return (
    <div className="copilot-grid">
      <div className="chat-card">
        <div className="chat-date">Session locale</div>
        <div className="chat-thread" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={`chat-msg ${message.role === 'user' ? 'user' : 'ai'}`}>
              {message.role === 'assistant' && <span className="assistant-label">CineCopilot</span>}
              <p>{message.text}</p>
              {message.role === 'assistant' && message.mode && (
                <div className="evidence-box">
                  {message.mode === 'local-llm' ? 'Réponse générée par le modèle local' : 'Réponse déterministe · aucun LLM disponible'}
                </div>
              )}
            </div>
          ))}
          {loading && <div className="chat-msg ai"><span className="assistant-label">CineCopilot</span><p>Analyse en cours…</p></div>}
        </div>
        {error && <div className="chat-error" role="alert">{error}</div>}
        <div className="suggestion-row">
          <button type="button" onClick={() => ask('Quel fonds dois-je prioriser ?')}>Priorité financement</button>
          <button type="button" onClick={() => ask('Quel festival est le plus pertinent ?')}>Stratégie festival</button>
          <button type="button" onClick={() => ask('Quel lieu de tournage correspond le mieux au projet ?')}>Lieu prioritaire</button>
        </div>
        <form className="chat-input" onSubmit={submit}>
          <input
            aria-label="Message au copilote"
            placeholder="Interroger le projet et les opportunités…"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          <button type="submit" disabled={loading || !question.trim()}>Envoyer</button>
        </form>
      </div>

      <aside className="context-panel">
        <span className="eyebrow">Contexte utilisé</span>
        <h3>{project.title}</h3>
        <div className="context-list">
          <div><span>Stade</span><b>{project.stage}</b></div>
          <div><span>Format</span><b>{project.format}</b></div>
          <div><span>Budget</span><b>{project.budgetEur ? `${project.budgetEur / 1000}k€` : '—'}</b></div>
          <div><span>Langues</span><b>{project.languages.join(' / ')}</b></div>
        </div>
        <div className="privacy-note">
          <span className="local-dot" />
          <div>
            <b>Local-first</b>
            <small>Si Ollama est absent, le Copilote utilise seulement les règles et données structurées locales.</small>
          </div>
        </div>
      </aside>
    </div>
  );
}
