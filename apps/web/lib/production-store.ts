"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import {
  emptyProduction,
  readProduction,
  type ProductionData,
} from "./production";

const changeEvent = "cinecopilot:production";
const productionKey = (projectId: string) =>
  `cinecopilot.production.v1.${projectId}`;

function subscribe(onChange: () => void) {
  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function parse(raw: string | null): ProductionData {
  try {
    return raw
      ? (readProduction(JSON.parse(raw)) ?? emptyProduction)
      : emptyProduction;
  } catch {
    return emptyProduction;
  }
}

const serverSnapshot = () => null;

export function useProduction(projectId: string) {
  const key = productionKey(projectId);
  const snapshot = useCallback(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }, [key]);
  const raw = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const data = useMemo(() => parse(raw), [raw]);

  function update(change: (current: ProductionData) => ProductionData) {
    const next = change(parse(localStorage.getItem(key)));
    if (!readProduction(next))
      throw new Error("Vérifiez les champs de la fiche.");
    localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new Event(changeEvent));
  }

  return { data, update };
}
