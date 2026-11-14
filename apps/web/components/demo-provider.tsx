"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { initialProject, projects, type Project } from "../data/demo";
import type { ChatMessage } from "../lib/demo-service";
type State = {
  project: Project;
  savedProjects: Project[];
  favorites: string[];
  documents: Record<string, string>;
  messages: ChatMessage[];
  hydrated: boolean;
  setProject: (p: Project) => void;
  selectProject: (id: string) => void;
  toggleFavorite: (id: string) => void;
  setDocument: (name: string, status: string) => void;
  setMessages: (messages: ChatMessage[]) => void;
  resetChat: () => void;
};
const initialDocuments: Record<string, string> = {
  Synopsis: "Présent",
  "Présentation de l’équipe": "Présent",
  "Budget détaillé": "Manquant",
  "Note d’intention": "Manquant",
  "Calendrier de production": "À vérifier",
};
const welcome = (title: string): ChatMessage[] => [
  {
    id: "welcome",
    role: "assistant",
    text:
      "Bonjour ! Comment puis-je faire avancer votre projet « " +
      title +
      " » aujourd’hui ?",
  },
  {
    id: "question",
    role: "user",
    text: "Quels sont les financements les plus pertinents et que dois-je ajouter à mon dossier ?",
  },
  {
    id: "answer",
    role: "assistant",
    text: "Voici les opportunités de cette démonstration :\n• CNCI — Aide au développement : 94 %.\n• Institut Français — Production : 87 %.\n\nIl manque le budget détaillé et la note d’intention. Souhaitez-vous que je vous aide à les préparer ?",
  },
];
const Context = createContext<State | null>(null);
const key = "cinecopilot.demo.v1";
function restoreProject(value: unknown): Project | null {
  if (!value || typeof value !== "object") return null;
  const p = value as Record<string, unknown>;
  for (const name of [
    "id",
    "title",
    "format",
    "country",
    "stage",
    "genre",
    "languages",
    "synopsis",
    "team",
    "goals",
  ]) {
    if (typeof p[name] !== "string") return null;
  }
  for (const name of ["budget", "duration", "financed"])
    if (typeof p[name] !== "number" || !Number.isFinite(p[name])) return null;
  if (
    Number(p.budget) <= 0 ||
    Number(p.duration) <= 0 ||
    Number(p.financed) < 0
  )
    return null;
  return p as unknown as Project;
}
export function DemoProvider({ children }: { children: ReactNode }) {
  const [project, setCurrent] = useState(initialProject);
  const [savedProjects, setProjects] = useState(projects);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [documents, setDocuments] = useState(initialDocuments);
  const [messages, setMessages] = useState(welcome(initialProject.title));
  const [hydrated, setHydrated] = useState(false);
  const [sessions, setSessions] = useState<
    Record<
      string,
      { documents: Record<string, string>; messages: ChatMessage[] }
    >
  >({});
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const data = JSON.parse(raw);
        if (data?.sessions && typeof data.sessions === "object") {
          const valid: Record<
            string,
            { documents: Record<string, string>; messages: ChatMessage[] }
          > = {};
          for (const [id, value] of Object.entries(data.sessions)) {
            if (!value || typeof value !== "object") continue;
            const session = value as {
              documents?: Record<string, unknown>;
              messages?: ChatMessage[];
            };
            if (!session.documents || !Array.isArray(session.messages))
              continue;
            const docs: Record<string, string> = { ...initialDocuments };
            for (const [name, status] of Object.entries(session.documents))
              if (
                name in initialDocuments &&
                typeof status === "string" &&
                ["Présent", "Manquant", "À vérifier"].includes(status)
              )
                docs[name] = status;
            valid[id] = {
              documents: docs,
              messages: session.messages.filter(
                (m) =>
                  m &&
                  typeof m.id === "string" &&
                  typeof m.text === "string" &&
                  ["user", "assistant"].includes(m.role),
              ),
            };
          }
          setSessions(valid);
        }
        const restored = restoreProject(data?.project);
        if (restored) {
          setCurrent(restored);
          setMessages(welcome(restored.title));
        }
        if (Array.isArray(data?.savedProjects)) {
          const valid = data.savedProjects
            .map(restoreProject)
            .filter((p: Project | null): p is Project => p !== null);
          if (valid.length) setProjects(valid);
        }
        if (Array.isArray(data?.favorites))
          setFavorites(
            data.favorites.filter((id: unknown) => typeof id === "string"),
          );
        if (data?.documents && typeof data.documents === "object") {
          const valid: Record<string, string> = { ...initialDocuments };
          for (const [name, status] of Object.entries(data.documents)) {
            if (
              name in initialDocuments &&
              typeof status === "string" &&
              ["Présent", "Manquant", "À vérifier"].includes(status)
            )
              valid[name] = status;
          }
          setDocuments(valid);
        }
        if (Array.isArray(data?.messages)) {
          const valid = data.messages
            .filter(
              (m: ChatMessage) =>
                m &&
                typeof m.id === "string" &&
                typeof m.text === "string" &&
                ["assistant", "user"].includes(m.role),
            )
            .slice(-60);
          if (valid.length) setMessages(valid);
        }
      }
    } catch {
      /* Invalid or blocked storage falls back to the demo defaults. */
    }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (hydrated)
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            project,
            savedProjects,
            favorites,
            documents,
            messages,
            sessions,
          }),
        );
      } catch {
        /* The interface remains usable when storage is unavailable. */
      }
  }, [
    project,
    savedProjects,
    favorites,
    documents,
    messages,
    sessions,
    hydrated,
  ]);
  function setProject(p: Project) {
    const updated = savedProjects.map((item) => (item.id === p.id ? p : item));
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          project: p,
          savedProjects: updated,
          favorites,
          documents,
          messages,
          sessions,
        }),
      );
    } catch {}
    setCurrent(p);
    setProjects(updated);
  }
  function selectProject(id: string) {
    const next = savedProjects.find((p) => p.id === id);
    if (next && next.id !== project.id) {
      const updated = { ...sessions, [project.id]: { documents, messages } };
      const nextDocuments = updated[id]?.documents ?? initialDocuments;
      const nextMessages = updated[id]?.messages ?? welcome(next.title);
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            project: next,
            savedProjects,
            favorites,
            documents: nextDocuments,
            messages: nextMessages,
            sessions: updated,
          }),
        );
      } catch {}
      setSessions(updated);
      setCurrent(next);
      setMessages(nextMessages);
      setDocuments(nextDocuments);
    }
  }
  return (
    <Context.Provider
      value={{
        project,
        savedProjects,
        favorites,
        documents,
        messages,
        hydrated,
        setProject,
        selectProject,
        toggleFavorite: (id) =>
          setFavorites((items) =>
            items.includes(id)
              ? items.filter((item) => item !== id)
              : [...items, id],
          ),
        setDocument: (name, status) =>
          setDocuments((items) => ({ ...items, [name]: status })),
        setMessages,
        resetChat: () => setMessages(welcome(project.title)),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useDemo() {
  const context = useContext(Context);
  if (!context) throw Error("DemoProvider missing");
  return context;
}
