import {
  MONITOR_STORAGE_KEY,
  scheduleMinutes,
  type MonitoredSource,
} from "./research-monitor.mjs";

export interface MonitorState {
  sources: MonitoredSource[];
  minutes: number;
}

const empty: MonitorState = { sources: [], minutes: 0 };
const subscribers = new Set<() => void>();
let snapshot = empty;
let lastRaw: string | null = null;

export function getServerMonitor() {
  return empty;
}

export function getBrowserMonitor() {
  try {
    const raw = localStorage.getItem(MONITOR_STORAGE_KEY);
    if (raw !== lastRaw) {
      lastRaw = raw;
      const value = raw ? JSON.parse(raw) : null;
      snapshot =
        Array.isArray(value?.sources) &&
        scheduleMinutes.some((minutes) => minutes === value.minutes)
          ? value
          : empty;
    }
  } catch {
    // Garder le dernier état lisible si le stockage du navigateur devient indisponible.
  }
  return snapshot;
}

export function updateMonitor(update: (current: MonitorState) => MonitorState) {
  const state = update(getBrowserMonitor());
  let saved = false;
  try {
    const raw = JSON.stringify(state);
    localStorage.setItem(MONITOR_STORAGE_KEY, raw);
    lastRaw = raw;
    saved = true;
  } catch {
    // Poursuivre la session avec un avertissement si l’enregistrement échoue.
  }
  snapshot = state;
  for (const subscriber of subscribers) subscriber();
  return saved;
}

export function subscribeToMonitor(listener: () => void) {
  subscribers.add(listener);
  const storageChanged = (event: StorageEvent) => {
    if (event.key === MONITOR_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener("storage", storageChanged);
  return () => {
    subscribers.delete(listener);
    window.removeEventListener("storage", storageChanged);
  };
}
