"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  collectRecords,
  readRecords,
  restoreRecords,
} from "../lib/browser-records";
import {
  initialProject,
  projects,
  type Project,
  type Location,
} from "../data/demo";
import {
  blankDocuments,
  blankProject,
  downloadText,
  type Festival,
  type FundingCall,
  type TrackingStatus,
} from "../lib/workspace";

import { mergeImportedContacts } from "../lib/contact-csv";

const storageKey = "cinecopilot.workspace.v2";
const sampleDocuments = {
  Synopsis: "Présent",
  "Présentation de l’équipe": "Présent",
  "Budget détaillé": "Manquant",
  "Note d’intention": "Manquant",
  "Calendrier de production": "À vérifier",
};

type Selection = "favorites" | "festivalIds" | "locationIds" | "contactIds";
type ProjectWork = Record<Selection, string[]> & {
  documents: Record<string, string>;
  tracking: Record<string, TrackingStatus>;
};
export type Contact = {
  id: string;
  name: string;
  role: string;
  company: string;
  country: string;
  specialty: string;
  initials: string;
  email?: string;
};
type Catalog = {
  funding: FundingCall;
  festivals: Festival;
  contacts: Contact;
  locations: Location;
};
type Workspace = {
  activeId: string;
  projects: Project[];
  work: Record<string, ProjectWork>;
  catalog: { [K in keyof Catalog]: Catalog[K][] };
};

function emptyWork(projectId: string): ProjectWork {
  return {
    documents: projects.some((item) => item.id === projectId)
      ? { ...sampleDocuments }
      : blankDocuments(),
    favorites: [],
    festivalIds: [],
    locationIds: [],
    contactIds: [],
    tracking: {},
  };
}
const initial: Workspace = {
  activeId: initialProject.id,
  projects,
  work: {},
  catalog: { funding: [], festivals: [], contacts: [], locations: [] },
};

function restoreProject(value: unknown): value is Project {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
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
    ].every((key) => typeof item[key] === "string") &&
    ["budget", "duration", "financed"].every(
      (key) =>
        typeof item[key] === "number" &&
        Number.isFinite(item[key]) &&
        Number(item[key]) >= 0,
    )
  );
}
function ids(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}
function restoreWork(projectId: string, value: unknown): ProjectWork {
  const fallback = emptyWork(projectId);
  if (!value || typeof value !== "object") return fallback;
  const item = value as Partial<ProjectWork>;
  for (const name of Object.keys(fallback.documents)) {
    const status = item.documents?.[name];
    if (["Présent", "Manquant", "À vérifier"].includes(status ?? ""))
      fallback.documents[name] = status!;
  }
  for (const key of [
    "favorites",
    "festivalIds",
    "locationIds",
    "contactIds",
  ] as const)
    fallback[key] = ids(item[key]);
  for (const [id, status] of Object.entries(item.tracking ?? {})) {
    if (["À préparer", "Déposé", "Accepté", "Refusé"].includes(status))
      fallback.tracking[id] = status;
  }
  return fallback;
}

function fields(value: unknown, names: string[]): boolean {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return names.every((name) => typeof item[name] === "string");
}

function validSource(value: unknown): boolean {
  if (!fields(value, ["url", "checkedOn", "excerpt"])) return false;
  const source = value as NonNullable<FundingCall["source"]>;
  try {
    const url = new URL(source.url);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      /^\d{4}-\d{2}-\d{2}$/.test(source.checkedOn) &&
      ((source.retrievedAt === undefined && source.checksum === undefined) ||
        (typeof source.retrievedAt === "string" &&
          Number.isFinite(Date.parse(source.retrievedAt)) &&
          typeof source.checksum === "string" &&
          /^[0-9a-f]{64}$/.test(source.checksum)))
    );
  } catch {
    return false;
  }
}

function validRules(value: unknown): boolean {
  if (value === undefined) return true;
  if (!value || typeof value !== "object") return false;
  const rules = value as Record<string, unknown>;
  return (
    ["country", "format", "stage"].every(
      (key) => rules[key] === undefined || typeof rules[key] === "string",
    ) &&
    ["minDuration", "maxDuration"].every(
      (key) => rules[key] === undefined || Number.isFinite(rules[key]),
    ) &&
    (rules.worldPremiere === undefined ||
      typeof rules.worldPremiere === "boolean")
  );
}

function readWorkspace(value: unknown, strict = false): Workspace | null {
  if (!value || typeof value !== "object") return null;
  const saved = value as Partial<Workspace>;
  const valid = Array.isArray(saved.projects)
    ? saved.projects.filter(restoreProject)
    : [];
  if (
    !valid.length ||
    (strict && (valid.length !== saved.projects?.length || !saved.catalog))
  )
    return null;
  function readItems<T>(
    items: T[] | undefined,
    check: (item: T) => boolean,
  ): T[] {
    if (!Array.isArray(items)) {
      if (strict) throw new Error("Catalogue incomplet");
      return [];
    }
    const rows = items.filter(check);
    if (strict && rows.length !== items.length)
      throw new Error("Une fiche du catalogue est invalide");
    return rows;
  }
  return {
    activeId:
      valid.find((item) => item.id === saved.activeId)?.id ?? valid[0].id,
    projects: valid,
    work: Object.fromEntries(
      valid.map(({ id }) => [id, restoreWork(id, saved.work?.[id])]),
    ),
    catalog: {
      funding: readItems(
        saved.catalog?.funding,
        (item) =>
          fields(item, [
            "id",
            "name",
            "organization",
            "short",
            "country",
            "deadline",
            "stage",
          ]) &&
          Array.isArray(item.criteria) &&
          item.criteria.every((entry) => typeof entry === "string") &&
          Number.isFinite(item.amount) &&
          validSource(item.source) &&
          validRules(item.rules),
      ),
      festivals: readItems(
        saved.catalog?.festivals,
        (item) =>
          fields(item, [
            "id",
            "name",
            "country",
            "type",
            "deadline",
            "premiere",
            "description",
          ]) &&
          validSource(item.source) &&
          validRules(item.rules),
      ),
      contacts: readItems(
        saved.catalog?.contacts,
        (item) =>
          fields(item, [
            "id",
            "name",
            "role",
            "company",
            "country",
            "specialty",
            "initials",
          ]) &&
          (item.email === undefined || typeof item.email === "string"),
      ),
      locations: readItems(
        saved.catalog?.locations,
        (item) =>
          fields(item, ["id", "name", "category", "description", "image"]) &&
          !item.image &&
          Array.isArray(item.coordinates) &&
          item.coordinates.length === 2 &&
          item.coordinates.every(Number.isFinite) &&
          Math.abs(item.coordinates[0]) <= 180 &&
          Math.abs(item.coordinates[1]) <= 85,
      ),
    },
  };
}

function loadWorkspace(): Workspace {
  const raw = localStorage.getItem(storageKey);
  if (raw) return readWorkspace(JSON.parse(raw)) ?? initial;

  const legacy = JSON.parse(
    localStorage.getItem("cinecopilot.demo.v1") ?? "null",
  );
  if (!legacy || typeof legacy !== "object") return initial;
  const saved = Array.isArray(legacy.savedProjects)
    ? legacy.savedProjects.filter(restoreProject)
    : [];
  const valid: Project[] = saved.length ? saved : [...projects];
  const current = restoreProject(legacy.project) ? legacy.project : valid[0];
  const migrated = valid.some((item) => item.id === current.id)
    ? valid.map((item) => (item.id === current.id ? current : item))
    : [...valid, current];
  return {
    ...initial,
    activeId: current.id,
    projects: migrated,
    work: Object.fromEntries(
      migrated.map(({ id }) => [
        id,
        restoreWork(id, id === current.id ? legacy : legacy.sessions?.[id]),
      ]),
    ),
  };
}

function useWorkspaceState() {
  const [state, setState] = useState(initial);
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [importVersion, setImportVersion] = useState(0);
  useEffect(() => {
    try {
      setState(loadWorkspace());
    } catch {
      /* Récupérer des données d’espace illisibles. */
    }
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [hydrated, state]);

  const project =
    state.projects.find((item) => item.id === state.activeId) ??
    state.projects[0];
  const work = state.work[project.id] ?? emptyWork(project.id);
  function updateWork(update: (current: ProjectWork) => ProjectWork) {
    const id = project.id;
    setState((previous) => ({
      ...previous,
      work: {
        ...previous.work,
        [id]: update(previous.work[id] ?? emptyWork(id)),
      },
    }));
  }

  return {
    project,
    hydrated,
    storageError,
    importVersion,
    work,
    catalog: state.catalog,
    savedProjects: state.projects,
    favorites: work.favorites,
    documents: work.documents,
    exportWorkspace() {
      downloadText(
        "agora-sauvegarde.json",
        JSON.stringify(
          { version: 3, workspace: state, records: collectRecords() },
          null,
          2,
        ),
        "application/json",
      );
    },
    prepareImport(content: string) {
      const parsed = JSON.parse(content);
      const restored =
        parsed?.version === 2 || parsed?.version === 3
          ? readWorkspace(parsed.workspace, true)
          : null;
      const records = parsed?.version === 3 ? readRecords(parsed.records) : {};
      if (!restored || !records) throw new Error("Sauvegarde invalide");
      return {
        projects: restored.projects.length,
        apply() {
          localStorage.setItem(storageKey, JSON.stringify(restored));
          if (parsed.version === 3) restoreRecords(records);
          setState(restored);
          setImportVersion((version) => version + 1);
        },
      };
    },
    createProject(title: string) {
      const created = blankProject(title);
      setState((previous) => ({
        ...previous,
        projects: [...previous.projects, created],
        activeId: created.id,
      }));
    },
    setProject(project: Project) {
      setState((previous) => ({
        ...previous,
        projects: previous.projects.map((item) =>
          item.id === project.id ? project : item,
        ),
      }));
    },
    selectProject(id: string) {
      setState((previous) =>
        previous.projects.some((item) => item.id === id)
          ? { ...previous, activeId: id }
          : previous,
      );
    },
    toggle(key: Selection, id: string) {
      updateWork((current) => ({
        ...current,
        [key]: current[key].includes(id)
          ? current[key].filter((value) => value !== id)
          : [...current[key], id],
      }));
    },
    setDocument(name: string, status: string) {
      updateWork((current) => ({
        ...current,
        documents: { ...current.documents, [name]: status },
      }));
    },
    setTracking(id: string, status: TrackingStatus) {
      updateWork((current) => ({
        ...current,
        tracking: { ...current.tracking, [id]: status },
      }));
    },
    importContacts(rows: Parameters<typeof mergeImportedContacts>[1]) {
      setState((previous) => ({
        ...previous,
        catalog: {
          ...previous.catalog,
          contacts: mergeImportedContacts(previous.catalog.contacts, rows),
        },
      }));
    },
    saveRecord<K extends keyof Catalog>(key: K, item: Catalog[K]) {
      setState((previous) => {
        const records = previous.catalog[key];
        const updated = records.some((record) => record.id === item.id)
          ? records.map((record) => (record.id === item.id ? item : record))
          : [...records, item];
        return {
          ...previous,
          catalog: { ...previous.catalog, [key]: updated },
        };
      });
    },
    removeRecord(key: keyof Catalog, id: string) {
      setState((previous) => ({
        ...previous,
        catalog: {
          ...previous.catalog,
          [key]: previous.catalog[key].filter((item) => item.id !== id),
        },
        work: Object.fromEntries(
          Object.entries(previous.work).map(([projectId, current]) => {
            const tracking = { ...current.tracking };
            delete tracking[id];
            return [
              projectId,
              {
                ...current,
                tracking,
                favorites: current.favorites.filter((item) => item !== id),
                festivalIds: current.festivalIds.filter((item) => item !== id),
                contactIds: current.contactIds.filter((item) => item !== id),
                locationIds: current.locationIds.filter((item) => item !== id),
              },
            ];
          }),
        ),
      }));
    },
  };
}

const Context = createContext<ReturnType<typeof useWorkspaceState> | null>(
  null,
);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const workspace = useWorkspaceState();
  return <Context.Provider value={workspace}>{children}</Context.Provider>;
}
export function useWorkspace() {
  const context = useContext(Context);
  if (!context) throw Error("Workspace provider missing");
  return context;
}
