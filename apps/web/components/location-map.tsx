"use client";
import { useEffect, useRef, useState } from "react";
import {
  Map,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import { locations, type Location } from "../data/demo";
const mapStyle: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    },
  },
  layers: [
    {
      id: "base",
      type: "raster",
      source: "osm",
      paint: { "raster-saturation": -0.4 },
    },
  ],
};
export function LocationMap({
  selected,
  onSelect,
  items = locations,
  large = false,
  showMarkers = true,
}: {
  selected: string;
  onSelect: (id: string) => void;
  items?: Location[];
  large?: boolean;
  showMarkers?: boolean;
}) {
  const node = useRef<HTMLDivElement>(null),
    map = useRef<Map | null>(null),
    markers = useRef<Marker[]>([]),
    select = useRef(onSelect);
  const [error, setError] = useState(false);
  useEffect(() => {
    select.current = onSelect;
  }, [onSelect]);
  useEffect(() => {
    if (!node.current) return;
    let current: Map;
    try {
      setWorkerUrl("/assets/maplibre-gl-worker.mjs");
      current = new Map({
        container: node.current,
        style: mapStyle,
        center: [10.48, 36.64],
        zoom: large ? 8.7 : 7.1,
        attributionControl: { compact: true },
      });
      map.current = current;
      current.addControl(
        new NavigationControl({ showCompass: false }),
        "bottom-left",
      );
      current.on("error", () => setError(true));
      current.on("idle", () => {
        if (current.areTilesLoaded()) setError(false);
      });
    } catch {
      setError(true);
      return;
    }
    const resize = new ResizeObserver(() => current.resize());
    resize.observe(node.current);
    return () => {
      resize.disconnect();
      current.remove();
      map.current = null;
    };
  }, [large]);
  useEffect(() => {
    const current = map.current;
    if (!current) return;
    markers.current.forEach((m) => m.remove());
    markers.current = [];
    if (showMarkers)
      items.forEach((location) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className =
          "map-marker " + (selected === location.id ? "selected" : "");
        el.setAttribute("aria-label", "Sélectionner " + location.name);
        el.innerHTML =
          '<span class="pin"></span><span class="marker-label"></span>';
        el.querySelector(".marker-label")!.textContent = location.name;
        el.onclick = () => select.current(location.id);
        markers.current.push(
          new Marker({ element: el, anchor: "bottom-left" })
            .setLngLat(location.coordinates)
            .addTo(current),
        );
      });
  }, [items, selected, showMarkers]);
  useEffect(() => {
    if (!large) return;
    const location = locations.find((l) => l.id === selected);
    if (location)
      map.current?.easeTo({ center: location.coordinates, duration: 550 });
  }, [selected, large]);
  return (
    <div className={"map-container " + (large ? "large-map" : "")}>
      <div
        ref={node}
        className="map-canvas"
        aria-label="Carte interactive des lieux de tournage"
      />
      {error && (
        <div className="map-warning" role="status">
          Fond de carte indisponible. Les lieux restent accessibles dans la
          liste.
        </div>
      )}
    </div>
  );
}
