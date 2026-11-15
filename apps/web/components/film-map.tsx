"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GeoJSONSource,
  Map,
  MapMouseEvent,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import {
  basemapStyles,
  circlePolygon,
  formatArea,
  formatDistance,
  pathDistanceMeters,
  pointInPolygon,
  polygonAreaSquareMeters,
  setTerrainEnabled,
  transitionMapMode,
  type BasemapMode,
  type LngLat,
  type ViewMode,
} from "@cine/map-engine";
import { normalize } from "../data/demo";

export type MapLocation = {
  id: string;
  name: string;
  category: string;
  longitude: number;
  latitude: number;
  description: string;
};

type ToolMode =
  | "navigate"
  | "inspect"
  | "distance"
  | "area"
  | "rectangle"
  | "polygon"
  | "radius"
  | "annotate";
type WorkspaceGeometry = {
  id: string;
  type: "Point" | "LineString" | "Polygon";
  coordinates: LngLat | LngLat[] | LngLat[][];
};
type SavedView = {
  id: string;
  name: string;
  center: LngLat;
  zoom: number;
  bearing: number;
  pitch: number;
  basemap: BasemapMode;
  viewMode: ViewMode;
  locationsVisible?: boolean;
  scoutedVisible?: boolean;
  locationOpacity?: number;
  adminVisible?: boolean;
  adminOpacity?: number;
  geometries?: WorkspaceGeometry[];
};

const LOCATION_SOURCE = "cine-locations";
const ADMIN_SOURCE = "cine-governorates";
const WORKSPACE_SOURCE = "cine-workspace-tools";
const STORAGE_KEY = "cinecopilot.saved-map-views.v1";
const GEOMETRY_STORAGE_KEY = "cinecopilot.map-geometries.v1";

function locationCollection(
  locations: MapLocation[],
  scoutedIds: string[] = [],
) {
  return {
    type: "FeatureCollection",
    features: locations.map((location) => ({
      type: "Feature",
      properties: {
        id: location.id,
        name: location.name,
        category: location.category,
        scouted: scoutedIds.includes(location.id),
      },
      geometry: {
        type: "Point",
        coordinates: [location.longitude, location.latitude],
      },
    })),
  } as GeoJSON.FeatureCollection;
}

function geometryFeature(geometry: WorkspaceGeometry): GeoJSON.Feature {
  return {
    type: "Feature",
    properties: { id: geometry.id },
    geometry: {
      type: geometry.type,
      coordinates: geometry.coordinates,
    } as GeoJSON.Geometry,
  };
}

function temporaryFeature(
  points: LngLat[],
  tool: ToolMode,
  radius: number,
): GeoJSON.Feature[] {
  if (!points.length) return [];
  if (tool === "distance" && points.length > 1) {
    return [
      {
        type: "Feature",
        properties: { temporary: true },
        geometry: { type: "LineString", coordinates: points },
      },
    ];
  }
  if ((tool === "area" || tool === "polygon") && points.length > 2) {
    return [
      {
        type: "Feature",
        properties: { temporary: true },
        geometry: { type: "Polygon", coordinates: [[...points, points[0]]] },
      },
    ];
  }
  if (tool === "rectangle" && points.length > 1) {
    const [a, b] = points;
    return [
      {
        type: "Feature",
        properties: { temporary: true },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [a[0], a[1]],
              [b[0], a[1]],
              [b[0], b[1]],
              [a[0], b[1]],
              [a[0], a[1]],
            ],
          ],
        },
      },
    ];
  }
  if (tool === "radius") {
    return [
      {
        type: "Feature",
        properties: { temporary: true },
        geometry: {
          type: "Polygon",
          coordinates: [circlePolygon(points[0], radius)],
        },
      },
    ];
  }
  return points.map((point) => ({
    type: "Feature",
    properties: { temporary: true },
    geometry: { type: "Point", coordinates: point },
  }));
}

function savedViews(projectId: string): SavedView[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY + ":" + projectId);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function FilmMap({
  locations,
  projectId,
  scoutedIds,
  onToggleScout,
}: {
  locations: MapLocation[];
  projectId: string;
  scoutedIds: string[];
  onToggleScout: (id: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map | null>(null);
  const historyRef = useRef<SavedView[]>([]);
  const historyIndexRef = useRef(-1);
  const suppressHistoryRef = useRef(false);
  const pointsRef = useRef<LngLat[]>([]);

  const [selected, setSelected] = useState<MapLocation | null>(
    locations[0] ?? null,
  );
  const [basemap, setBasemap] = useState<BasemapMode>("local");
  const [viewMode, setViewMode] = useState<ViewMode>("2d");
  const [tool, setTool] = useState<ToolMode>("navigate");
  const [toolPoints, setToolPoints] = useState<LngLat[]>([]);
  const [geometries, setGeometries] = useState<WorkspaceGeometry[]>([]);
  const [redoStack, setRedoStack] = useState<WorkspaceGeometry[]>([]);
  const [radius, setRadius] = useState(1000);
  const [measurement, setMeasurement] = useState<string | null>(null);
  const [locationOpacity, setLocationOpacity] = useState(1);
  const [locationsVisible, setLocationsVisible] = useState(true);
  const [scoutedVisible, setScoutedVisible] = useState(true);
  const [adminVisible, setAdminVisible] = useState(true);
  const [adminOpacity, setAdminOpacity] = useState(0.72);
  const [layerPanelOpen, setLayerPanelOpen] = useState(true);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectionResults, setSelectionResults] = useState<MapLocation[]>([]);
  const [context, setContext] = useState<{
    x: number;
    y: number;
    lngLat: LngLat;
  } | null>(null);
  const [views, setViews] = useState<SavedView[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedAdmin, setSelectedAdmin] = useState<string | null>(null);
  const [basemapLoading, setBasemapLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [workspaceHydrated, setWorkspaceHydrated] = useState(false);
  const styleGenerationRef = useRef(0);

  pointsRef.current = toolPoints;

  const filteredSearch = useMemo(() => {
    const term = normalize(query.trim());
    if (!term) return locations.slice(0, 6);
    return locations
      .filter((location) =>
        [location.name, location.category, location.description].some((value) =>
          normalize(value).includes(term),
        ),
      )
      .slice(0, 8);
  }, [locations, query]);

  const coordinateSearch = useMemo(() => {
    const match = query
      .trim()
      .match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!match) return null;
    const latitude = Number(match[1]);
    const longitude = Number(match[2]);
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    )
      return null;
    return { latitude, longitude };
  }, [query]);

  const workspaceCollection = useCallback(
    (points = toolPoints, activeTool = tool) =>
      ({
        type: "FeatureCollection",
        features: [
          ...geometries.map(geometryFeature),
          ...temporaryFeature(points, activeTool, radius),
        ],
      }) as GeoJSON.FeatureCollection,
    [geometries, radius, tool, toolPoints],
  );

  const installLayers = useCallback(
    (map: Map) => {
      if (!map.getSource(ADMIN_SOURCE)) {
        map.addSource(ADMIN_SOURCE, {
          type: "geojson",
          data: "/data/tunisia-governorates.geojson",
          attribution: "Limites administratives : geoBoundaries",
        });
      }
      if (!map.getLayer("cine-governorates-fill")) {
        map.addLayer({
          id: "cine-governorates-fill",
          type: "fill",
          source: ADMIN_SOURCE,
          paint: {
            "fill-color": "#b9afa3",
            "fill-opacity": adminVisible ? 0.045 * adminOpacity : 0,
          },
          layout: { visibility: adminVisible ? "visible" : "none" },
        });
      }
      if (!map.getLayer("cine-governorates-line")) {
        map.addLayer({
          id: "cine-governorates-line",
          type: "line",
          source: ADMIN_SOURCE,
          paint: {
            "line-color": "#7d756b",
            "line-width": [
              "interpolate",
              ["linear"],
              ["zoom"],
              5,
              0.7,
              10,
              1.4,
            ],
            "line-opacity": adminOpacity,
          },
          layout: { visibility: adminVisible ? "visible" : "none" },
        });
      }
      if (!map.getSource(LOCATION_SOURCE)) {
        map.addSource(LOCATION_SOURCE, {
          type: "geojson",
          data: locationCollection(locations, scoutedIds),
        });
      }
      if (!map.getLayer("cine-locations-points")) {
        map.addLayer({
          id: "cine-locations-points",
          type: "circle",
          source: LOCATION_SOURCE,
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              5,
              6,
              12,
              11,
            ],
            "circle-color": "#9d363e",
            "circle-opacity": locationOpacity,
            "circle-stroke-color": "#fff",
            "circle-stroke-width": 1.5,
          },
          layout: { visibility: locationsVisible ? "visible" : "none" },
        });
      }
      if (!map.getLayer("cine-locations-scouted")) {
        map.addLayer({
          id: "cine-locations-scouted",
          type: "circle",
          source: LOCATION_SOURCE,
          filter: ["==", ["get", "scouted"], true],
          paint: {
            "circle-radius": [
              "interpolate",
              ["linear"],
              ["zoom"],
              5,
              13,
              12,
              20,
            ],
            "circle-color": "rgba(0,0,0,0)",
            "circle-stroke-color": "#2d6a54",
            "circle-stroke-width": 3,
          },
          layout: {
            visibility: locationsVisible && scoutedVisible ? "visible" : "none",
          },
        });
      }
      if (!map.getLayer("cine-location-labels")) {
        map.addLayer({
          id: "cine-location-labels",
          type: "symbol",
          source: LOCATION_SOURCE,
          minzoom: 7,
          layout: {
            "text-field": ["get", "name"],
            "text-size": 11,
            "text-offset": [0, 1.4],
            "text-anchor": "top",
            "text-allow-overlap": false,
            visibility: locationsVisible ? "visible" : "none",
          },
          paint: {
            "text-color": "#191816",
            "text-halo-color": "#fff",
            "text-halo-width": 1.5,
          },
        });
      }
      if (!map.getSource(WORKSPACE_SOURCE)) {
        map.addSource(WORKSPACE_SOURCE, {
          type: "geojson",
          data: workspaceCollection(),
        });
      }
      if (!map.getLayer("cine-workspace-fill")) {
        map.addLayer({
          id: "cine-workspace-fill",
          type: "fill",
          source: WORKSPACE_SOURCE,
          paint: { "fill-color": "#a64235", "fill-opacity": 0.12 },
        });
      }
      if (!map.getLayer("cine-workspace-line")) {
        map.addLayer({
          id: "cine-workspace-line",
          type: "line",
          source: WORKSPACE_SOURCE,
          paint: {
            "line-color": "#873429",
            "line-width": 2.2,
            "line-dasharray": [2, 1],
          },
        });
      }
      if (!map.getLayer("cine-workspace-point")) {
        map.addLayer({
          id: "cine-workspace-point",
          type: "circle",
          source: WORKSPACE_SOURCE,
          paint: {
            "circle-radius": 4,
            "circle-color": "#a64235",
            "circle-stroke-color": "#fff",
            "circle-stroke-width": 1.5,
          },
        });
      }
    },
    [
      adminOpacity,
      adminVisible,
      locationOpacity,
      locations,
      locationsVisible,
      scoutedIds,
      scoutedVisible,
      workspaceCollection,
    ],
  );

  useEffect(() => {
    setViews(savedViews(projectId));
    if (window.matchMedia("(max-width: 860px)").matches) {
      setLayerPanelOpen(false);
    }
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(GEOMETRY_STORAGE_KEY + ":" + projectId) ??
          "[]",
      );
      if (Array.isArray(stored)) setGeometries(stored);
    } catch {
      setGeometries([]);
    }
    setWorkspaceHydrated(true);
  }, [projectId]);

  useEffect(() => {
    if (!workspaceHydrated) return;
    try {
      window.localStorage.setItem(
        GEOMETRY_STORAGE_KEY + ":" + projectId,
        JSON.stringify(geometries),
      );
    } catch {
      setNotice("Le navigateur ne peut pas enregistrer les annotations.");
    }
  }, [geometries, workspaceHydrated, projectId]);

  useEffect(() => {
    if (!container.current || mapRef.current) return;
    setWorkerUrl("/assets/maplibre-gl-worker.mjs");
    let map: Map;
    try {
      map = new Map({
        container: container.current,
        style: basemapStyles.local,
        center: [9.25, 34.15],
        zoom: 5.7,
        maxZoom: 18,
        attributionControl: {},
        canvasContextAttributes: { preserveDrawingBuffer: true },
      });
    } catch {
      setMapError("La carte interactive nécessite WebGL.");
      return;
    }
    const resize = new ResizeObserver(() => map.resize());
    resize.observe(container.current);
    map.addControl(
      new NavigationControl({ visualizePitch: true }),
      "top-right",
    );

    map.once("load", () => {
      installLayers(map);
      pushHistory(map);
    });

    const onError = () => {
      setMapError("Une source cartographique n’a pas pu être chargée.");
    };

    const onMoveEnd = () => {
      if (suppressHistoryRef.current) {
        suppressHistoryRef.current = false;
        return;
      }
      pushHistory(map);
    };
    map.on("moveend", onMoveEnd);
    map.on("error", onError);
    mapRef.current = map;

    return () => {
      resize.disconnect();
      map.off("moveend", onMoveEnd);
      map.off("error", onError);
      map.remove();
      mapRef.current = null;
    };
    // installer une seule fois ; la synchronisation suivante passe par des effets ciblés.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource(LOCATION_SOURCE) as
      GeoJSONSource | undefined;
    source?.setData(locationCollection(locations, scoutedIds));
    if (
      selected &&
      !locations.some((location) => location.id === selected.id)
    ) {
      setSelected(locations[0] ?? null);
    }
  }, [locations, scoutedIds, selected]);

  useEffect(() => {
    const source = mapRef.current?.getSource(WORKSPACE_SOURCE) as
      GeoJSONSource | undefined;
    source?.setData(workspaceCollection());
  }, [workspaceCollection]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer("cine-locations-points")) return;
    map.setLayoutProperty(
      "cine-locations-points",
      "visibility",
      locationsVisible ? "visible" : "none",
    );
    if (map.getLayer("cine-location-labels")) {
      map.setLayoutProperty(
        "cine-location-labels",
        "visibility",
        locationsVisible ? "visible" : "none",
      );
    }
    if (map.getLayer("cine-locations-scouted")) {
      map.setLayoutProperty(
        "cine-locations-scouted",
        "visibility",
        locationsVisible && scoutedVisible ? "visible" : "none",
      );
    }
    map.setPaintProperty(
      "cine-locations-points",
      "circle-opacity",
      locationOpacity,
    );
  }, [locationOpacity, locationsVisible, scoutedVisible]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map?.getLayer("cine-governorates-fill")) return;
    for (const layerId of [
      "cine-governorates-fill",
      "cine-governorates-line",
    ]) {
      if (map.getLayer(layerId))
        map.setLayoutProperty(
          layerId,
          "visibility",
          adminVisible ? "visible" : "none",
        );
    }
    map.setPaintProperty(
      "cine-governorates-fill",
      "fill-opacity",
      0.3 * adminOpacity,
    );
    map.setPaintProperty(
      "cine-governorates-line",
      "line-opacity",
      adminOpacity,
    );
  }, [adminOpacity, adminVisible]);

  const selectWithin = useCallback(
    (polygon: LngLat[]) => {
      setSelectionResults(
        locations.filter((location) =>
          pointInPolygon([location.longitude, location.latitude], polygon),
        ),
      );
    },
    [locations],
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (["distance", "area", "polygon"].includes(tool))
      map.doubleClickZoom.disable();
    else map.doubleClickZoom.enable();
    const onClick = (event: MapMouseEvent) => {
      setContext(null);
      const point: LngLat = [event.lngLat.lng, event.lngLat.lat];
      if (tool === "navigate" || tool === "inspect") {
        if (!map.getLayer("cine-locations-points")) return;
        const features = map.queryRenderedFeatures(event.point, {
          layers: ["cine-locations-points"],
        });
        const id = String(features[0]?.properties?.id ?? "");
        const location = locations.find((item) => item.id === id);
        if (location) {
          setSelected(location);
          setSelectedAdmin(null);
          return;
        }
        if (map.getLayer("cine-governorates-fill")) {
          const territories = map.queryRenderedFeatures(event.point, {
            layers: ["cine-governorates-fill"],
          });
          const name = String(territories[0]?.properties?.shapeName ?? "");
          if (name) {
            setSelected(null);
            setSelectedAdmin(name);
          }
        }
        return;
      }

      if (tool === "annotate") {
        commitGeometry({
          id: crypto.randomUUID(),
          type: "Point",
          coordinates: point,
        });
        return;
      }

      const next = [...pointsRef.current, point];
      if (tool === "radius") {
        setToolPoints([point]);
        const polygon = circlePolygon(point, radius);
        commitGeometry({
          id: crypto.randomUUID(),
          type: "Polygon",
          coordinates: [polygon],
        });
        selectWithin(polygon);
        setToolPoints([]);
        return;
      }
      if (tool === "rectangle") {
        const capped = next.slice(-2);
        setToolPoints(capped);
        if (capped.length === 2) {
          const [a, b] = capped;
          const polygon: LngLat[] = [
            [a[0], a[1]],
            [b[0], a[1]],
            [b[0], b[1]],
            [a[0], b[1]],
            [a[0], a[1]],
          ];
          commitGeometry({
            id: crypto.randomUUID(),
            type: "Polygon",
            coordinates: [polygon],
          });
          selectWithin(polygon);
          setToolPoints([]);
        }
        return;
      }
      setToolPoints(next);
    };

    const onDoubleClick = (event: MapMouseEvent) => {
      if (!["distance", "area", "polygon"].includes(tool)) return;
      event.preventDefault();
      const points = pointsRef.current.filter((point, index, list) => {
        if (!index) return true;
        const previous = list[index - 1];
        return (
          Math.abs(previous[0] - point[0]) > 1e-7 ||
          Math.abs(previous[1] - point[1]) > 1e-7
        );
      });
      if (tool === "distance" && points.length > 1) {
        commitGeometry({
          id: crypto.randomUUID(),
          type: "LineString",
          coordinates: points,
        });
        setMeasurement(formatDistance(pathDistanceMeters(points)));
      }
      if ((tool === "area" || tool === "polygon") && points.length > 2) {
        const polygon = [...points, points[0]];
        commitGeometry({
          id: crypto.randomUUID(),
          type: "Polygon",
          coordinates: [polygon],
        });
        if (tool === "area")
          setMeasurement(formatArea(polygonAreaSquareMeters(points)));
        if (tool === "polygon") selectWithin(polygon);
      }
      setToolPoints([]);
    };

    const onContextMenu = (event: MapMouseEvent) => {
      event.preventDefault();
      const canvas = map.getCanvas().getBoundingClientRect();
      setContext({
        x: Math.max(8, Math.min(event.point.x, canvas.width - 205)),
        y: Math.max(8, Math.min(event.point.y, canvas.height - 125)),
        lngLat: [event.lngLat.lng, event.lngLat.lat],
      });
    };

    map.on("click", onClick);
    map.on("dblclick", onDoubleClick);
    map.on("contextmenu", onContextMenu);
    return () => {
      map.off("click", onClick);
      map.off("dblclick", onDoubleClick);
      map.off("contextmenu", onContextMenu);
      map.doubleClickZoom.enable();
    };
  }, [locations, radius, tool, selectWithin]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") {
        setContext(null);
        setSearchOpen(false);
        setToolsOpen(false);
        setToolPoints([]);
        if (tool !== "navigate") setTool("navigate");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tool]);

  function pushHistory(map: Map) {
    const center = map.getCenter();
    const next: SavedView = {
      id: crypto.randomUUID(),
      name: "History",
      center: [center.lng, center.lat],
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
      basemap,
      viewMode,
    };
    const current = historyRef.current[historyIndexRef.current];
    if (
      current &&
      Math.abs(current.center[0] - next.center[0]) < 0.0005 &&
      Math.abs(current.center[1] - next.center[1]) < 0.0005 &&
      Math.abs(current.zoom - next.zoom) < 0.05
    )
      return;
    historyRef.current = historyRef.current.slice(
      0,
      historyIndexRef.current + 1,
    );
    historyRef.current.push(next);
    historyIndexRef.current = historyRef.current.length - 1;
  }

  function navigateHistory(delta: -1 | 1) {
    const nextIndex = historyIndexRef.current + delta;
    const entry = historyRef.current[nextIndex];
    if (!entry || !mapRef.current) return;
    historyIndexRef.current = nextIndex;
    suppressHistoryRef.current = true;
    mapRef.current.easeTo({
      center: entry.center,
      zoom: entry.zoom,
      bearing: entry.bearing,
      pitch: entry.pitch,
      duration: 500,
    });
  }

  function commitGeometry(geometry: WorkspaceGeometry) {
    setGeometries((current) => [...current, geometry]);
    setRedoStack([]);
  }

  function activateTool(next: ToolMode) {
    setTool(next);
    setToolPoints([]);
    setMeasurement(null);
    if (!["rectangle", "polygon", "radius"].includes(next))
      setSelectionResults([]);
    setToolsOpen(false);
  }

  function undoGeometry() {
    const removed = geometries.at(-1);
    if (!removed) return;
    setGeometries(geometries.slice(0, -1));
    setRedoStack([...redoStack, removed]);
  }

  function redoGeometry() {
    const restored = redoStack.at(-1);
    if (!restored) return;
    setGeometries([...geometries, restored]);
    setRedoStack(redoStack.slice(0, -1));
  }

  function changeBasemap(next: BasemapMode) {
    const map = mapRef.current;
    if (!map || next === basemap || basemapLoading) return;
    const generation = ++styleGenerationRef.current;
    setMapError(null);
    setBasemapLoading(true);
    setBasemap(next);
    map.setStyle(basemapStyles[next], { diff: false });
    map.once("style.load", () => {
      if (generation !== styleGenerationRef.current) return;
      installLayers(map);
      if (viewMode === "3d") setTerrainEnabled(map, true);
      setBasemapLoading(false);
    });
    window.setTimeout(() => {
      if (generation === styleGenerationRef.current) setBasemapLoading(false);
    }, 6000);
  }

  function changeViewMode(next: ViewMode) {
    const map = mapRef.current;
    if (!map) return;
    setViewMode(next);
    transitionMapMode(map, next);
    if (map.isStyleLoaded()) {
      setTerrainEnabled(map, next === "3d");
    } else {
      map.once("style.load", () => setTerrainEnabled(map, next === "3d"));
    }
  }

  function flyTo(location: MapLocation) {
    setSelected(location);
    setSearchOpen(false);
    mapRef.current?.easeTo({
      center: [location.longitude, location.latitude],
      zoom: 11,
      duration: 700,
      essential: true,
    });
  }

  function fitTunisia() {
    mapRef.current?.fitBounds(
      [
        [7.35, 30.1],
        [11.7, 37.6],
      ],
      { padding: 40, duration: 700 },
    );
  }

  function saveCurrentView() {
    const map = mapRef.current;
    if (!map) return;
    const center = map.getCenter();
    const name = window
      .prompt("Nom de la vue", `Vue ${views.length + 1}`)
      ?.trim();
    if (!name) return;
    const view: SavedView = {
      id: crypto.randomUUID(),
      name: name.slice(0, 80),
      center: [center.lng, center.lat],
      zoom: map.getZoom(),
      bearing: map.getBearing(),
      pitch: map.getPitch(),
      basemap,
      viewMode,
      locationsVisible,
      scoutedVisible,
      locationOpacity,
      adminVisible,
      adminOpacity,
      geometries,
    };
    const next = [...views, view];
    try {
      window.localStorage.setItem(
        STORAGE_KEY + ":" + projectId,
        JSON.stringify(next),
      );
    } catch {
      setNotice("Le navigateur ne peut pas enregistrer les vues.");
      return;
    }
    setViews(next);
    setNotice("Vue sauvegardée");
  }

  function restoreView(view: SavedView) {
    const map = mapRef.current;
    if (!map) return;
    if (view.basemap !== basemap) changeBasemap(view.basemap);
    if (view.viewMode !== viewMode) changeViewMode(view.viewMode);
    setLocationsVisible(view.locationsVisible ?? true);
    setScoutedVisible(view.scoutedVisible ?? true);
    setLocationOpacity(view.locationOpacity ?? 1);
    setAdminVisible(view.adminVisible ?? true);
    setAdminOpacity(view.adminOpacity ?? 0.72);
    setGeometries(view.geometries ?? []);
    map.easeTo({
      center: view.center,
      zoom: view.zoom,
      bearing: view.bearing,
      pitch: view.pitch,
      duration: 650,
    });
  }

  function deleteView(viewId: string) {
    const next = views.filter((view) => view.id !== viewId);
    try {
      window.localStorage.setItem(
        STORAGE_KEY + ":" + projectId,
        JSON.stringify(next),
      );
    } catch {
      setNotice("Le navigateur ne peut pas enregistrer les vues.");
      return;
    }
    setViews(next);
  }

  function toggleScout(locationId: string) {
    onToggleScout(locationId);
    setNotice(
      scoutedIds.includes(locationId)
        ? "Lieu retiré du repérage"
        : "Lieu ajouté au repérage",
    );
  }

  function reloadBasemap() {
    const map = mapRef.current;
    if (!map) return;
    const generation = ++styleGenerationRef.current;
    setMapError(null);
    setBasemapLoading(true);
    map.setStyle(basemapStyles[basemap], { diff: false });
    map.once("style.load", () => {
      if (generation !== styleGenerationRef.current) return;
      installLayers(map);
      if (viewMode === "3d") setTerrainEnabled(map, true);
      setBasemapLoading(false);
    });
  }

  async function exportPng() {
    const canvas = mapRef.current?.getCanvas();
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("empty_export");
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `agora-reperage-${new Date().toISOString().slice(0, 10)}.png`;
      anchor.click();
      URL.revokeObjectURL(url);
      setNotice("Carte exportée");
    } catch {
      setNotice("Export impossible avec le fond de carte actuel");
    }
  }

  function exportGeoJson() {
    const payload: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [
        ...geometries.map(geometryFeature),
        ...locations
          .filter((location) => scoutedIds.includes(location.id))
          .map((location) => ({
            type: "Feature" as const,
            properties: {
              id: location.id,
              name: location.name,
              category: location.category,
              kind: "scouted-location",
            },
            geometry: {
              type: "Point" as const,
              coordinates: [location.longitude, location.latitude],
            },
          })),
      ],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/geo+json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `agora-reperage-${new Date().toISOString().slice(0, 10)}.geojson`;
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Données GeoJSON exportées");
  }

  async function toggleFullscreen() {
    const node = container.current?.parentElement;
    if (!node) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else await node.requestFullscreen();
  }

  return (
    <div className="map-workspace gis-workspace">
      <div
        ref={container}
        className="map-canvas"
        aria-label="Carte avancée des lieux de tournage"
      />

      <div className="gis-topbar">
        <button
          className="gis-search-trigger"
          onClick={() => setSearchOpen(true)}
        >
          ⌕ Rechercher un lieu
        </button>
        <div className="gis-nav-history">
          <button
            onClick={() => navigateHistory(-1)}
            aria-label="Vue précédente"
            title="Vue précédente"
          >
            ←
          </button>
          <button
            onClick={() => navigateHistory(1)}
            aria-label="Vue suivante"
            title="Vue suivante"
          >
            →
          </button>
          <button
            onClick={fitTunisia}
            aria-label="Recentrer sur la Tunisie"
            title="Recentrer sur la Tunisie"
          >
            ⌂
          </button>
        </div>
        <div className="gis-basemaps">
          {(["local", "plan", "neutral", "satellite"] as BasemapMode[]).map(
            (mode) => (
              <button
                key={mode}
                disabled={basemapLoading}
                className={basemap === mode ? "active" : ""}
                aria-pressed={basemap === mode}
                onClick={() => changeBasemap(mode)}
              >
                {mode === "local"
                  ? "Local"
                  : mode === "plan"
                    ? "Rues"
                    : mode === "neutral"
                      ? "Rues neutres"
                      : "Satellite"}
              </button>
            ),
          )}
        </div>
        <div className="gis-viewmode">
          <button
            className={viewMode === "2d" ? "active" : ""}
            aria-pressed={viewMode === "2d"}
            onClick={() => changeViewMode("2d")}
          >
            2D
          </button>
          <button
            className={viewMode === "3d" ? "active" : ""}
            aria-pressed={viewMode === "3d"}
            aria-label="3D avec relief en ligne"
            onClick={() => changeViewMode("3d")}
            title="Relief en ligne"
          >
            3D
          </button>
        </div>
      </div>

      <div className="gis-left-rail">
        <button
          className={layerPanelOpen ? "active" : ""}
          onClick={() => setLayerPanelOpen((value) => !value)}
          aria-label="Couches"
          title="Couches"
        >
          ☷
        </button>
        <button
          className={toolsOpen || tool !== "navigate" ? "active" : ""}
          onClick={() => setToolsOpen((value) => !value)}
          aria-label="Outils spatiaux"
          title="Outils spatiaux"
        >
          ⌖
        </button>
        <button
          onClick={saveCurrentView}
          aria-label="Sauvegarder la vue"
          title="Sauvegarder la vue"
        >
          ☆
        </button>
        <button
          onClick={exportPng}
          aria-label="Exporter en PNG"
          title="Exporter en PNG"
        >
          ⇩
        </button>
        <button
          onClick={exportGeoJson}
          aria-label="Exporter les données en GeoJSON"
          title="Exporter les données en GeoJSON"
        >
          G
        </button>
        <button
          onClick={toggleFullscreen}
          aria-label="Plein écran"
          title="Plein écran"
        >
          ⛶
        </button>
      </div>

      {layerPanelOpen && (
        <aside className="gis-layer-panel">
          <div className="gis-panel-title">
            <span>Couches</span>
            <button
              aria-label="Fermer les couches"
              onClick={() => setLayerPanelOpen(false)}
            >
              ×
            </button>
          </div>
          <label className="gis-layer-row">
            <input
              type="checkbox"
              checked={locationsVisible}
              onChange={(event) => setLocationsVisible(event.target.checked)}
            />
            <span>
              <b>Lieux de tournage</b>
              <small>{locations.length} entités</small>
            </span>
          </label>
          <label className="gis-layer-row">
            <input
              type="checkbox"
              checked={adminVisible}
              onChange={(event) => setAdminVisible(event.target.checked)}
            />
            <span>
              <b>Gouvernorats</b>
              <small>24 limites administratives · geoBoundaries</small>
            </span>
          </label>
          <label className="gis-opacity-row">
            <span>Opacité des limites</span>
            <input
              type="range"
              min="0.2"
              max="1"
              step="0.05"
              value={adminOpacity}
              onChange={(event) => setAdminOpacity(Number(event.target.value))}
            />
            <b>{Math.round(adminOpacity * 100)}%</b>
          </label>
          <label className="gis-opacity-row">
            <span>Opacité des lieux</span>
            <input
              type="range"
              min="0.15"
              max="1"
              step="0.05"
              value={locationOpacity}
              onChange={(event) =>
                setLocationOpacity(Number(event.target.value))
              }
            />
            <b>{Math.round(locationOpacity * 100)}%</b>
          </label>
          <label className="gis-layer-row">
            <input
              type="checkbox"
              checked={scoutedVisible}
              onChange={(event) => setScoutedVisible(event.target.checked)}
            />
            <span>
              <b>Repérage sauvegardé</b>
              <small>
                {scoutedIds.length} lieu{scoutedIds.length > 1 ? "x" : ""}
              </small>
            </span>
          </label>
          {views.length > 0 && (
            <div className="gis-saved-views">
              <span>Vues sauvegardées</span>
              {views.map((view) => (
                <div className="gis-saved-view-row" key={view.id}>
                  <button onClick={() => restoreView(view)}>{view.name}</button>
                  <button
                    onClick={() => deleteView(view.id)}
                    aria-label={`Supprimer ${view.name}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </aside>
      )}

      {toolsOpen && (
        <div className="gis-tools-menu">
          <div className="gis-tools-group">
            <span>Interaction</span>
            <button onClick={() => activateTool("inspect")}>Inspection</button>
            <button onClick={() => activateTool("annotate")}>Annotation</button>
          </div>
          <div className="gis-tools-group">
            <span>Mesurer</span>
            <button onClick={() => activateTool("distance")}>Distance</button>
            <button onClick={() => activateTool("area")}>Surface</button>
          </div>
          <div className="gis-tools-group">
            <span>Sélection</span>
            <button onClick={() => activateTool("rectangle")}>Rectangle</button>
            <button onClick={() => activateTool("polygon")}>Polygone</button>
            <button onClick={() => activateTool("radius")}>Rayon</button>
          </div>
        </div>
      )}

      {tool !== "navigate" && (
        <div
          className="gis-active-tool"
          style={{ bottom: selectionResults.length ? "32%" : 14 }}
        >
          <b>
            {tool === "inspect"
              ? "Inspection"
              : tool === "distance"
                ? "Mesure distance"
                : tool === "area"
                  ? "Mesure surface"
                  : tool === "rectangle"
                    ? "Sélection rectangle"
                    : tool === "polygon"
                      ? "Sélection polygone"
                      : tool === "radius"
                        ? "Sélection rayon"
                        : "Annotation"}
          </b>
          {tool === "radius" && (
            <select
              value={radius}
              onChange={(event) => setRadius(Number(event.target.value))}
            >
              {[250, 500, 1000, 2000, 5000].map((value) => (
                <option key={value} value={value}>
                  {value >= 1000 ? `${value / 1000} km` : `${value} m`}
                </option>
              ))}
            </select>
          )}
          {measurement && <output>{measurement}</output>}
          <button
            disabled={!geometries.length}
            onClick={undoGeometry}
            aria-label="Annuler la dernière géométrie"
          >
            ↶
          </button>
          <button
            disabled={!redoStack.length}
            onClick={redoGeometry}
            aria-label="Rétablir la dernière géométrie"
          >
            ↷
          </button>
          <button
            onClick={() => {
              setTool("navigate");
              setToolPoints([]);
            }}
          >
            Quitter ×
          </button>
        </div>
      )}

      {searchOpen && (
        <div
          className="gis-command-backdrop"
          onMouseDown={() => setSearchOpen(false)}
        >
          <div
            className="gis-command"
            role="dialog"
            aria-label="Recherche cartographique"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="gis-command-input">
              <span>⌕</span>
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Nom, environnement ou coordonnées"
                placeholder="Lieu, environnement, coordonnées…"
              />
              <kbd>ESC</kbd>
            </div>
            <div className="gis-command-results">
              {coordinateSearch && (
                <button
                  onClick={() => {
                    mapRef.current?.easeTo({
                      center: [
                        coordinateSearch.longitude,
                        coordinateSearch.latitude,
                      ],
                      zoom: 13,
                      duration: 650,
                    });
                    setSearchOpen(false);
                  }}
                >
                  <span>
                    <b>Coordonnées</b>
                    <small>
                      {coordinateSearch.latitude.toFixed(5)},{" "}
                      {coordinateSearch.longitude.toFixed(5)}
                    </small>
                  </span>
                  <strong>⌖</strong>
                </button>
              )}
              {filteredSearch.map((location) => (
                <button key={location.id} onClick={() => flyTo(location)}>
                  <span>
                    <b>{location.name}</b>
                    <small>{location.category}</small>
                  </span>
                  {scoutedIds.includes(location.id) && <small>Repérage</small>}
                </button>
              ))}
              {!filteredSearch.length && !coordinateSearch && (
                <div className="empty-state">Aucun lieu correspondant.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {context && (
        <div
          className="gis-context-menu"
          style={{ left: context.x, top: context.y }}
        >
          <small>
            {context.lngLat[1].toFixed(5)}, {context.lngLat[0].toFixed(5)}
          </small>
          <button
            onClick={() => {
              navigator.clipboard?.writeText(
                `${context.lngLat[1].toFixed(6)}, ${context.lngLat[0].toFixed(6)}`,
              );
              setContext(null);
            }}
          >
            Copier les coordonnées
          </button>
          <button
            onClick={() => {
              mapRef.current?.easeTo({ center: context.lngLat, duration: 450 });
              setContext(null);
            }}
          >
            Centrer ici
          </button>
          <button
            onClick={() => {
              commitGeometry({
                id: crypto.randomUUID(),
                type: "Point",
                coordinates: context.lngLat,
              });
              setContext(null);
            }}
          >
            Ajouter une annotation
          </button>
        </div>
      )}

      {selected && (
        <aside className="location-panel gis-inspector">
          <div className="location-panel-head">
            <div>
              <span className="eyebrow">Inspection du lieu</span>
              <h2>{selected.name}</h2>
              <p>{selected.category}</p>
            </div>
          </div>
          <p className="location-description">{selected.description}</p>
          <p className="gis-coordinates">
            {selected.latitude.toFixed(4)}, {selected.longitude.toFixed(4)}
          </p>
          <div className="location-actions">
            <button className="secondary" onClick={() => flyTo(selected)}>
              Centrer
            </button>
            <button
              className="primary"
              type="button"
              onClick={() => toggleScout(selected.id)}
            >
              {scoutedIds.includes(selected.id)
                ? "Retirer du repérage"
                : "Ajouter au repérage"}
            </button>
          </div>
        </aside>
      )}

      {!selected && selectedAdmin && (
        <aside className="location-panel gis-inspector">
          <span className="eyebrow">Territoire administratif</span>
          <h2>{selectedAdmin}</h2>
          <p className="location-description">
            Gouvernorat sélectionné. Utilisez les outils de mesure ou de
            sélection pour analyser les lieux de tournage à l’intérieur de ce
            territoire.
          </p>
          <div className="source-row">
            <span>Limites : geoBoundaries · données ouvertes</span>
          </div>
        </aside>
      )}

      {selectionResults.length > 0 && (
        <div className="gis-selection-drawer">
          <div>
            <b>
              {selectionResults.length} lieu
              {selectionResults.length > 1 ? "x" : ""} sélectionné
              {selectionResults.length > 1 ? "s" : ""}
            </b>
            <button onClick={() => setSelectionResults([])}>×</button>
          </div>
          <div>
            {selectionResults.map((location) => (
              <button key={location.id} onClick={() => flyTo(location)}>
                {location.name}
                <span>{location.category}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {notice && (
        <button className="gis-toast" onClick={() => setNotice(null)}>
          {notice}
        </button>
      )}
      {mapError && (
        <div className="gis-map-error" role="alert">
          <span>{mapError}</span>
          <button onClick={reloadBasemap}>Réessayer</button>
        </div>
      )}
    </div>
  );
}
