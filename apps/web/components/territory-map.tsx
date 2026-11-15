"use client";

import { useEffect, useRef, useState } from "react";
import {
  GeoJSONSource,
  LngLatBounds,
  Map,
  NavigationControl,
  setWorkerUrl,
  type MapMouseEvent,
  type StyleSpecification,
} from "maplibre-gl";
import { basemapStyles } from "@cine/map-engine";
import type { FeatureCollection, Geometry, Position } from "geojson";
import type { FeatureSelection } from "../lib/territory";

const empty: FeatureCollection = { type: "FeatureCollection", features: [] };
const geographicLayers = [
  "territory-points",
  "territory-lines",
  "territory-area",
];
const importedColor = "#207d75";
const style: StyleSpecification = {
  ...basemapStyles.local,
  sources: {
    territory: { type: "geojson", data: empty },
    scouts: { type: "geojson", data: empty },
    logistics: { type: "geojson", data: empty },
  },
  layers: [
    ...basemapStyles.local.layers,
    {
      id: "territory-area",
      type: "fill",
      source: "territory",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: {
        "fill-color": ["case", ["get", "builtin"], "#eee2c8", importedColor],
        "fill-opacity": ["case", ["get", "builtin"], 0.86, 0.36],
      },
    },
    {
      id: "territory-outline",
      type: "line",
      source: "territory",
      filter: ["==", ["geometry-type"], "Polygon"],
      paint: {
        "line-color": ["case", ["get", "builtin"], "#7f7461", importedColor],
        "line-width": 1.2,
      },
    },
    {
      id: "territory-lines",
      type: "line",
      source: "territory",
      filter: ["==", ["geometry-type"], "LineString"],
      paint: {
        "line-color": importedColor,
        "line-width": 2.5,
      },
    },
    {
      id: "logistics-links",
      type: "line",
      source: "logistics",
      paint: {
        "line-color": "#23466d",
        "line-width": 2.2,
        "line-dasharray": [2, 2],
      },
    },
    {
      id: "scouting-points",
      type: "circle",
      source: "scouts",
      paint: {
        "circle-color": "#a9272f",
        "circle-radius": 8,
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff6e7",
      },
    },
    {
      id: "territory-points",
      type: "circle",
      source: "territory",
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-color": importedColor,
        "circle-radius": 5,
        "circle-stroke-width": 1.6,
        "circle-stroke-color": "#fff6e7",
      },
    },
    {
      id: "selected-point",
      type: "circle",
      source: "territory",
      filter: ["==", ["get", "index"], -1],
      paint: {
        "circle-color": "#142d43",
        "circle-radius": 8,
        "circle-stroke-width": 2,
        "circle-stroke-color": "#fff6e7",
      },
    },
    {
      id: "selected-shape",
      type: "line",
      source: "territory",
      filter: ["==", ["get", "index"], -1],
      paint: {
        "line-color": "#142d43",
        "line-width": 3,
      },
    },
  ],
};

type MapView = { geometry: Geometry };

function extendBounds(bounds: LngLatBounds, coordinates: unknown) {
  if (!Array.isArray(coordinates)) return;
  if (typeof coordinates[0] === "number") {
    const [lon, lat] = coordinates as Position;
    bounds.extend([lon, lat]);
    return;
  }
  for (const part of coordinates) extendBounds(bounds, part);
}

export default function TerritoryMap({
  data,
  scouts,
  logistics,
  selection,
  onSelect,
  view,
}: {
  data: FeatureCollection;
  scouts: FeatureCollection;
  logistics: FeatureCollection;
  selection: FeatureSelection;
  onSelect: (selection: FeatureSelection) => void;
  view?: MapView;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const map = useRef<Map | null>(null);
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!surface.current) return;
    setWorkerUrl("/assets/maplibre-gl-worker.mjs");
    let instance: Map;
    try {
      instance = new Map({
        container: surface.current,
        style,
        bounds: [
          [7.52, 30.23],
          [11.6, 37.55],
        ],
        fitBoundsOptions: { padding: 24, duration: 0 },
        renderWorldCopies: false,
      });
    } catch {
      // Les contrôles de couches et l’inspection restent disponibles sans WebGL.
      const timer = window.setTimeout(() => setUnavailable(true), 0);
      return () => window.clearTimeout(timer);
    }
    map.current = instance;
    instance.addControl(
      new NavigationControl({ showCompass: false }),
      "top-right",
    );
    instance.on("load", () => setReady(true));
    return () => {
      instance.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!ready || !instance) return;
    const handleClick = (event: MapMouseEvent) => {
      const feature = instance.queryRenderedFeatures(event.point, {
        layers: geographicLayers,
      })[0];
      const { layerId, index } = feature?.properties ?? {};
      if (typeof layerId === "string" && Number.isInteger(index))
        onSelect({ layerId, index });
    };
    instance.on("click", handleClick);
    return () => {
      instance.off("click", handleClick);
    };
  }, [ready, onSelect]);

  useEffect(() => {
    if (ready)
      (
        map.current?.getSource("territory") as GeoJSONSource | undefined
      )?.setData(data);
  }, [ready, data]);
  useEffect(() => {
    if (ready)
      (map.current?.getSource("scouts") as GeoJSONSource | undefined)?.setData(
        scouts,
      );
  }, [ready, scouts]);
  useEffect(() => {
    if (ready)
      (
        map.current?.getSource("logistics") as GeoJSONSource | undefined
      )?.setData(logistics);
  }, [ready, logistics]);
  useEffect(() => {
    if (!ready) return;
    const { layerId, index } = selection;
    map.current?.setFilter("selected-point", [
      "all",
      ["==", ["geometry-type"], "Point"],
      ["==", ["get", "layerId"], layerId],
      ["==", ["get", "index"], index],
    ]);
    map.current?.setFilter("selected-shape", [
      "all",
      ["!=", ["geometry-type"], "Point"],
      ["==", ["get", "layerId"], layerId],
      ["==", ["get", "index"], index],
    ]);
  }, [ready, selection]);

  useEffect(() => {
    if (!ready || !view || !("coordinates" in view.geometry)) return;
    const bounds = new LngLatBounds();
    extendBounds(bounds, view.geometry.coordinates);
    if (!bounds.isEmpty())
      map.current?.fitBounds(bounds, { padding: 52, maxZoom: 13, duration: 0 });
  }, [ready, view]);

  return (
    <div className="territory-map-frame">
      <div
        ref={surface}
        className="territory-map-surface"
        aria-label="Carte des couches territoriales et du repérage"
      />
      {unavailable && (
        <p role="status" className="territory-map-message">
          Carte indisponible sur cet appareil. L’inspection et la logistique
          restent accessibles.
        </p>
      )}
    </div>
  );
}
