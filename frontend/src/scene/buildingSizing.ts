export interface BuildingBufferSize {
  readonly width: number;
  readonly height: number;
  /** Device-pixel ratio applied before the cap (1..1.5). The renderer owns ratio 1. */
  readonly ratio: number;
}

export const BUILDING_MAX_BUFFER_SIDE = 2048;
export const BUILDING_MAX_PIXEL_RATIO = 1.5;

/**
 * The building scene owns one explicit device-pixel buffer. The WebGL renderer runs at pixel
 * ratio 1 and draws into exactly this many pixels, so Retina/mobile devices never multiply the
 * pixel ratio twice (renderer.setSize would otherwise scale a pre-scaled buffer again).
 */
export function buildingBufferSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maxSide: number = BUILDING_MAX_BUFFER_SIDE,
  maxRatio: number = BUILDING_MAX_PIXEL_RATIO,
): BuildingBufferSize {
  const safeW = Number.isFinite(cssWidth) ? Math.max(1, cssWidth) : 1;
  const safeH = Number.isFinite(cssHeight) ? Math.max(1, cssHeight) : 1;
  const rawDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const ratio = Math.min(maxRatio, Math.max(1, rawDpr));
  const limit = Math.max(1, Math.floor(maxSide));
  let width = Math.max(1, Math.round(safeW * ratio));
  let height = Math.max(1, Math.round(safeH * ratio));
  if (width > limit) {
    height = Math.max(1, Math.round((height * limit) / width));
    width = limit;
  }
  if (height > limit) {
    width = Math.max(1, Math.round((width * limit) / height));
    height = limit;
  }
  return { width, height, ratio };
}
