import type { Map } from 'maplibre-gl';

export type ViewMode = '2d' | '3d';
export const DEFAULT_3D_PITCH = 50;
export const DEFAULT_3D_BEARING = -8;
export const MAX_ALLOWED_PITCH = 70;

export function configureCameraForMode(map: Map, mode: ViewMode = '3d'): void {
  try {
    map.setMaxPitch(mode === '3d' ? MAX_ALLOWED_PITCH : 0);
    if (mode === '3d') {
      map.dragRotate?.enable();
      map.touchPitch?.enable();
    } else {
      map.dragRotate?.disable();
      map.touchPitch?.disable();
    }
    map.keyboard?.enable();
  } catch (error) {
    console.warn('Unable to configure map camera', error);
  }
}

export function transitionMapMode(map: Map, mode: ViewMode): void {
  configureCameraForMode(map, mode);
  map.easeTo({
    pitch: mode === '3d' ? DEFAULT_3D_PITCH : 0,
    bearing: mode === '3d' ? DEFAULT_3D_BEARING : map.getBearing(),
    duration: 650,
    essential: true,
  });
}
