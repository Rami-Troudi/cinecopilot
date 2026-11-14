import type { Map } from 'maplibre-gl';

export const TERRAIN_SOURCE_ID = 'cine-terrain-dem';

export function ensureTerrain(map: Map): void {
  if (!map.getSource(TERRAIN_SOURCE_ID)) {
    map.addSource(TERRAIN_SOURCE_ID, {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 14,
      encoding: 'terrarium',
      attribution: 'Elevation tiles: AWS Terrain Tiles',
    });
  }
}

export function setTerrainEnabled(map: Map, enabled: boolean): void {
  try {
    if (!enabled) {
      map.setTerrain(null);
      return;
    }
    ensureTerrain(map);
    map.setTerrain({ source: TERRAIN_SOURCE_ID, exaggeration: 1.15 });
  } catch (error) {
    console.warn('Unable to update terrain state', error);
  }
}
