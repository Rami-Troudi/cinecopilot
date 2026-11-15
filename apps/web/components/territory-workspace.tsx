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
        Chargement de la carte…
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
      setError("Renseignez le nom, la source et les droits d’usage.");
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
        setError(
          "Saisissez une URL de source HTTP ou HTTPS sans identifiants.",
        );
        return;
      }
    }
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > maxTerritoryFileBytes
    ) {
      setError("Sélectionnez un fichier GeoJSON de 8 Mio maximum.");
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
        note: "Provenance déclarée lors de l’import.",
      });
      onImport(layer);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Impossible de lire cette couche.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="territory-form" onSubmit={submit}>
      <p>
        FeatureCollection WGS84 (longitude, latitude). Points, lignes et
        polygones, simples ou multiples. Fichier traité dans le navigateur et
        conservé le temps de cette page.
      </p>
      <label>
        Fichier GeoJSON
        <input
          name="file"
          type="file"
          accept=".geojson,.json,application/geo+json,application/json"
          required
        />
      </label>
      <label>
        Nom de la couche
        <input name="name" maxLength={120} required />
      </label>
      <label>
        Source ou organisme
        <input name="source" maxLength={200} required />
      </label>
      <label>
        Licence ou droits d’usage
        <input name="rights" maxLength={200} required />
      </label>
      <label>
        URL de la source (facultatif)
        <input name="url" type="url" maxLength={2000} />
      </label>
      <label>
        Date ou version (facultatif)
        <input name="release" maxLength={100} />
      </label>
      {error && (
        <p role="alert" className="territory-error">
          {error}
        </p>
      )}
      <button className="button primary" disabled={busy}>
        {busy ? "Lecture…" : "Ajouter la couche"}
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
      throw new Error("Ce fichier est déjà présent dans les couches.");
    if (imports.length >= maxImports)
      throw new Error("Retirez une couche avant d’en importer une autre.");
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
          <h2>Territoire et logistique</h2>
          <p>
            {project.title} · Couches de référence et services autour des lieux
            de tournage.
          </p>
        </div>
        <Link className="button" href="/carte">
          Retour aux lieux
        </Link>
      </div>
      <div className="territory-layout">
        <section
          className="territory-card territory-layer-panel"
          aria-labelledby="territory-layers"
        >
          <h3 id="territory-layers">Couches</h3>
          {!governorates &&
            (governorateError ? (
              <p className="territory-error" role="status">
                La couche de référence est indisponible ou son empreinte ne
                correspond pas.
              </p>
            ) : (
              <p role="status">Chargement des gouvernorats…</p>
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
                {layer.features.length === 1 ? "entité" : "entités"} ·{" "}
                {layer.evidence.source}
              </p>
              <div className="territory-layer-actions">
                <button
                  className="button"
                  type="button"
                  aria-label={`Inspecter ${layer.evidence.name}`}
                  onClick={() => setSelection({ layerId: layer.id, index: 0 })}
                >
                  Inspecter
                </button>
                {layer.id !== "governorates" && (
                  <button
                    className="button"
                    type="button"
                    aria-label={`Retirer ${layer.evidence.name}`}
                    onClick={() => removeLayer(layer.id)}
                  >
                    Retirer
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
            {showImport ? "Fermer l’import" : "Importer une couche GeoJSON"}
          </button>
          {showImport && <LayerImport onImport={addLayer} />}
          {imports.length >= maxImports && (
            <p>Retirez une couche pour en ajouter une autre.</p>
          )}
        </section>
        <section
          className="territory-map-section"
          aria-label="Carte du territoire"
        >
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
              Repérages du projet
            </span>
            {imports.some((layer) => !hiddenIds.includes(layer.id)) && (
              <span>
                <i className="territory-symbol import-symbol" />
                Données importées
              </span>
            )}
            {logisticsData.features.length > 0 && (
              <span>
                <i className="territory-symbol link-symbol" />À vol d’oiseau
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
                Entité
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
                Centrer sur l’entité
              </button>
              <dl>
                <dt>Géométrie</dt>
                <dd>{selectedFeature.geometry.type}</dd>
                {Object.entries(
                  selectedLayer.id === "governorates"
                    ? {
                        "Code ISO": selectedFeature.properties.shapeISO,
                        "Identifiant geoBoundaries":
                          selectedFeature.properties.shapeID,
                      }
                    : selectedFeature.properties,
                )
                  .slice(0, 40)
                  .map(([name, value]) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>{value == null ? "Non renseigné" : String(value)}</dd>
                    </div>
                  ))}
              </dl>
              <details className="territory-evidence" open>
                <summary>Provenance</summary>
                <dl>
                  <dt>Source</dt>
                  <dd>{selectedLayer.evidence.source}</dd>
                  <dt>Date / version</dt>
                  <dd>{selectedLayer.evidence.release ?? "Non renseignée"}</dd>
                  <dt>Droits d’usage</dt>
                  <dd>{selectedLayer.evidence.rights}</dd>
                  <dt>Empreinte SHA-256</dt>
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
                    Consulter la source
                  </a>
                )}
              </details>
            </>
          ) : (
            <p>Sélectionnez une entité sur la carte ou dans une couche.</p>
          )}
        </section>
      </div>
      <section
        className="territory-card territory-logistics"
        aria-labelledby="territory-logistics"
      >
        <h3 id="territory-logistics">Logistique du projet</h3>
        <p>
          Pour chaque repérage, le point de service le plus proche à vol
          d’oiseau, en distance géodésique. Les temps de trajet et l’accès
          routier restent à vérifier.
        </p>
        <label>
          Couche de services
          <select
            value={serviceId}
            onChange={(event) => setServiceId(event.target.value)}
            disabled={!serviceLayers.length}
          >
            <option value="">
              {serviceLayers.length
                ? "Choisir une couche"
                : "Importer une couche avec des points"}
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
            Ajoutez des lieux au repérage depuis la{" "}
            <Link className="territory-source-link" href="/carte">
              carte du projet
            </Link>
            .
          </p>
        )}
        {distances.length > 0 && serviceLayer && (
          <div className="territory-table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Lieu repéré</th>
                  <th scope="col">Service le plus proche</th>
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
