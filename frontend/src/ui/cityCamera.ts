/**
 * Model-agnostic camera math for the City map. A camera is null at fit, or a bounded zoom plus a
 * scene-space center. The rendered SVG viewBox and the HTML label overlay both derive from the
 * same returned box, so hit geometry and labels always match the visible camera.
 */

export interface CityCameraPoint {
  x: number;
  y: number;
}

export interface CityCameraBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CityCameraState {
  zoom: number;
  centerX: number;
  centerY: number;
}

export const CITY_CAMERA_MIN_ZOOM = 1;
export const CITY_CAMERA_MAX_ZOOM = 2.5;
export const CITY_CAMERA_ZOOM_STEP = 0.5;
/** Fraction of the visible viewport moved by one pan button or arrow key. */
export const CITY_CAMERA_PAN_FRACTION = 0.2;
/** Mouse/pen drag distance before a background press becomes a pan. */
export const CITY_CAMERA_DRAG_SLOP_PX = 6;

const FIT_EPSILON = 1e-6;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const round3 = (value: number): number => Math.round(value * 1000) / 1000;

function clampCenter(
  base: CityCameraBox,
  zoom: number,
  centerX: number,
  centerY: number,
): { centerX: number; centerY: number } {
  const halfWidth = base.width / (2 * zoom);
  const halfHeight = base.height / (2 * zoom);
  return {
    centerX: round3(clamp(centerX, base.x + halfWidth, base.x + base.width - halfWidth)),
    centerY: round3(clamp(centerY, base.y + halfHeight, base.y + base.height - halfHeight)),
  };
}

function makeCamera(
  base: CityCameraBox,
  zoom: number,
  centerX: number,
  centerY: number,
): CityCameraState {
  const center = clampCenter(base, zoom, centerX, centerY);
  return { zoom: round3(zoom), centerX: center.centerX, centerY: center.centerY };
}

/** True when the camera is absent or at the full-map fit state. */
export function isCityCameraFit(camera: CityCameraState | null | undefined): boolean {
  return !camera || !finite(camera.zoom) || camera.zoom <= CITY_CAMERA_MIN_ZOOM + FIT_EPSILON;
}

/** The exact SVG viewBox for the base fit box and camera, clamped inside the base box. */
export function cityCameraViewBox(
  base: CityCameraBox,
  camera: CityCameraState | null | undefined,
): CityCameraBox {
  if (isCityCameraFit(camera) || !camera) return { ...base };
  const zoom = clamp(camera.zoom, CITY_CAMERA_MIN_ZOOM, CITY_CAMERA_MAX_ZOOM);
  const cx = finite(camera.centerX) ? camera.centerX : base.x + base.width / 2;
  const cy = finite(camera.centerY) ? camera.centerY : base.y + base.height / 2;
  const center = clampCenter(base, zoom, cx, cy);
  const width = base.width / zoom;
  const height = base.height / zoom;
  return {
    x: center.centerX - width / 2,
    y: center.centerY - height / 2,
    width,
    height,
  };
}

/** Zoom toward an anchor (selected site/relationship) or the current view center. */
export function zoomCityCamera(
  base: CityCameraBox,
  camera: CityCameraState | null | undefined,
  nextZoom: number,
  anchor: CityCameraPoint | null = null,
): CityCameraState | null {
  const zoom = clamp(
    finite(nextZoom) ? nextZoom : CITY_CAMERA_MIN_ZOOM,
    CITY_CAMERA_MIN_ZOOM,
    CITY_CAMERA_MAX_ZOOM,
  );
  if (zoom <= CITY_CAMERA_MIN_ZOOM + FIT_EPSILON) return null;
  const currentZoom = isCityCameraFit(camera)
    ? CITY_CAMERA_MIN_ZOOM
    : clamp(camera!.zoom, CITY_CAMERA_MIN_ZOOM, CITY_CAMERA_MAX_ZOOM);
  const view = cityCameraViewBox(base, camera);
  const centerX = view.x + view.width / 2;
  const centerY = view.y + view.height / 2;
  const focus = anchor && finite(anchor.x) && finite(anchor.y) ? anchor : { x: centerX, y: centerY };
  const ratio = currentZoom / zoom;
  return makeCamera(
    base,
    zoom,
    focus.x + (centerX - focus.x) * ratio,
    focus.y + (centerY - focus.y) * ratio,
  );
}

/** Pan by a fraction of the visible viewport; positive moves the viewport right/down. */
export function panCityCamera(
  base: CityCameraBox,
  camera: CityCameraState | null | undefined,
  dxFraction: number,
  dyFraction: number,
): CityCameraState | null {
  if (isCityCameraFit(camera) || !camera) return null;
  const zoom = clamp(camera.zoom, CITY_CAMERA_MIN_ZOOM, CITY_CAMERA_MAX_ZOOM);
  const view = cityCameraViewBox(base, camera);
  const dx = finite(dxFraction) ? dxFraction : 0;
  const dy = finite(dyFraction) ? dyFraction : 0;
  return makeCamera(
    base,
    zoom,
    view.x + view.width / 2 + view.width * dx,
    view.y + view.height / 2 + view.height * dy,
  );
}

/** Pan just enough to bring a target box into the zoomed view with a screen-space margin. */
export function revealCityCamera(
  base: CityCameraBox,
  camera: CityCameraState | null | undefined,
  target: CityCameraBox,
  margin = 0,
): CityCameraState | null {
  if (isCityCameraFit(camera) || !camera) return null;
  const zoom = clamp(camera.zoom, CITY_CAMERA_MIN_ZOOM, CITY_CAMERA_MAX_ZOOM);
  const view = cityCameraViewBox(base, camera);
  const padX = Math.min(Math.max(0, finite(margin) ? margin : 0), view.width * 0.4);
  const padY = Math.min(Math.max(0, finite(margin) ? margin : 0), view.height * 0.4);
  let centerX = view.x + view.width / 2;
  let centerY = view.y + view.height / 2;

  if (target.width + padX * 2 >= view.width) {
    centerX = target.x + target.width / 2;
  } else if (target.x < view.x + padX) {
    centerX = target.x - padX + view.width / 2;
  } else if (target.x + target.width > view.x + view.width - padX) {
    centerX = target.x + target.width + padX - view.width / 2;
  }

  if (target.height + padY * 2 >= view.height) {
    centerY = target.y + target.height / 2;
  } else if (target.y < view.y + padY) {
    centerY = target.y - padY + view.height / 2;
  } else if (target.y + target.height > view.y + view.height - padY) {
    centerY = target.y + target.height + padY - view.height / 2;
  }

  return makeCamera(base, zoom, centerX, centerY);
}

/** Bounding box of scene points, optionally padded; used to reveal a whole relationship. */
export function cityCameraPointsBox(
  points: readonly CityCameraPoint[],
  padding = 0,
): CityCameraBox {
  const valid = points.filter((point) => finite(point.x) && finite(point.y));
  const pad = Math.max(0, finite(padding) ? padding : 0);
  if (valid.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
  const xs = valid.map((point) => point.x);
  const ys = valid.map((point) => point.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    x: minX - pad,
    y: minY - pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  };
}

/** Validate a remembered camera; anything invalid or at fit becomes null. */
export function sanitizeCityCamera(
  raw: unknown,
  base: CityCameraBox,
): CityCameraState | null {
  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const data = raw as Record<string, unknown>;
  if (!finite(data.zoom) || !finite(data.centerX) || !finite(data.centerY)) return null;
  const zoom = clamp(data.zoom, CITY_CAMERA_MIN_ZOOM, CITY_CAMERA_MAX_ZOOM);
  if (zoom <= CITY_CAMERA_MIN_ZOOM + FIT_EPSILON) return null;
  return makeCamera(base, zoom, data.centerX, data.centerY);
}

/** Stable comparison so no-op pans/reveals do not touch the DOM or memory snapshot. */
export function sameCityCamera(
  a: CityCameraState | null | undefined,
  b: CityCameraState | null | undefined,
): boolean {
  if (isCityCameraFit(a) && isCityCameraFit(b)) return true;
  if (!a || !b) return false;
  return (
    Math.abs(a.zoom - b.zoom) < FIT_EPSILON &&
    Math.abs(a.centerX - b.centerX) < 1e-3 &&
    Math.abs(a.centerY - b.centerY) < 1e-3
  );
}
