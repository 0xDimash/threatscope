/**
 * Tests for building camera fitting and keyboard stepping. Plain script; run from `frontend/`: npm test
 */
import { PerspectiveCamera, Vector3 } from 'three';
import {
  BUILDING_CAMERA_LIMITS,
  BUILDING_FOV,
  MAX_TRANSITION_STEP_SECONDS,
  advanceTransitionProgress,
  buildingCameraDirection,
  buildingMargins,
  buildingOverviewFitPoints,
  evidenceCameraDirection,
  fitPose,
  fitPoseToPoints,
  stepBuildingCameraKey,
  type BuildingBox,
  type BuildingCameraPose,
} from './buildingCamera';
import { BUILDING_MODEL } from './buildingModel';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const buildingBox: BuildingBox = { minX: -13, maxX: 13, minY: -0.4, maxY: 10.5, minZ: -8, maxZ: 8 };
const poseInMargins = (pose: BuildingCameraPose, box: BuildingBox, aspect: number, fov = BUILDING_FOV): boolean => {
  const camera = new PerspectiveCamera(fov, aspect, 0.1, 400);
  const target = new Vector3(...pose.target);
  camera.position.set(...pose.position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const margins = buildingMargins(aspect);
  for (const x of [box.minX, box.maxX]) {
    for (const y of [box.minY, box.maxY]) {
      for (const z of [box.minZ, box.maxZ]) {
        const p = new Vector3(x, y, z).project(camera);
        if (Math.abs(p.x) > margins.x + 1e-6 || Math.abs(p.y) > margins.y + 1e-6 || p.z > 1 || p.z < -1) return false;
      }
    }
  }
  return true;
};

{
  const pose = fitPose(buildingBox, 16 / 9);
  check('desktop building fit frames every corner inside margins', poseInMargins(pose, buildingBox, 16 / 9));
  check('camera stays in front and above the building', pose.position[1] > pose.target[1] && pose.position[2] > pose.target[2]);
  const again = fitPose(buildingBox, 16 / 9);
  check('fit is deterministic', JSON.stringify(pose) === JSON.stringify(again));
}

{
  for (const aspect of [0.46, 0.75, 1.33, 2.2]) {
    const pose = fitPose(buildingBox, aspect);
    check(`aspect ${aspect.toFixed(2)} frames the building without clipping`, poseInMargins(pose, buildingBox, aspect));
  }
  const narrow = fitPose(buildingBox, 0.46);
  const wide = fitPose(buildingBox, 2.2);
  const distance = (p: BuildingCameraPose): number => Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
  check('portrait needs a farther camera than wide landscape', distance(narrow) > distance(wide));
  check('narrow direction tilts more top-down', buildingCameraDirection(0.5).y > buildingCameraDirection(2).y);
  const evidenceWide = evidenceCameraDirection(16 / 9);
  check('cross-floor evidence overview uses a lower, more frontal angle than the default view', evidenceWide.y < buildingCameraDirection(16 / 9).y && evidenceWide.z > buildingCameraDirection(16 / 9).z);
  check('evidence direction is a unit vector', Math.abs(evidenceWide.length() - 1) < 1e-9);
}

{
  const floorBox: BuildingBox = { minX: -13, maxX: 13, minY: 3.86, maxY: 6.5, minZ: -8, maxZ: 8 };
  const pose = fitPose(floorBox, 1.6);
  check('floor box fit stays inside margins', poseInMargins(pose, floorBox, 1.6));
  const roomBox: BuildingBox = { minX: -13, maxX: -4, minY: 3.8, maxY: 6.5, minZ: -8, maxZ: -1.2 };
  const roomPose = fitPose(roomBox, 0.46);
  check('narrow room fit frames the whole room', poseInMargins(roomPose, roomBox, 0.46));
}

{
  const base: BuildingCameraPose = { position: [30, 30, 40], target: [0, 4, 0] };
  const left = stepBuildingCameraKey('ArrowLeft', base);
  const plus = stepBuildingCameraKey('+', base);
  const minus = stepBuildingCameraKey('-', base);
  const unknown = stepBuildingCameraKey('a', base);
  check('arrow key orbits around the same target', Boolean(left && JSON.stringify(left.target) === JSON.stringify(base.target) && JSON.stringify(left.position) !== JSON.stringify(base.position)));
  check('plus zooms in, minus zooms out', Boolean(plus && minus &&
    Math.hypot(plus.position[0] - base.target[0], plus.position[1] - base.target[1], plus.position[2] - base.target[2]) <
    Math.hypot(base.position[0] - base.target[0], base.position[1] - base.target[1], base.position[2] - base.target[2]) &&
    Math.hypot(minus.position[0] - base.target[0], minus.position[1] - base.target[1], minus.position[2] - base.target[2]) >
    Math.hypot(base.position[0] - base.target[0], base.position[1] - base.target[1], base.position[2] - base.target[2])));
  check('unknown key is ignored', unknown === null);
  let far = base;
  for (let i = 0; i < 80; i += 1) far = stepBuildingCameraKey('-', far) ?? far;
  let near = base;
  for (let i = 0; i < 120; i += 1) near = stepBuildingCameraKey('+', near) ?? near;
  let top = base;
  for (let i = 0; i < 80; i += 1) top = stepBuildingCameraKey('ArrowUp', top) ?? top;
  const radius = (p: BuildingCameraPose): number => Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
  check('zoom out clamps at max distance', radius(far) <= BUILDING_CAMERA_LIMITS.maxDistance + 1e-6);
  check('zoom in clamps at min distance', radius(near) >= BUILDING_CAMERA_LIMITS.minDistance - 1e-6);
  check('vertical orbit clamps above the horizon', top.position[1] > top.target[1]);
}

{
  // Fitting individual floor corners (rather than one big empty AABB) frames the stack tighter.
  const stack: Array<{ minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }> = [];
  for (const elev of [0, 5, 10]) stack.push({ minX: -13, maxX: 13, minY: elev - 0.3, maxY: elev + 2.3, minZ: -8, maxZ: 8 });
  const points = stack.flatMap((b) => [
    new Vector3(b.minX, b.minY, b.minZ), new Vector3(b.maxX, b.maxY, b.maxZ),
    new Vector3(b.minX, b.maxY, b.maxZ), new Vector3(b.maxX, b.minY, b.minZ),
  ]);
  const tight = fitPoseToPoints(points, 16 / 9);
  const loose = fitPose(buildingBox, 16 / 9);
  const radius = (p: BuildingCameraPose): number => Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
  check('per-floor point fit is closer than the empty AABB fit', radius(tight) < radius(loose));
  const camera = new PerspectiveCamera(BUILDING_FOV, 16 / 9, 0.1, 400);
  camera.position.set(...tight.position);
  camera.lookAt(new Vector3(...tight.target));
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  check('per-floor point fit keeps all sampled corners in frame', points.every((p) => {
    const q = p.clone().project(camera);
    return Math.abs(q.x) <= buildingMargins(16 / 9).x + 1e-6 && Math.abs(q.y) <= buildingMargins(16 / 9).y + 1e-6 && q.z < 1;
  }));
  check('empty point list still returns a finite pose', fitPoseToPoints([], 1.5).position.every(Number.isFinite));
}

{
  // Camera transitions advance on wall-clock time, so low-FPS devices do not get slow tweens.
  const slow = advanceTransitionProgress(0, 0.4, 0.6);
  check('low-FPS frame advances the transition by real elapsed time', Math.abs(slow - 0.4 / 0.6) < 1e-9);
  check('two slow frames complete a 0.6s transition', advanceTransitionProgress(slow, 0.4, 0.6) === 1);
  check('typical 60fps frame advances proportionally', Math.abs(advanceTransitionProgress(0, 1 / 60, 0.6) - 1 / 36) < 1e-9);
  check('hidden-tab spike is capped instead of jumping through geometry', Math.abs(advanceTransitionProgress(0, 30, 0.6) - MAX_TRANSITION_STEP_SECONDS / 0.6) < 1e-9);
  check('progress never exceeds 1 or goes negative', advanceTransitionProgress(0.99, 1, 0.6) === 1 && advanceTransitionProgress(0.2, -5, 0.6) === 0.2);
  check('non-positive duration completes immediately', advanceTransitionProgress(0, 0.016, 0) === 1);
  check('non-finite raw delta is ignored safely', advanceTransitionProgress(0.3, Number.NaN, 0.6) === 0.3);
}

{
  // Real overview fit points on tall/narrow screens must fit INSIDE the orbit zoom limit, so
  // OrbitControls never clamps the fitted camera and cuts off the building.
  const points = buildingOverviewFitPoints(BUILDING_MODEL);
  const radiusOf = (p: BuildingCameraPose): number => Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
  const clampPose = (p: BuildingCameraPose): BuildingCameraPose => {
    const r = radiusOf(p);
    if (r <= BUILDING_CAMERA_LIMITS.maxDistance) return p;
    const k = BUILDING_CAMERA_LIMITS.maxDistance / r;
    return {
      position: [
        p.target[0] + (p.position[0] - p.target[0]) * k,
        p.target[1] + (p.position[1] - p.target[1]) * k,
        p.target[2] + (p.position[2] - p.target[2]) * k,
      ],
      target: [...p.target],
    };
  };
  const projectsInside = (pose: BuildingCameraPose, aspect: number, fov = BUILDING_FOV): boolean => {
    const camera = new PerspectiveCamera(fov, aspect, 0.1, 400);
    camera.position.set(...pose.position);
    camera.lookAt(new Vector3(...pose.target));
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const margins = buildingMargins(aspect);
    return points.every((pt) => {
      const q = pt.clone().project(camera);
      return Math.abs(q.x) <= margins.x + 1e-6 && Math.abs(q.y) <= margins.y + 1e-6 && q.z > -1 && q.z < 1;
    });
  };
  for (const aspect of [0.32, 0.36, 0.4, 0.44, 0.462, 0.75, 1, 2.2]) {
    const pose = fitPoseToPoints(points, aspect);
    const fitted = radiusOf(pose);
    const clamped = clampPose(pose);
    check(`overview fit at aspect ${aspect} stays within orbit zoom limit`, fitted <= BUILDING_CAMERA_LIMITS.maxDistance + 1e-6, `${fitted.toFixed(1)} > ${BUILDING_CAMERA_LIMITS.maxDistance}`);
    check(`overview points stay in margins after OrbitControls clamp at aspect ${aspect}`, projectsInside(clamped, aspect));
  }
  // Real floor box at 360×1000-ish width also fits within the limit after the clamp.
  for (const aspect of [0.32, 0.36, 0.4]) {
    const floor = BUILDING_MODEL.floors[1];
    const floorBox: BuildingBox = {
      minX: -floor.bounds.width / 2 - 0.15,
      maxX: floor.bounds.width / 2 + 0.15,
      minY: floor.elevation - 0.35,
      maxY: floor.elevation + 2.35,
      minZ: -floor.bounds.depth / 2 - 0.15,
      maxZ: floor.bounds.depth / 2 + 0.15,
    };
    const pose = fitPose(floorBox, aspect);
    check(`floor fit at aspect ${aspect} stays within orbit zoom limit`, radiusOf(pose) <= BUILDING_CAMERA_LIMITS.maxDistance + 1e-6, `${radiusOf(pose).toFixed(1)}`);
  }
}

if (failures > 0) throw new Error(`${failures} building camera test(s) failed`);
console.log('all building camera checks passed');
