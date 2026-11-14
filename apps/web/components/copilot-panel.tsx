"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  LockKeyhole,
  UserRound,
  Send,
  FileText,
  CheckCircle2,
  CalendarDays,
  RotateCcw,
} from "lucide-react";
import { useDemo } from "./demo-provider";
import { demoCopilot } from "../lib/demo-service";
import { Application } from "./application";
export function CopilotPanel({ expanded = false }: { expanded?: boolean }) {
  const { project, messages, setMessages, resetChat } = useDemo();
  const [input, setInput] = useState(""),
    [busy, setBusy] = useState(false),
    [application, setApplication] = useState(false);
  const history = useRef<HTMLDivElement>(null),
    mounted = useRef(true),
    projectRef = useRef(project.id);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    projectRef.current = project.id;
  }, [project.id]);
  useEffect(() => {
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [messages, busy]);
  async function send(question = input) {
    const text = question.trim();
    if (!text || busy) return;
    const next = [
      ...messages,
      { id: crypto.randomUUID(), role: "user" as const, text },
    ];
    setMessages(next);
    setInput("");
    setBusy(true);
    const id = project.id;
    try {
      const response = await demoCopilot.reply(text, project);
      if (mounted.current && projectRef.current === id)
        setMessages([
          ...next,
          { id: crypto.randomUUID(), role: "assistant", text: response },
        ]);
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <section
      className={"panel copilot-panel " + (expanded ? "expanded" : "")}
      aria-label="Conversation avec le copilote"
    >
      <div className="panel-heading">
        <h2>
          <Sparkles size={24} />
          Copilote local
        </h2>
        <span className="privacy-badge">
          <LockKeyhole size={14} />
          Données privées · Traitement local
        </span>
      </div>
      <div className="demo-status">
        <span />
        Mode démonstration{" "}
        <span className="simulation-note">· Réponses simulées</span>
        {expanded && (
          <button
            className="icon-button"
            onClick={resetChat}
            disabled={busy}
            aria-label="Réinitialiser la conversation"
          >
            <RotateCcw size={15} />
          </button>
        )}
      </div>
      <div className="chat-history" ref={history} role="log" aria-live="polite">
        {messages.map((message) => (
          <div key={message.id} className={"message-row " + message.role}>
            <span className="message-avatar">
              {message.role === "assistant" ? (
                <img
                  src="/assets/logo.svg"
                  alt="Copilote"
                  width="26"
                  height="26"
                />
              ) : (
                <UserRound size={20} />
              )}
            </span>
            <div className="chat-message">{message.text}</div>
          </div>
        ))}
        {busy && (
          <div className="typing" role="status">
            Le copilote prépare une réponse simulée<span>…</span>
          </div>
        )}
      </div>
      <div className="quick-actions">
        <button onClick={() => send("Générer un brouillon")} disabled={busy}>
          <FileText />
          Générer un brouillon
        </button>
        <button onClick={() => send("Vérifier l’éligibilité")} disabled={busy}>
          <CheckCircle2 />
          Vérifier l’éligibilité
        </button>
        <button onClick={() => send("Planifier les échéances")} disabled={busy}>
          <CalendarDays />
          Planifier les échéances
        </button>
      </div>
      {expanded && (
        <div className="chat-suggestions">
          <button
            onClick={() => send("Quels lieux de tournage recommandez-vous ?")}
            disabled={busy}
          >
            Trouver des lieux
          </button>
          <button onClick={() => setApplication(true)}>
            Compléter mon dossier
          </button>
          <Link href="/financements">
            Consulter les opportunités et leur provenance
          </Link>
        </div>
      )}
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          aria-label="Message au copilote"
          placeholder="Poser une question sur votre projet..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={3000}
        />
        <button
          type="submit"
          disabled={!input.trim() || busy}
          aria-label="Envoyer le message"
        >
          <Send size={21} />
        </button>
      </form>
      {application && <Application onClose={() => setApplication(false)} />}
    </section>
  );
}
