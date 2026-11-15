import type { StyleSpecification } from "maplibre-gl";

export type BasemapMode = "local" | "plan" | "neutral" | "satellite";

export const basemapStyles: Record<BasemapMode, StyleSpecification> = {
  local: {
    version: 8,
    sources: {},
    layers: [
      {
        id: "background",
        type: "background",
        paint: { "background-color": "#c6d8dc" },
      },
    ],
  },
  plan: {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [{ id: "osm", type: "raster", source: "osm" }],
  },
  neutral: {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "© OpenStreetMap contributors",
      },
    },
    layers: [
      {
        id: "osm-neutral",
        type: "raster",
        source: "osm",
        paint: {
          "raster-saturation": -0.92,
          "raster-contrast": -0.08,
          "raster-brightness-max": 0.96,
        },
      },
    ],
  },
  satellite: {
    version: 8,
    sources: {
      imagery: {
        type: "raster",
        tiles: [
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        ],
        tileSize: 256,
        attribution: "Tiles © Esri",
      },
    },
    layers: [{ id: "imagery", type: "raster", source: "imagery" }],
  },
};

export const osmRasterStyle = basemapStyles.plan;
