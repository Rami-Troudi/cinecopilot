import type { CollectedPage } from "@cine/intelligence/public-sources";

export type CheckTrigger = "manual" | "retry" | "automatic";
export type CheckStatus =
  "baseline" | "unchanged" | "changed" | "partial" | "failed";
export type CollectionResult = { pages: CollectedPage[]; warnings: string[] };

export interface DocumentChange {
  kind: "added" | "modified";
  url: string;
  title: string;
  checksum: string;
  previousChecksum?: string;
}

export interface MonitorRun {
  status: CheckStatus;
  trigger: CheckTrigger;
  completedAt: string;
  count: number;
  warnings: string[];
  changes: DocumentChange[];
  unread: boolean;
}

export interface MonitoredSource {
  url: string;
  label: string;
  documents: CollectedPage[];
  runs: MonitorRun[];
}

export const SOURCE_LIMIT: number;
export const MONITOR_STORAGE_KEY: string;
export const scheduleMinutes: readonly [0, 15, 60, 1440];
export function addSource(
  sources: MonitoredSource[],
  url: string,
  label?: string,
): MonitoredSource[];
export function recordRun(
  source: MonitoredSource,
  result: CollectionResult,
  completedAt: string,
  trigger: CheckTrigger,
): MonitoredSource;
export function dueSources(
  sources: MonitoredSource[],
  minutes: number,
  now: number,
): MonitoredSource[];
