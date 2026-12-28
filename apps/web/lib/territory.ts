import { distanceMeters, type LngLat } from "@cine/map-engine";
import type { Feature, FeatureCollection, Geometry, Position } from "geojson";

export const maxTerritoryFileBytes = 8 * 1024 * 1024;
const maxFeatures = 5_000;
const maxPositions = 300_000;

export type TerritoryEvidence = {
  name: string;
  source: string;
  url?: string;
  release?: string;
  rights: string;
  note?: string;
};

type Attributes = Record<string, string | number | boolean | null>;
export type TerritoryFeature = Feature<Geometry, Attributes>;
export type TerritoryLayer = {
  id: string;
  evidence: TerritoryEvidence;
  sha256: string;
  features: TerritoryFeature[];
};

export type Scout = { id: string; name: string; coordinates: LngLat };

export const governorateEvidence: TerritoryEvidence = {
  name: "Governorates of Tunisia",
  source: "geoBoundaries · OpenStreetMap and Wambacher",
  url: "https://github.com/wmgeolab/geoBoundaries/tree/9469f09/releaseData/gbOpen/TUN/ADM1",
  release: "2017 · simplified ADM1 · TUN-ADM1-13205935",
  rights: "ODbL 1.0 · © OpenStreetMap contributors",
  note: "Simplified reference borders. For filming permits, confirm the jurisdiction with the competent authority.",
};

export const governorateChecksums = new Set([
  "9451e4f3b33c0d96bd41388577a012463add48ff4e98310806370fd171316232",
  "c8961d7e933079295bdec215c4783c93774696f0600419a2f11779d81f8fb885",
]);

export function isPosition(value: unknown): value is Position {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    value.length <= 3 &&
    value.every((part) => typeof part === "number" && Number.isFinite(part)) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 90
  );
}

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseFeatures(value: unknown): TerritoryFeature[] {
  if (
    !record(value) ||
    value.type !== "FeatureCollection" ||
    !Array.isArray(value.features)
  ) {
    throw new Error("The file must contain a GeoJSON FeatureCollection.");
  }
  if (value.crs !== undefined) {
    const crs = value.crs;
    const name = record(crs) && record(crs.properties) && crs.properties.name;
    if (name !== "urn:ogc:def:crs:OGC:1.3:CRS84" && name !== "OGC:CRS84") {
      throw new Error("The file must use WGS84 (longitude, latitude).");
    }
  }
  if (!value.features.length || value.features.length > maxFeatures) {
    throw new Error("The file must contain 1 to 5,000 features.");
  }

  let positionCount = 0;
  function validatePosition(raw: unknown): raw is Position {
    if (++positionCount > maxPositions)
      throw new Error("The layer has more than 300,000 positions.");
    return isPosition(raw);
  }
  const multi = (
    raw: unknown,
    test: (part: unknown) => boolean,
    min = 1,
  ): raw is unknown[] =>
    Array.isArray(raw) && raw.length >= min && raw.every(test);
  const line = (raw: unknown) => multi(raw, validatePosition, 2);
  const ring = (raw: unknown) => {
    if (!multi(raw, validatePosition, 4)) return false;
    const first = raw[0] as Position;
    const last = raw[raw.length - 1] as Position;
    return (
      first.length === last.length &&
      first.every((item, index) => item === last[index])
    );
  };
  const polygon = (raw: unknown) => multi(raw, ring);

  return value.features.map((raw: unknown, index: number) => {
    if (!record(raw) || raw.type !== "Feature" || !record(raw.geometry)) {
      throw new Error(`Feature ${index + 1} has no usable geometry.`);
    }
    const { type, coordinates } = raw.geometry;
    let valid: boolean;
    switch (type) {
      case "Point":
        valid = validatePosition(coordinates);
        break;
      case "MultiPoint":
        valid = multi(coordinates, validatePosition);
        break;
      case "LineString":
        valid = line(coordinates);
        break;
      case "MultiLineString":
        valid = multi(coordinates, line);
        break;
      case "Polygon":
        valid = polygon(coordinates);
        break;
      case "MultiPolygon":
        valid = multi(coordinates, polygon);
        break;
      default:
        throw new Error(
          `Geometry type not supported for feature ${index + 1}.`,
        );
    }
    if (!valid)
      throw new Error(`Invalid WGS84 coordinates for feature ${index + 1}.`);
    if (raw.properties !== null && !record(raw.properties)) {
      throw new Error(`Invalid GeoJSON properties for feature ${index + 1}.`);
    }
    const properties: Attributes = Object.fromEntries(
      Object.entries(raw.properties ?? {}).filter(
        (entry): entry is [string, Attributes[string]] => {
          const value = entry[1];
          return (
            value === null ||
            typeof value === "string" ||
            typeof value === "boolean" ||
            (typeof value === "number" && Number.isFinite(value))
          );
        },
      ),
    );
    return {
      type: "Feature",
      geometry: { type, coordinates } as Geometry,
      properties,
    };
  });
}

export async function readTerritoryLayer(
  data: ArrayBuffer,
  evidence: TerritoryEvidence,
  id?: string,
): Promise<TerritoryLayer> {
  if (data.byteLength > maxTerritoryFileBytes)
    throw new Error("The file must be 8 MiB at most.");
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch {
    throw new Error("Select a GeoJSON file encoded in UTF-8.");
  }
  const features = parseFeatures(value);
  if (!globalThis.crypto?.subtle)
    throw new Error("Open Agora on localhost or over HTTPS to check the file.");
  const digest = await crypto.subtle.digest("SHA-256", data);
  const sha256 = Array.from(new Uint8Array(digest), (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
  return { id: id ?? sha256, evidence, sha256, features };
}

export function featureName(feature: TerritoryFeature, index: number) {
  for (const key of [
    "name_fr",
    "name",
    "name",
    "shapeName",
    "adm2_name",
    "label",
    "code",
    "id",
  ]) {
    const label = feature.properties[key];
    if (typeof label === "string" && label.trim()) return label.trim();
    if (typeof label === "number") return String(label);
  }
  return `Feature ${index + 1}`;
}

function servicePositions(geometry: Geometry): Position[] {
  if (geometry.type === "Point") return [geometry.coordinates];
  if (geometry.type === "MultiPoint") return geometry.coordinates;
  return [];
}

export const hasServicePoints = (layer: TerritoryLayer) =>
  layer.features.some(({ geometry }) => servicePositions(geometry).length > 0);

export function nearestService(scout: Scout, layer: TerritoryLayer) {
  let closest:
    { index: number; meters: number; coordinates: LngLat } | undefined;
  for (const [index, feature] of layer.features.entries()) {
    for (const [lon, lat] of servicePositions(feature.geometry)) {
      const coordinates: LngLat = [lon, lat];
      // Floating point rounding in the haversine formula can go above 1 at the antipodes.
      const meters = distanceMeters(scout.coordinates, coordinates);
      const distance = Number.isFinite(meters) ? meters : Math.PI * 6_371_008.8;
      if (!closest || distance < closest.meters)
        closest = { index, coordinates, meters: distance };
    }
  }
  return closest;
}

export type FeatureSelection = { layerId: string; index: number };

export function mapFeatures(layers: TerritoryLayer[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: layers.flatMap((layer) =>
      layer.features.map((feature, index): Feature => ({
        type: "Feature",
        geometry: feature.geometry,
        properties: {
          layerId: layer.id,
          index,
          builtin: layer.id === "governorates",
        },
      })),
    ),
  };
}
