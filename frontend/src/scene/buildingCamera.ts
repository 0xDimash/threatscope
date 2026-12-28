import { PerspectiveCamera, Spherical, Vector3 } from 'three';
import type { BuildingModel } from './buildingModel';

export interface BuildingCameraPose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface BuildingBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface ScreenMargins {
  /** Maximum |NDC x| used by the fit (1 = edge of the canvas). */
  x: number;
  /** Maximum |NDC y| used by the fit (1 = edge of the canvas). */
  y: number;
}

export const BUILDING_CAMERA_LIMITS = {
  minDistance: 2.2,
  // Large enough that tall portrait views (down to aspect 0.28) fit without being clamped.
  maxDistance: 260,
  minPolar: 0.14,
  maxPolar: Math.PI * 0.48,
} as const;

export const BUILDING_FOV = 38;

/** Longest single camera-transition step; only guards against huge jumps after a hidden tab. */
export const MAX_TRANSITION_STEP_SECONDS = 0.5;

/**
 * Advances a timed camera transition using real wall-clock seconds, so a slow device finishes
 * a transition in the same real time as a fast one (a capped "frame delta" stretched 0.6s
 * animations at low FPS). `rawDeltaSeconds` is clamped only for tab-pause spikes.
 */
export function advanceTransitionProgress(
  progress: number,
  rawDeltaSeconds: number,
  durationSeconds: number,
): number {
  if (!(durationSeconds > 0)) return 1;
  const safeDelta = Number.isFinite(rawDeltaSeconds) ? Math.max(0, rawDeltaSeconds) : 0;
  const step = Math.min(MAX_TRANSITION_STEP_SECONDS, safeDelta);
  return Math.min(1, Math.max(0, progress + step / durationSeconds));
}

/** Diagonal view direction: slightly from above, front-right. Narrow/portrait views tilt more top-down. */
export function buildingCameraDirection(aspect: number): Vector3 {
  const narrow = aspect < 0.95;
  return new Vector3(narrow ? 0.3 : 0.44, narrow ? 0.95 : 0.74, narrow ? 0.8 : 0.94).normalize();
}

/**
 * Lower, more frontal overview angle used for a cross-floor illustrative route in the whole-
 * building view, so vertically stacked floors separate on screen instead of covering each other.
 */
export function evidenceCameraDirection(aspect: number): Vector3 {
  const narrow = aspect < 0.95;
  return new Vector3(narrow ? 0.26 : 0.38, narrow ? 0.7 : 0.56, narrow ? 0.86 : 1.0).normalize();
}

/** Margins keep the model clear of shell chrome while filling the canvas without clipping. */
export function buildingMargins(aspect: number): ScreenMargins {
  if (aspect < 0.8) return { x: 0.9, y: 0.72 };
  if (aspect < 1.25) return { x: 0.92, y: 0.82 };
  return { x: 0.94, y: 0.9 };
}

export function boxCenter(box: BuildingBox): Vector3 {
  return new Vector3((box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2, (box.minZ + box.maxZ) / 2);
}

/** Fit points for the whole-building overview: each floor's slab corners plus tag/caption space. */
export function buildingOverviewFitPoints(model: BuildingModel): Vector3[] {
  const points: Vector3[] = [];
  const halfW = model.bounds.width / 2 + 0.15;
  const halfD = model.bounds.depth / 2 + 0.15;
  for (const floor of model.floors) {
    for (const x of [-halfW, halfW]) {
      for (const y of [floor.elevation - 0.35, floor.elevation + 2.3]) {
        for (const z of [-halfD, halfD]) points.push(new Vector3(x, y, z));
      }
    }
    // Reserve the right-hand side for the floor tag pill.
    points.push(new Vector3(halfW + 1.4, floor.elevation + 0.42, 1.0));
  }
  const top = model.floors[model.floors.length - 1];
  if (top) points.push(new Vector3(0, top.elevation + 3.7, 0)); // caption row above the stack
  return points;
}

export function boxCorners(box: BuildingBox): Vector3[] {
  const out: Vector3[] = [];
  for (const x of [box.minX, box.maxX]) {
    for (const y of [box.minY, box.maxY]) {
      for (const z of [box.minZ, box.maxZ]) out.push(new Vector3(x, y, z));
    }
  }
  return out;
}

function poseFits(
  camera: PerspectiveCamera,
  target: Vector3,
  direction: Vector3,
  corners: readonly Vector3[],
  distance: number,
  margins: ScreenMargins,
): boolean {
  camera.position.copy(target).addScaledVector(direction, distance);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  for (const corner of corners) {
    const projected = corner.clone().project(camera);
    if (Math.abs(projected.x) > margins.x || Math.abs(projected.y) > margins.y || projected.z > 1 || projected.z < -1) {
      return false;
    }
  }
  return true;
}

/**
 * Smallest camera distance along `direction` that keeps all points inside the safe screen
 * margins for this aspect ratio. Pure Three.js math, no DOM.
 */
export function fitPoseToPoints(
  points: readonly Vector3[],
  aspect: number,
  fov = BUILDING_FOV,
  direction: Vector3 = buildingCameraDirection(aspect),
  margins: ScreenMargins = buildingMargins(aspect),
): BuildingCameraPose {
  if (points.length === 0) {
    return fitPose({ minX: -1, maxX: 1, minY: -1, maxY: 1, minZ: -1, maxZ: 1 }, aspect, fov, direction, margins);
  }
  const safeAspect = Number.isFinite(aspect) && aspect > 0.05 ? aspect : 1;
  // Generous far plane for the search only; the search bound (hi) may be farther than the
  // fitted result, and a clipped far plane would reject valid close fits.
  const camera = new PerspectiveCamera(fov, safeAspect, 0.1, 2000);
  const bounds = points.reduce(
    (acc, p) => ({
      minX: Math.min(acc.minX, p.x),
      maxX: Math.max(acc.maxX, p.x),
      minY: Math.min(acc.minY, p.y),
      maxY: Math.max(acc.maxY, p.y),
      minZ: Math.min(acc.minZ, p.z),
      maxZ: Math.max(acc.maxZ, p.z),
    }),
    { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity },
  );
  const target = boxCenter(bounds);
  const dir = direction.clone().normalize();
  let lo: number = BUILDING_CAMERA_LIMITS.minDistance;
  let hi: number = BUILDING_CAMERA_LIMITS.maxDistance * 1.5;
  if (!poseFits(camera, target, dir, points, hi, margins)) {
    return {
      position: target.clone().addScaledVector(dir, hi).toArray() as [number, number, number],
      target: target.toArray() as [number, number, number],
    };
  }
  for (let i = 0; i < 30; i += 1) {
    const mid = (lo + hi) / 2;
    if (poseFits(camera, target, dir, points, mid, margins)) hi = mid;
    else lo = mid;
  }
  return {
    position: target.clone().addScaledVector(dir, hi).toArray() as [number, number, number],
    target: target.toArray() as [number, number, number],
  };
}

/** Box convenience wrapper around `fitPoseToPoints`. */
export function fitPose(
  box: BuildingBox,
  aspect: number,
  fov = BUILDING_FOV,
  direction: Vector3 = buildingCameraDirection(aspect),
  margins: ScreenMargins = buildingMargins(aspect),
): BuildingCameraPose {
  return fitPoseToPoints(boxCorners(box), aspect, fov, direction, margins);
}

/** One keyboard step around the orbit target (arrows orbit, +/- zoom). Home stays with resetView. */
export function stepBuildingCameraKey(key: string, pose: BuildingCameraPose): BuildingCameraPose | null {
  const offset = new Vector3(...pose.position).sub(new Vector3(...pose.target));
  const spherical = new Spherical().setFromVector3(offset);
  const ROTATE = 0.16;
  const ZOOM = 0.88;
  switch (key) {
    case 'ArrowLeft':
      spherical.theta += ROTATE;
      break;
    case 'ArrowRight':
      spherical.theta -= ROTATE;
      break;
    case 'ArrowUp':
      spherical.phi = Math.max(BUILDING_CAMERA_LIMITS.minPolar, spherical.phi - ROTATE);
      break;
    case 'ArrowDown':
      spherical.phi = Math.min(BUILDING_CAMERA_LIMITS.maxPolar, spherical.phi + ROTATE);
      break;
    case '+':
    case '=':
      spherical.radius = Math.max(BUILDING_CAMERA_LIMITS.minDistance, spherical.radius * ZOOM);
      break;
    case '-':
    case '_':
      spherical.radius = Math.min(BUILDING_CAMERA_LIMITS.maxDistance, spherical.radius / ZOOM);
      break;
    default:
      return null;
  }
  spherical.makeSafe();
  spherical.radius = Math.min(BUILDING_CAMERA_LIMITS.maxDistance, Math.max(BUILDING_CAMERA_LIMITS.minDistance, spherical.radius));
  spherical.phi = Math.min(BUILDING_CAMERA_LIMITS.maxPolar, Math.max(BUILDING_CAMERA_LIMITS.minPolar, spherical.phi));
  const next = new Vector3().setFromSpherical(spherical).add(new Vector3(...pose.target));
  return { position: next.toArray() as [number, number, number], target: [...pose.target] };
}
