import { PerspectiveCamera, Spherical, Vector3 } from 'three';
import type { BuildingFloor, BuildingModel, BuildingRoom } from './buildingModel';
import { roomWorldBounds } from './buildingModel';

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

export interface BuildingCameraLimitSet {
  minDistance: number;
  maxDistance: number;
  minPolar: number;
  maxPolar: number;
}

export interface BuildingFootprint {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const BUILDING_CAMERA_LIMITS: BuildingCameraLimitSet = {
  minDistance: 2.2,
  // Large enough that tall portrait views (down to aspect 0.28) fit without being clamped.
  maxDistance: 260,
  minPolar: 0.14,
  maxPolar: Math.PI * 0.48,
};

export const BUILDING_FOV = 38;

/** Union footprint of all floors (falls back to the declared building bounds when empty). */
export function buildingFootprintBounds(model: BuildingModel): BuildingFootprint {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const floor of model.floors) {
    const b = floor.bounds;
    minX = Math.min(minX, b.x - b.width / 2);
    maxX = Math.max(maxX, b.x + b.width / 2);
    minZ = Math.min(minZ, b.z - b.depth / 2);
    maxZ = Math.max(maxZ, b.z + b.depth / 2);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minZ)) {
    return { minX: -model.bounds.width / 2, maxX: model.bounds.width / 2, minZ: -model.bounds.depth / 2, maxZ: model.bounds.depth / 2 };
  }
  return { minX, maxX, minZ, maxZ };
}

/** Vertical gap above a floor: next floor if present, mirroring the gap below for the top floor. */
export function towerStoreyHeight(model: BuildingModel, index: number): number {
  const floor = model.floors[index];
  if (!floor) return 0;
  const next = model.floors[index + 1];
  if (next && next.elevation > floor.elevation) return next.elevation - floor.elevation;
  const prev = model.floors[index - 1];
  if (prev && floor.elevation > prev.elevation) return floor.elevation - prev.elevation;
  return Math.max(model.bounds.floorSpacing, model.bounds.wallHeight + 0.9);
}

/** Top of the exterior tower massing (roof above the highest floor). */
export function towerTopElevation(model: BuildingModel): number {
  const topIndex = model.floors.length - 1;
  if (topIndex < 0) return Math.max(model.bounds.floorSpacing, model.bounds.wallHeight + 0.9);
  return model.floors[topIndex].elevation + towerStoreyHeight(model, topIndex);
}

/** Full exterior box of a tower-style massing, including slim band/rib overhang. */
export function towerWorldBox(model: BuildingModel): BuildingBox {
  const fp = buildingFootprintBounds(model);
  const minElev = model.floors.reduce((min, floor) => Math.min(min, floor.elevation), 0);
  const slab = Math.max(0.1, model.bounds.slabThickness);
  const pad = 0.3;
  return {
    minX: fp.minX - pad,
    maxX: fp.maxX + pad,
    minY: minElev - slab - 0.05,
    maxY: towerTopElevation(model) + 0.25,
    minZ: fp.minZ - pad,
    maxZ: fp.maxZ + pad,
  };
}

/** Pan/orbit target bounds derived from the model, never a fixed height cap. */
export function buildingOrbitBounds(model: BuildingModel, overviewStyle: 'cutaway' | 'tower' = 'cutaway'): BuildingBox {
  const fp = buildingFootprintBounds(model);
  const width = fp.maxX - fp.minX;
  const depth = fp.maxZ - fp.minZ;
  const minElev = model.floors.reduce((min, floor) => Math.min(min, floor.elevation), 0);
  const maxElev = model.floors.reduce((max, floor) => Math.max(max, floor.elevation), 0);
  const maxY = overviewStyle === 'tower' ? towerTopElevation(model) + 2 : maxElev + 4;
  const marginX = Math.max(2, width * 0.15);
  const marginZ = Math.max(2, depth * 0.15);
  return {
    minX: fp.minX - 2,
    maxX: fp.maxX + marginX,
    minY: minElev - 0.6,
    maxY,
    minZ: fp.minZ - marginZ,
    maxZ: fp.maxZ + marginZ,
  };
}

export function clampOrbitTargetPoint(
  model: BuildingModel,
  target: [number, number, number],
  overviewStyle: 'cutaway' | 'tower' = 'cutaway',
): [number, number, number] {
  const bounds = buildingOrbitBounds(model, overviewStyle);
  return [
    Math.max(bounds.minX, Math.min(bounds.maxX, target[0])),
    Math.max(bounds.minY, Math.min(bounds.maxY, target[1])),
    Math.max(bounds.minZ, Math.min(bounds.maxZ, target[2])),
  ];
}

/** Orbit zoom limit; keeps the default for Meridian and grows for very tall models. */
export function buildingCameraMaxDistance(model: BuildingModel): number {
  const box = towerWorldBox(model);
  const diagonal = Math.hypot(box.maxX - box.minX, box.maxY - box.minY, box.maxZ - box.minZ);
  return Math.max(BUILDING_CAMERA_LIMITS.maxDistance, diagonal * 3);
}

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

/** Tall-building overview: more frontal and lower so the silhouette reads as a tower, not a stack. */
export function towerCameraDirection(aspect: number): Vector3 {
  const narrow = aspect < 0.95;
  return new Vector3(narrow ? 0.32 : 0.46, narrow ? 0.38 : 0.42, 1.0).normalize();
}

/** Compact floor/room fit: more plan-like, with less yaw on narrow aspects so depth stays visible. */
export function floorCameraDirection(aspect: number): Vector3 {
  const narrow = aspect < 0.95;
  return new Vector3(narrow ? 0.17 : 0.22, narrow ? 1.32 : 1.22, narrow ? 0.88 : 0.9).normalize();
}

/** Margins keep the model clear of shell chrome while filling the canvas without clipping. */
export function buildingMargins(aspect: number): ScreenMargins {
  if (aspect < 0.8) return { x: 0.9, y: 0.72 };
  if (aspect < 1.25) return { x: 0.92, y: 0.82 };
  return { x: 0.94, y: 0.9 };
}

/** Tighter safe margins for a single floor/room, still leaving a small edge for labels. */
export function focusMargins(aspect: number): ScreenMargins {
  return { x: 0.94, y: aspect < 0.9 ? 0.88 : 0.86 };
}

function floorGeometryTop(floor: BuildingFloor, model: BuildingModel): number {
  let top = Math.max(model.bounds.wallHeight + 0.3, 1.15);
  for (const room of floor.rooms) {
    for (const device of room.devices) {
      top = Math.max(top, device.position.y + device.size.y);
    }
  }
  return top + 0.08;
}

/** Exact floor slab + walls + device box for fitting, with no empty headroom to over-shrink it. */
export function buildingFloorFitBox(floor: BuildingFloor, model: BuildingModel): BuildingBox {
  const b = floor.bounds;
  return {
    minX: b.x - b.width / 2 - 0.1,
    maxX: b.x + b.width / 2 + 0.1,
    minY: floor.elevation - model.bounds.slabThickness - 0.02,
    maxY: floor.elevation + floorGeometryTop(floor, model),
    minZ: b.z - b.depth / 2 - 0.1,
    maxZ: b.z + b.depth / 2 + 0.1,
  };
}

/** Exact room fit box using the same slab bottom and device/wall top as the floor view. */
export function buildingRoomFitBox(floor: BuildingFloor, room: BuildingRoom, model: BuildingModel): BuildingBox {
  const { minX, maxX, minZ, maxZ } = roomWorldBounds(room);
  return {
    minX: minX - 0.12,
    maxX: maxX + 0.12,
    minY: floor.elevation - model.bounds.slabThickness - 0.02,
    maxY: floor.elevation + floorGeometryTop(floor, model),
    minZ: minZ - 0.12,
    maxZ: maxZ + 0.12,
  };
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

/** Fit points for a tower overview: the exterior silhouette, right-side floor tags, top caption. */
export function towerOverviewFitPoints(model: BuildingModel): Vector3[] {
  const box = towerWorldBox(model);
  const points: Vector3[] = [];
  for (const x of [box.minX, box.maxX]) {
    for (const y of [box.minY, box.maxY]) {
      for (const z of [box.minZ, box.maxZ]) points.push(new Vector3(x, y, z));
    }
  }
  const fp = buildingFootprintBounds(model);
  for (const floor of model.floors) {
    points.push(new Vector3(fp.maxX + 1.55, floor.elevation + 0.5, 0)); // floor tag pill reserve
  }
  points.push(new Vector3(0, towerTopElevation(model) + 2.4, 0)); // caption row above the roof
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
  limits: BuildingCameraLimitSet = BUILDING_CAMERA_LIMITS,
): BuildingCameraPose {
  if (points.length === 0) {
    return fitPose({ minX: -1, maxX: 1, minY: -1, maxY: 1, minZ: -1, maxZ: 1 }, aspect, fov, direction, margins, limits);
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
  if (!poseFits(camera, target, dir, points, limits.maxDistance * 1.5, margins)) {
    const full = limits.maxDistance * 1.5;
    return {
      position: target.clone().addScaledVector(dir, full).toArray() as [number, number, number],
      target: target.toArray() as [number, number, number],
    };
  }
  const fittedTarget = centerTargetForPoints(target, dir, points, safeAspect, fov, margins, limits);
  const fittedDistance = searchDistance(camera, fittedTarget, dir, points, margins, limits);
  return {
    position: fittedTarget.clone().addScaledVector(dir, fittedDistance).toArray() as [number, number, number],
    target: fittedTarget.toArray() as [number, number, number],
  };
}

function searchDistance(
  camera: PerspectiveCamera,
  target: Vector3,
  dir: Vector3,
  points: readonly Vector3[],
  margins: ScreenMargins,
  limits: BuildingCameraLimitSet,
): number {
  let lo: number = limits.minDistance;
  let hi: number = limits.maxDistance * 1.5;
  if (!poseFits(camera, target, dir, points, hi, margins)) return hi;
  for (let i = 0; i < 30; i += 1) {
    const mid = (lo + hi) / 2;
    if (poseFits(camera, target, dir, points, mid, margins)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** Shift the camera target so the projected point bounds are centred in the safe margins. */
function centerTargetForPoints(
  target: Vector3,
  dir: Vector3,
  points: readonly Vector3[],
  aspect: number,
  fov: number,
  margins: ScreenMargins,
  limits: BuildingCameraLimitSet,
): Vector3 {
  const camera = new PerspectiveCamera(fov, aspect, 0.1, 2000);
  const centered = target.clone();
  let distance = searchDistance(camera, centered, dir, points, margins, limits);
  for (let pass = 0; pass < 2; pass += 1) {
    camera.position.copy(centered).addScaledVector(dir, distance);
    camera.lookAt(centered);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const point of points) {
      const q = point.clone().project(camera);
      minX = Math.min(minX, q.x);
      maxX = Math.max(maxX, q.x);
      minY = Math.min(minY, q.y);
      maxY = Math.max(maxY, q.y);
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const halfHeight = distance * Math.tan((fov * Math.PI) / 360);
    const halfWidth = halfHeight * aspect;
    const right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    centered.addScaledVector(right, cx * halfWidth).addScaledVector(up, cy * halfHeight);
    distance = searchDistance(camera, centered, dir, points, margins, limits);
  }
  return centered;
}

/** Box convenience wrapper around `fitPoseToPoints`. */
export function fitPose(
  box: BuildingBox,
  aspect: number,
  fov = BUILDING_FOV,
  direction: Vector3 = buildingCameraDirection(aspect),
  margins: ScreenMargins = buildingMargins(aspect),
  limits: BuildingCameraLimitSet = BUILDING_CAMERA_LIMITS,
): BuildingCameraPose {
  return fitPoseToPoints(boxCorners(box), aspect, fov, direction, margins, limits);
}

/** One keyboard step around the orbit target (arrows orbit, +/- zoom). Home stays with resetView. */
export function stepBuildingCameraKey(
  key: string,
  pose: BuildingCameraPose,
  limits: BuildingCameraLimitSet = BUILDING_CAMERA_LIMITS,
): BuildingCameraPose | null {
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
      spherical.phi = Math.max(limits.minPolar, spherical.phi - ROTATE);
      break;
    case 'ArrowDown':
      spherical.phi = Math.min(limits.maxPolar, spherical.phi + ROTATE);
      break;
    case '+':
    case '=':
      spherical.radius = Math.max(limits.minDistance, spherical.radius * ZOOM);
      break;
    case '-':
    case '_':
      spherical.radius = Math.min(limits.maxDistance, spherical.radius / ZOOM);
      break;
    default:
      return null;
  }
  spherical.makeSafe();
  spherical.radius = Math.min(limits.maxDistance, Math.max(limits.minDistance, spherical.radius));
  spherical.phi = Math.min(limits.maxPolar, Math.max(limits.minPolar, spherical.phi));
  const next = new Vector3().setFromSpherical(spherical).add(new Vector3(...pose.target));
  return { position: next.toArray() as [number, number, number], target: [...pose.target] };
}
