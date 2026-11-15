"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo } from "react";
import { locations } from "../data/demo";
import { useWorkspace } from "./workspace-provider";

const FilmMap = dynamic(
  () => import("./film-map").then((module) => module.FilmMap),
  {
    ssr: false,
    loading: () => <p role="status">Chargement de la carte…</p>,
  },
);

export function AdvancedMap() {
  const { hydrated, project, catalog, work, toggle } = useWorkspace();
  const points = useMemo(
    () =>
      [...catalog.locations, ...locations].map((location) => ({
        id: location.id,
        name: location.name,
        category: location.category,
        longitude: location.coordinates[0],
        latitude: location.coordinates[1],
        description: location.description,
      })),
    [catalog.locations],
  );
  return (
    <div className="page-content advanced-map-page">
      <div className="page-heading">
        <div>
          <h2>Outils cartographiques</h2>
          <p>
            {project.title} · Les fonds Rues, Satellite et le relief 3D
            utilisent Internet.
          </p>
        </div>
        <Link className="button" href="/carte">
          Retour aux lieux
        </Link>
      </div>
      {hydrated && (
        <FilmMap
          key={project.id}
          locations={points}
          projectId={project.id}
          scoutedIds={work.locationIds}
          onToggleScout={(id) => toggle("locationIds", id)}
        />
      )}
    </div>
  );
}
