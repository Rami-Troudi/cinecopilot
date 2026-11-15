import { readProduction } from "./production";
import { MONITOR_STORAGE_KEY, scheduleMinutes } from "./research-monitor.mjs";

// Données conservées hors de l’état de l’espace qui doivent figurer dans la sauvegarde.
const prefixes = [
  "cinecopilot.production.v1.",
  "cinecopilot.saved-map-views.v1:",
  "cinecopilot.map-geometries.v1:",
];

function valid(key: string, value: unknown) {
  if (key === MONITOR_STORAGE_KEY) {
    const state = value as { sources?: unknown; minutes?: unknown } | null;
    return (
      Array.isArray(state?.sources) &&
      scheduleMinutes.some((minutes) => minutes === state?.minutes)
    );
  }
  if (key.startsWith(prefixes[0])) return readProduction(value) !== null;
  return prefixes.some((prefix) => key.startsWith(prefix)) && Array.isArray(value);
}

function ownedKeys() {
  const keys: string[] = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key && (key === MONITOR_STORAGE_KEY || prefixes.some((prefix) => key.startsWith(prefix))))
      keys.push(key);
  }
  return keys;
}

export function collectRecords() {
  const records: Record<string, unknown> = {};
  for (const key of ownedKeys()) {
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? "null");
      if (valid(key, value)) records[key] = value;
    } catch {
      /* Ignorer les enregistrements illisibles. */
    }
  }
  return records;
}

export function readRecords(value: unknown) {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const entries = Object.entries(value);
  return entries.every(([key, record]) => valid(key, record))
    ? Object.fromEntries(entries)
    : null;
}

export function restoreRecords(records: Record<string, unknown>) {
  for (const key of ownedKeys()) localStorage.removeItem(key);
  for (const [key, value] of Object.entries(records))
    localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
}
