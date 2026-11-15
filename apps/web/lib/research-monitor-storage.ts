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
    // Keep the last readable state if browser storage becomes unavailable.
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
    // Continue the current session with a warning if persistence fails.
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
