import { PerspectiveCamera, Spherical, Vector3 } from 'three';

export interface PoseInput {
  position: [number, number, number];
  target: [number, number, number];
}

export interface DeviceBounds {
  pos: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
}

export const LEGACY_POSITION: [number, number, number] = [9, 7, 9];
export const LEGACY_TARGET: [number, number, number] = [0, 1.5, 0];
/** Below this aspect a diagonal view crops the room; the camera switches to a tall axis-aligned fit. */
export const NARROW_ASPECT = 1.25;
export const CAMERA_LIMITS = { minDistance: 3, maxDistance: 40, minPolar: 0.25, maxPolar: Math.PI * 0.49 } as const;

const NARROW_TARGET: [number, number, number] = [0, 0.8, 0];
const NARROW_DIRECTION = new Vector3(0, 11, 12).normalize();
// Narrow views keep the top 15% clear so the external-origin caption and tall stack labels sit
// below the desktop banner/top bar when the canvas spans the window (e.g. a 1024×768 room).
const NARROW_MARGIN = { x: 0.88, y: 0.7 };

function deviceCorners(devices: readonly DeviceBounds[]): Vector3[] {
  const corners: Vector3[] = [];
  for (const dev of devices) {
    for (const sx of [-0.5, 0.5]) {
      for (const sy of [0, 1]) {
        for (const sz of [-0.5, 0.5]) {
          corners.push(new Vector3(
            dev.pos.x + sx * dev.size.x,
            dev.pos.y + sy * dev.size.y,
            dev.pos.z + sz * dev.size.z,
          ));
        }
      }
    }
  }
  return corners;
}

/**
 * Initial room view for an aspect ratio. Landscape keeps the established diagonal view; narrow
 * (portrait phone, or a phone with a dock panel open) uses an axis-aligned camera fitted to the
 * actual devices so they fill the width instead of shrinking to fit the floor diagonal.
 */
export function roomPose(
  devices: readonly DeviceBounds[],
  aspect: number,
  fov = 55,
  extraPoints: readonly (readonly [number, number, number])[] = [],
  narrow = aspect < NARROW_ASPECT,
): PoseInput {
  if (!narrow || devices.length === 0) {
    return { position: [...LEGACY_POSITION], target: [...LEGACY_TARGET] };
  }
  const corners = [...deviceCorners(devices), ...extraPoints.map((p) => new Vector3(...p))];
  const target = new Vector3(...NARROW_TARGET);
  const camera = new PerspectiveCamera(fov, Math.max(0.2, aspect), 0.1, 200);
  const fits = (distance: number): boolean => {
    camera.position.copy(target).addScaledVector(NARROW_DIRECTION, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    for (const corner of corners) {
      const p = corner.clone().project(camera);
      if (Math.abs(p.x) > NARROW_MARGIN.x || Math.abs(p.y) > NARROW_MARGIN.y || p.z > 1) return false;
    }
    return true;
  };
  let lo: number = CAMERA_LIMITS.minDistance;
  let hi: number = CAMERA_LIMITS.maxDistance;
  if (!fits(hi)) {
    // Unusually tall layout: keep the farthest legal orbit rather than producing an invalid pose.
    return { position: target.clone().addScaledVector(NARROW_DIRECTION, hi).toArray() as [number, number, number], target: [...NARROW_TARGET] };
  }
  for (let i = 0; i < 28; i += 1) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return {
    position: target.clone().addScaledVector(NARROW_DIRECTION, hi).toArray() as [number, number, number],
    target: [...NARROW_TARGET],
  };
}

/** Camera when focusing one device: step back on narrow screens so the device is not wall-to-wall. */
export function focusPose(target: [number, number, number], aspect: number, distance = 6): PoseInput {
  const direction = new Vector3(4, 3, 4).normalize();
  // Only portrait/square views step back; a desktop canvas narrowed by the Events panel (≈1.2) is fine.
  const narrowScale = aspect < 1 ? Math.min(1.5, 1.15 / Math.max(0.55, aspect)) : 1;
  const radius = Math.max(2, distance) * 1.066 * narrowScale;
  return {
    position: new Vector3(...target).addScaledVector(direction, radius).toArray() as [number, number, number],
    target: [...target],
  };
}

/**
 * One keyboard step around the orbit target. Returns null for keys the camera does not handle.
 * Arrow keys orbit, + / - zoom; Home is left to resetView so this stays a pure step.
 */
export function stepCameraKey(key: string, pose: PoseInput): PoseInput | null {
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
      spherical.phi = Math.max(CAMERA_LIMITS.minPolar, spherical.phi - ROTATE);
      break;
    case 'ArrowDown':
      spherical.phi = Math.min(CAMERA_LIMITS.maxPolar, spherical.phi + ROTATE);
      break;
    case '+':
    case '=':
      spherical.radius = Math.max(CAMERA_LIMITS.minDistance, spherical.radius * ZOOM);
      break;
    case '-':
    case '_':
      spherical.radius = Math.min(CAMERA_LIMITS.maxDistance, spherical.radius / ZOOM);
      break;
    default:
      return null;
  }
  spherical.makeSafe();
  const next = new Vector3().setFromSpherical(spherical).add(new Vector3(...pose.target));
  return { position: next.toArray() as [number, number, number], target: [...pose.target] };
}
