"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { formatDistance } from "@cine/map-engine";
import type { FeatureCollection, Geometry } from "geojson";
import { locations } from "../data/demo";
import {
  featureName,
  governorateChecksums,
  governorateEvidence,
  hasServicePoints,
  isPosition,
  mapFeatures,
  maxTerritoryFileBytes,
  nearestService,
  readTerritoryLayer,
  type FeatureSelection,
  type Scout,
  type TerritoryLayer,
} from "../lib/territory";
import { useWorkspace } from "./workspace-provider";

const TerritoryMap = dynamic(() => import("./territory-map"), {
  ssr: false,
  loading: () => (
    <div className="territory-map-frame">
      <p role="status" className="territory-map-message">
        Loading the map…
      </p>
    </div>
  ),
});
const maxImports = 4;
const initialSelection = { layerId: "governorates", index: 0 };

function field(form: FormData, name: string) {
  return String(form.get(name) ?? "").trim();
}

function LayerImport({
  onImport,
}: {
  onImport: (layer: TerritoryLayer) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const file = form.get("file");
    const name = field(form, "name");
    const source = field(form, "source");
    const rights = field(form, "rights");
    const release = field(form, "release");
    const url = field(form, "url");
    if (!name || !source || !rights) {
      setError("Enter the name, the source and the usage rights.");
      return;
    }
    if (url) {
      try {
        const parsed = new URL(url);
        if (
          !/^https?:$/.test(parsed.protocol) ||
          parsed.username ||
          parsed.password
        )
          throw new Error();
      } catch {
        setError("Enter an HTTP or HTTPS source URL without credentials.");
        return;
      }
    }
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > maxTerritoryFileBytes
    ) {
      setError("Select a GeoJSON file of 8 MiB at most.");
      return;
    }
    setBusy(true);
    try {
      const layer = await readTerritoryLayer(await file.arrayBuffer(), {
        name,
        source,
        rights,
        url: url || undefined,
        release: release || undefined,
        note: "Origin declared at import.",
      });
      onImport(layer);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "This layer could not be read.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="territory-form" onSubmit={submit}>
      <p>
        WGS84 FeatureCollection (longitude, latitude). Points, lines and
        polygons, single or multiple. The file is processed in the browser and
        kept as long as this page is open.
      </p>
      <label>
        GeoJSON file
        <input
          name="file"
          type="file"
          accept=".geojson,.json,application/geo+json,application/json"
          required
        />
      </label>
      <label>
        Layer name
        <input name="name" maxLength={120} required />
      </label>
      <label>
        Source or organisation
        <input name="source" maxLength={200} required />
      </label>
      <label>
        Licence or usage rights
        <input name="rights" maxLength={200} required />
      </label>
      <label>
        Source URL (optional)
        <input name="url" type="url" maxLength={2000} />
      </label>
      <label>
        Date or version (optional)
        <input name="release" maxLength={100} />
      </label>
      {error && (
        <p role="alert" className="territory-error">
          {error}
        </p>
      )}
      <button className="button primary" disabled={busy}>
        {busy ? "Reading…" : "Add the layer"}
      </button>
    </form>
  );
}

export function TerritoryWorkspace() {
  const { catalog, hydrated, project, work } = useWorkspace();
  const [governorates, setGovernorates] = useState<TerritoryLayer>();
  const [governorateError, setGovernorateError] = useState(false);
  const [imports, setImports] = useState<TerritoryLayer[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [selection, setSelection] =
    useState<FeatureSelection>(initialSelection);
  const [serviceId, setServiceId] = useState("");
  const [view, setView] = useState<{ geometry: Geometry }>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/data/tunisia-governorates.geojson", {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const layer = await readTerritoryLayer(
          await response.arrayBuffer(),
          governorateEvidence,
          "governorates",
        );
        if (!governorateChecksums.has(layer.sha256)) throw new Error();
        if (!controller.signal.aborted) setGovernorates(layer);
      } catch {
        if (!controller.signal.aborted) setGovernorateError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  const layers = useMemo(
    () => (governorates ? [governorates, ...imports] : imports),
    [governorates, imports],
  );
  const serviceLayers = useMemo(
    () => imports.filter(hasServicePoints),
    [imports],
  );
  const visibleData = useMemo(
    () => mapFeatures(layers.filter((layer) => !hiddenIds.includes(layer.id))),
    [layers, hiddenIds],
  );
  const selectedLayer = layers.find((layer) => layer.id === selection.layerId);
  const selectedFeature = selectedLayer?.features[selection.index];
  const serviceLayer = serviceLayers.find((layer) => layer.id === serviceId);
  const scouts = useMemo(() => {
    const available = new Map(
      [...locations, ...catalog.locations].map((item) => [item.id, item]),
    );
    return [...new Set(work.locationIds)].flatMap((id): Scout[] => {
      const item = available.get(id);
      if (!item || !isPosition(item.coordinates)) return [];
      const [longitude, latitude] = item.coordinates;
      return [{ id, name: item.name, coordinates: [longitude, latitude] }];
    });
  }, [catalog.locations, work.locationIds]);
  const scoutData = useMemo(
    (): FeatureCollection => ({
      type: "FeatureCollection",
      features: scouts.map((scout) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: scout.coordinates },
        properties: { name: scout.name },
      })),
    }),
    [scouts],
  );
  const distances = useMemo(
    () =>
      serviceLayer
        ? scouts.flatMap((scout) => {
            const match = nearestService(scout, serviceLayer);
            return match ? [{ scout, match }] : [];
          })
        : [],
    [scouts, serviceLayer],
  );
  const logisticsData = useMemo(
    (): FeatureCollection => ({
      type: "FeatureCollection",
      features: hiddenIds.includes(serviceId)
        ? []
        : distances
            .filter(({ match }) => match.meters > 0)
            .map(({ scout, match }) => ({
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: [scout.coordinates, match.coordinates],
              },
              properties: {},
            })),
    }),
    [distances, hiddenIds, serviceId],
  );

  function addLayer(layer: TerritoryLayer) {
    if (imports.some((item) => item.id === layer.id))
      throw new Error("This file is already among the layers.");
    if (imports.length >= maxImports)
      throw new Error("Remove a layer before you import another one.");
    setImports((current) => [...current, layer]);
    setSelection({ layerId: layer.id, index: 0 });
    setView({ geometry: layer.features[0].geometry });
    setShowImport(false);
  }

  function removeLayer(id: string) {
    setImports((current) => current.filter((layer) => layer.id !== id));
    setHiddenIds((current) => current.filter((item) => item !== id));
    if (selection.layerId === id) setSelection(initialSelection);
    if (serviceId === id) setServiceId("");
  }

  return (
    <div className="page-content territory-page">
      <div className="page-heading">
        <div>
          <h2>Territory and logistics</h2>
          <p>
            {project.title} · Reference layers and services around the filming
            locations.
          </p>
        </div>
        <Link className="button" href="/carte">
          Back to locations
        </Link>
      </div>
      <div className="territory-layout">
        <section
          className="territory-card territory-layer-panel"
          aria-labelledby="territory-layers"
        >
          <h3 id="territory-layers">Layers</h3>
          {!governorates &&
            (governorateError ? (
              <p className="territory-error" role="status">
                The reference layer is not available or its fingerprint does not
                match.
              </p>
            ) : (
              <p role="status">Loading the governorates…</p>
            ))}
          {layers.map((layer) => (
            <article className="territory-layer" key={layer.id}>
              <label>
                <input
                  type="checkbox"
                  checked={!hiddenIds.includes(layer.id)}
                  onChange={() =>
                    setHiddenIds((current) =>
                      current.includes(layer.id)
                        ? current.filter((id) => id !== layer.id)
                        : [...current, layer.id],
                    )
                  }
                />
                {layer.evidence.name}
              </label>
              <p>
                {layer.features.length}{" "}
                {layer.features.length === 1 ? "feature" : "features"} ·{" "}
                {layer.evidence.source}
              </p>
              <div className="territory-layer-actions">
                <button
                  className="button"
                  type="button"
                  aria-label={`Inspect ${layer.evidence.name}`}
                  onClick={() => setSelection({ layerId: layer.id, index: 0 })}
                >
                  Inspect
                </button>
                {layer.id !== "governorates" && (
                  <button
                    className="button"
                    type="button"
                    aria-label={`Remove ${layer.evidence.name}`}
                    onClick={() => removeLayer(layer.id)}
                  >
                    Remove
                  </button>
                )}
              </div>
            </article>
          ))}
          <button
            className="button"
            type="button"
            aria-expanded={showImport}
            disabled={!showImport && imports.length >= maxImports}
            onClick={() => setShowImport((value) => !value)}
          >
            {showImport ? "Close the import" : "Import a GeoJSON layer"}
          </button>
          {showImport && <LayerImport onImport={addLayer} />}
          {imports.length >= maxImports && (
            <p>Remove a layer to add another one.</p>
          )}
        </section>
        <section className="territory-map-section" aria-label="Territory map">
          <TerritoryMap
            data={visibleData}
            scouts={scoutData}
            logistics={logisticsData}
            selection={selection}
            onSelect={setSelection}
            view={view}
          />
          <div className="territory-legend">
            <span>
              <i className="territory-symbol scout-symbol" />
              Project scouting list
            </span>
            {imports.some((layer) => !hiddenIds.includes(layer.id)) && (
              <span>
                <i className="territory-symbol import-symbol" />
                Imported data
              </span>
            )}
            {logisticsData.features.length > 0 && (
              <span>
                <i className="territory-symbol link-symbol" />
                Straight line
              </span>
            )}
            {governorates && !hiddenIds.includes(governorates.id) && (
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
              >
                geoBoundaries · © OpenStreetMap
              </a>
            )}
          </div>
        </section>
        <section
          className="territory-card territory-inspector"
          aria-labelledby="territory-inspection"
        >
          <h3 id="territory-inspection">Inspection</h3>
          {selectedLayer && selectedFeature ? (
            <>
              <h4>{selectedLayer.evidence.name}</h4>
              <label>
                Feature
                <select
                  value={selection.index}
                  onChange={(event) =>
                    setSelection({
                      layerId: selection.layerId,
                      index: Number(event.target.value),
                    })
                  }
                >
                  {selectedLayer.features.map((feature, index) => (
                    <option key={index} value={index}>
                      {featureName(feature, index)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="button"
                type="button"
                onClick={() => {
                  setHiddenIds((current) =>
                    current.filter((id) => id !== selectedLayer.id),
                  );
                  setView({ geometry: selectedFeature.geometry });
                }}
              >
                Centre on the feature
              </button>
              <dl>
                <dt>Geometry</dt>
                <dd>{selectedFeature.geometry.type}</dd>
                {Object.entries(
                  selectedLayer.id === "governorates"
                    ? {
                        "ISO code": selectedFeature.properties.shapeISO,
                        "geoBoundaries identifier":
                          selectedFeature.properties.shapeID,
                      }
                    : selectedFeature.properties,
                )
                  .slice(0, 40)
                  .map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value == null ? "Not entered" : String(value)}</dd>
                    </div>
                  ))}
              </dl>
              <details className="territory-evidence" open>
                <summary>Origin</summary>
                <dl>
                  <dt>Source</dt>
                  <dd>{selectedLayer.evidence.source}</dd>
                  <dt>Date / version</dt>
                  <dd>{selectedLayer.evidence.release ?? "Not entered"}</dd>
                  <dt>Usage rights</dt>
                  <dd>{selectedLayer.evidence.rights}</dd>
                  <dt>SHA-256 fingerprint</dt>
                  <dd className="territory-hash">{selectedLayer.sha256}</dd>
                </dl>
                {selectedLayer.evidence.note && (
                  <p>{selectedLayer.evidence.note}</p>
                )}
                {selectedLayer.evidence.url && (
                  <a
                    className="territory-source-link"
                    href={selectedLayer.evidence.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open the source
                  </a>
                )}
              </details>
            </>
          ) : (
            <p>Select a feature on the map or in a layer.</p>
          )}
        </section>
      </div>
      <section
        className="territory-card territory-logistics"
        aria-labelledby="territory-logistics"
      >
        <h3 id="territory-logistics">Project logistics</h3>
        <p>
          For each scouted location, the nearest service point in a straight
          line, as a geodesic distance. Travel times and road access still have
          to be checked.
        </p>
        <label>
          Service layer
          <select
            value={serviceId}
            onChange={(event) => setServiceId(event.target.value)}
            disabled={!serviceLayers.length}
          >
            <option value="">
              {serviceLayers.length
                ? "Choose a layer"
                : "Import a layer with points"}
            </option>
            {serviceLayers.map((layer) => (
              <option key={layer.id} value={layer.id}>
                {layer.evidence.name}
              </option>
            ))}
          </select>
        </label>
        {hydrated && !scouts.length && (
          <p>
            Add locations to the scouting list from the{" "}
            <Link className="territory-source-link" href="/carte">
              project map
            </Link>
            .
          </p>
        )}
        {distances.length > 0 && serviceLayer && (
          <div className="territory-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Scouted location</th>
                  <th scope="col">Nearest service</th>
                  <th scope="col">Distance</th>
                </tr>
              </thead>
              <tbody>
                {distances.map(({ scout, match }) => (
                  <tr key={scout.id}>
                    <th scope="row">{scout.name}</th>
                    <td>
                      <button
                        className="territory-source-link"
                        type="button"
                        onClick={() =>
                          setSelection({
                            layerId: serviceLayer.id,
                            index: match.index,
                          })
                        }
                      >
                        {featureName(
                          serviceLayer.features[match.index],
                          match.index,
                        )}
                      </button>
                    </td>
                    <td>{formatDistance(match.meters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
