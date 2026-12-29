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
  buildingCameraMaxDistance,
  buildingFloorFitBox,
  buildingMargins,
  buildingOrbitBounds,
  buildingOverviewFitPoints,
  boxCorners,
  clampOrbitTargetPoint,
  evidenceCameraDirection,
  fitPose,
  fitPoseToPoints,
  floorCameraDirection,
  focusMargins,
  stepBuildingCameraKey,
  towerCameraDirection,
  towerOverviewFitPoints,
  towerStoreyHeight,
  towerTopElevation,
  type BuildingBox,
  type BuildingCameraPose,
} from './buildingCamera';
import { BUILDING_MODEL, type BuildingFloor, type BuildingModel } from './buildingModel';
import { TOWER_MODEL } from './towerModel';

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

{
  // Compact floor framing: plan-like direction, tight safe margins, exact geometry box and
  // projected centering give a substantially larger floor silhouette without clipping corners.
  const floor = TOWER_MODEL.floors[0];
  const box = buildingFloorFitBox(floor, TOWER_MODEL);
  const dirNarrow = floorCameraDirection(0.7);
  const dirSquare = floorCameraDirection(390 / 388);
  const baseDir = buildingCameraDirection(390 / 388);
  check('floor direction is a unit vector above the floor', Math.abs(dirSquare.length() - 1) < 1e-9 && dirSquare.y > 0);
  check('floor direction is more plan-like and less yawed than the overview direction', dirSquare.y > baseDir.y && Math.hypot(dirSquare.x, 0, 0) / dirSquare.z < baseDir.x / baseDir.z && dirNarrow.x / dirNarrow.z < dirSquare.x / dirSquare.z);
  check('focus margins are tighter than overview margins but leave a safe edge', focusMargins(1).x > buildingMargins(1).x && focusMargins(1).x <= 0.96 && focusMargins(1).y < 0.92);
  check('floor fit box ends at real geometry top, not empty headroom', box.maxY < floor.elevation + 2.2 && box.maxY > floor.elevation + 1.8);
  for (const [aspect, label] of [
    [320 / 261, 'compact-320'],
    [390 / 388, 'compact-390'],
    [768 / 748, 'desktop'],
    [844 / 203, 'landscape'],
  ] as Array<[number, string]>) {
    const pose = fitPose(box, aspect, BUILDING_FOV, floorCameraDirection(aspect), focusMargins(aspect));
    const camera = new PerspectiveCamera(BUILDING_FOV, aspect, 0.1, 400);
    camera.position.set(...pose.position);
    camera.lookAt(new Vector3(...pose.target));
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const margins = focusMargins(aspect);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const corner of boxCorners(box)) {
      const q = corner.clone().project(camera);
      minX = Math.min(minX, q.x);
      maxX = Math.max(maxX, q.x);
      minY = Math.min(minY, q.y);
      maxY = Math.max(maxY, q.y);
    }
    const fill = Math.max((maxX - minX) / (2 * margins.x), (maxY - minY) / (2 * margins.y));
    check(`floor fit ${label}: all slab/device box corners stay inside safe margins`, Math.abs(minX) <= margins.x + 1e-6 && Math.abs(maxX) <= margins.x + 1e-6 && Math.abs(minY) <= margins.y + 1e-6 && Math.abs(maxY) <= margins.y + 1e-6);
    check(`floor fit ${label}: fills the safe frame on its limiting axis`, fill > 0.985 && fill <= 1.001, fill.toFixed(3));
    check(`floor fit ${label}: projected silhouette is centred`, Math.abs((minX + maxX) / 2) < 0.02 && Math.abs((minY + maxY) / 2) < 0.02, `${((minX + maxX) / 2).toFixed(3)}, ${((minY + maxY) / 2).toFixed(3)}`);
  }
  // Meridian's wider floor still fits every corner and fills its safe frame at compact size.
  const meridianBox = buildingFloorFitBox(BUILDING_MODEL.floors[0], BUILDING_MODEL);
  const meridianPose = fitPose(meridianBox, 390 / 388, BUILDING_FOV, floorCameraDirection(390 / 388), focusMargins(390 / 388));
  const meridianCam = new PerspectiveCamera(BUILDING_FOV, 390 / 388, 0.1, 400);
  meridianCam.position.set(...meridianPose.position);
  meridianCam.lookAt(new Vector3(...meridianPose.target));
  meridianCam.updateMatrixWorld();
  meridianCam.updateProjectionMatrix();
  check('Meridian floor fit keeps all geometry inside focus margins', boxCorners(meridianBox).every((p) => {
    const q = p.clone().project(meridianCam);
    return Math.abs(q.x) <= focusMargins(1).x + 1e-6 && Math.abs(q.y) <= focusMargins(1).y + 1e-6;
  }));
}

// Synthetic test-only tall model (not a production tower fixture): scaled Meridian bounds/levels.
function syntheticTowerModel(floors = 10, width = 18, depth = 14, floorSpacing = 3.8): BuildingModel {
  const template = BUILDING_MODEL.floors[0];
  const levels: BuildingFloor[] = Array.from({ length: floors }, (_, level) => ({
    ...template,
    id: `demo-tower-test-floor-${level}`,
    name: `L${level} · Synthetic Test`,
    shortName: `L${level}`,
    level,
    elevation: level * floorSpacing,
    bounds: { x: 0, z: 0, width, depth },
    rooms: [],
  }));
  return {
    ...BUILDING_MODEL,
    id: 'demo-tower-test',
    name: 'Synthetic Test Tower',
    floors: levels,
    links: [],
    bounds: { ...BUILDING_MODEL.bounds, width, depth, floorSpacing },
  };
}

{
  const tower = syntheticTowerModel(10);
  const points = towerOverviewFitPoints(tower);
  const limits = { ...BUILDING_CAMERA_LIMITS, maxDistance: buildingCameraMaxDistance(tower) };
  check('10-floor storey heights follow 3.8m spacing including the roof', Math.abs(towerStoreyHeight(tower, 0) - 3.8) < 1e-9 && Math.abs(towerStoreyHeight(tower, 9) - 3.8) < 1e-9 && Math.abs(towerTopElevation(tower) - 38) < 1e-9);
  check('tower fit points span the full model height above the old 14m cap', points.some((pt) => pt.y > 37.9) && points.some((pt) => pt.y < 0));
  check('orbit bounds scale with all floors instead of a hardcoded y<=14', buildingOrbitBounds(tower, 'tower').maxY >= 39.9 && buildingOrbitBounds(BUILDING_MODEL, 'cutaway').maxY <= 14.001);
  check('orbit target clamp allows the 10-floor height and clamps extreme pan', clampOrbitTargetPoint(tower, [0, 30, 0], 'tower')[1] === 30 && clampOrbitTargetPoint(tower, [0, 1000, 0], 'tower')[1] <= buildingOrbitBounds(tower, 'tower').maxY && clampOrbitTargetPoint(tower, [-1000, 30, 1000], 'tower')[0] >= buildingOrbitBounds(tower, 'tower').minX);
  check('tower overview direction is unit length and more frontal than the slab overview', [0.32, 0.36, 0.46, 16 / 9].every((aspect) => {
    const dir = towerCameraDirection(aspect);
    return Math.abs(dir.length() - 1) < 1e-9 && dir.y > 0 && dir.y < buildingCameraDirection(aspect).y && dir.z > buildingCameraDirection(aspect).z;
  }));
  check('tower orbit zoom limit scales for a much taller 30-floor model', buildingCameraMaxDistance(syntheticTowerModel(30)) > BUILDING_CAMERA_LIMITS.maxDistance && buildingCameraMaxDistance(tower) >= BUILDING_CAMERA_LIMITS.maxDistance);

  for (const aspect of [0.32, 0.36, 0.46, 0.75, 16 / 9]) {
    const pose = fitPoseToPoints(points, aspect, BUILDING_FOV, towerCameraDirection(aspect), buildingMargins(aspect), limits);
    const radius = (p: BuildingCameraPose): number => Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
    const camera = new PerspectiveCamera(BUILDING_FOV, aspect, 0.1, 1000);
    camera.position.set(...pose.position);
    camera.lookAt(new Vector3(...pose.target));
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const margins = buildingMargins(aspect);
    const allInside = points.every((pt) => {
      const q = pt.clone().project(camera);
      return Math.abs(q.x) <= margins.x + 1e-6 && Math.abs(q.y) <= margins.y + 1e-6 && q.z > -1 && q.z < 1;
    });
    check(`10-floor tower fit frames the whole silhouette at aspect ${aspect.toFixed(2)}`, allInside && radius(pose) <= limits.maxDistance + 1e-6, `${radius(pose).toFixed(1)}`);
    check(`10-floor tower fit is deterministic at aspect ${aspect.toFixed(2)}`, JSON.stringify(pose) === JSON.stringify(fitPoseToPoints(points, aspect, BUILDING_FOV, towerCameraDirection(aspect), buildingMargins(aspect), limits)));
  }

  // Taller 14-floor fixture still fits inside its scaled orbit limit on phone/tablet aspects.
  const tall14 = syntheticTowerModel(14);
  const tallPoints = towerOverviewFitPoints(tall14);
  const tallLimits = { ...BUILDING_CAMERA_LIMITS, maxDistance: buildingCameraMaxDistance(tall14) };
  for (const aspect of [0.32, 0.46, 16 / 9]) {
    const pose = fitPoseToPoints(tallPoints, aspect, BUILDING_FOV, towerCameraDirection(aspect), buildingMargins(aspect), tallLimits);
    const radius = Math.hypot(pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]);
    check(`14-floor tower fit stays inside the scaled orbit limit at aspect ${aspect.toFixed(2)}`, radius <= tallLimits.maxDistance + 1e-6, `${radius.toFixed(1)} <= ${tallLimits.maxDistance.toFixed(1)}`);
  }

  // Custom limits are honoured by keyboard zoom as well.
  const pose = { position: [30, 30, 40] as [number, number, number], target: [0, 10, 0] as [number, number, number] };
  let zoomed = pose;
  for (let i = 0; i < 120; i += 1) zoomed = stepBuildingCameraKey('-', zoomed, tallLimits) ?? zoomed;
  const zoomRadius = Math.hypot(zoomed.position[0] - zoomed.target[0], zoomed.position[1] - zoomed.target[1], zoomed.position[2] - zoomed.target[2]);
  check('keyboard zoom-out clamps at the model-scaled orbit limit', zoomRadius <= tallLimits.maxDistance + 1e-6);
}

// Real 40-floor Aster Tower: 160 m roof, overview fit at desktop/phone aspects, L0/L19/L39 floor fits.
{
  const tower = TOWER_MODEL;
  const limits = { ...BUILDING_CAMERA_LIMITS, maxDistance: buildingCameraMaxDistance(tower) };
  check(
    '40-floor tower storey heights follow 4 m spacing up to the 160 m roof',
    tower.floors.every((_, index) => Math.abs(towerStoreyHeight(tower, index) - 4) < 1e-9) &&
      Math.abs(towerTopElevation(tower) - 160) < 1e-9,
    `top=${towerTopElevation(tower)}`,
  );
  check(
    '40-floor orbit bounds and clamp allow the top floor and reject extreme pan',
    buildingOrbitBounds(tower, 'tower').maxY === 162 &&
      clampOrbitTargetPoint(tower, [0, 158, 0], 'tower')[1] === 158 &&
      clampOrbitTargetPoint(tower, [0, 1000, 0], 'tower')[1] === 162 &&
      clampOrbitTargetPoint(tower, [1000, 0, 0], 'tower')[0] === buildingOrbitBounds(tower, 'tower').maxX,
  );
  check(
    '40-floor camera zoom limit and far plane scale for the 160 m silhouette',
    limits.maxDistance > 450 && Math.max(400, limits.maxDistance * 2) > 900,
    `maxDistance=${limits.maxDistance.toFixed(1)}`,
  );
  const points = towerOverviewFitPoints(tower);
  check(
    '40-floor overview fit points span ground, roof silhouette and top caption',
    points.length >= 49 && points.some((p) => p.y > 162) && points.some((p) => p.y < 0),
  );
  for (const aspect of [0.32, 0.36, 0.46, 0.75, 1440 / 900]) {
    const pose = fitPoseToPoints(points, aspect, BUILDING_FOV, towerCameraDirection(aspect), buildingMargins(aspect), limits);
    const radius = Math.hypot(pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]);
    const camera = new PerspectiveCamera(BUILDING_FOV, aspect, 0.1, Math.max(400, limits.maxDistance * 2));
    camera.position.set(...pose.position);
    camera.lookAt(new Vector3(...pose.target));
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const margins = buildingMargins(aspect);
    const allInside = points.every((pt) => {
      const q = pt.clone().project(camera);
      return Math.abs(q.x) <= margins.x + 1e-6 && Math.abs(q.y) <= margins.y + 1e-6 && q.z > -1 && q.z < 1;
    });
    check(`40-floor tower overview fits whole silhouette at aspect ${aspect.toFixed(2)}`, allInside && radius <= limits.maxDistance + 1e-6, `${radius.toFixed(1)} <= ${limits.maxDistance.toFixed(1)}`);
  }
  for (const level of [0, 19, 39]) {
    const floor = tower.floors[level];
    const box = buildingFloorFitBox(floor, tower);
    for (const [aspect, label] of [[390 / 388, '390'], [1440 / 900, '1440']] as Array<[number, string]>) {
      const pose = fitPose(box, aspect, BUILDING_FOV, floorCameraDirection(aspect), focusMargins(aspect), limits);
      const camera = new PerspectiveCamera(BUILDING_FOV, aspect, 0.1, Math.max(400, limits.maxDistance * 2));
      camera.position.set(...pose.position);
      camera.lookAt(new Vector3(...pose.target));
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const margins = focusMargins(aspect);
      const radius = Math.hypot(pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]);
      const inside = boxCorners(box).every((corner) => {
        const q = corner.clone().project(camera);
        return Math.abs(q.x) <= margins.x + 1e-6 && Math.abs(q.y) <= margins.y + 1e-6 && q.z > -1 && q.z < 1;
      });
      check(`L${level} floor at ${label}: fits inside focus margins and camera limits`, inside && radius <= limits.maxDistance + 1e-6 && Math.abs(box.minY - (floor.elevation - tower.bounds.slabThickness - 0.02)) < 1e-6, `${radius.toFixed(1)}`);
    }
  }
}

if (failures > 0) throw new Error(`${failures} building camera test(s) failed`);
console.log('all building camera checks passed');
