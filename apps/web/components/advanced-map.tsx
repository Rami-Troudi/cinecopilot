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
    loading: () => <p role="status">Loading the map…</p>,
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
          <h2>Map tools</h2>
          <p>
            {project.title} · The Streets and Satellite backgrounds and the 3D
            terrain use the Internet.
          </p>
        </div>
        <Link className="button" href="/carte">
          Back to locations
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
