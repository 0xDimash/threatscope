/**
 * Tests for responsive room framing and keyboard orbit steps. Plain script; run from `frontend/`:
 *   node_modules/.bin/esbuild src/scene/framing.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import { PerspectiveCamera, Vector3 } from 'three';
import {
  LEGACY_POSITION, LEGACY_TARGET, focusPose, roomPose, stepCameraKey, type DeviceBounds,
} from './framing';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

// Same footprint as the built-in room.
const devices: DeviceBounds[] = [
  { pos: { x: -4, y: 0, z: -3 }, size: { x: 1.6, y: 3.2, z: 1.2 } },
  { pos: { x: -4, y: 3.4, z: -3 }, size: { x: 1.6, y: 0.4, z: 1.2 } },
  { pos: { x: 2, y: 0, z: 2 }, size: { x: 1.0, y: 0.6, z: 0.8 } },
  { pos: { x: 2, y: 0.7, z: 2 }, size: { x: 1.0, y: 0.6, z: 0.8 } },
  { pos: { x: 2, y: 1.4, z: 1.6 }, size: { x: 1.6, y: 1.0, z: 0.15 } },
  { pos: { x: 5, y: 0, z: -2 }, size: { x: 1.2, y: 0.8, z: 1.0 } },
  { pos: { x: 0, y: 3.6, z: -4.5 }, size: { x: 0.5, y: 0.5, z: 0.5 } },
  { pos: { x: -1, y: 0.3, z: 1 }, size: { x: 0.7, y: 0.4, z: 0.7 } },
];

function bounds(pose: { position: number[]; target: number[] }, aspect: number) {
  const camera = new PerspectiveCamera(55, aspect, 0.1, 200);
  camera.position.set(...(pose.position as [number, number, number]));
  camera.lookAt(new Vector3(...(pose.target as [number, number, number])));
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  let minX = 9, maxX = -9, minY = 9, maxY = -9;
  for (const dev of devices) {
    for (const sx of [-0.5, 0.5]) for (const sy of [0, 1]) for (const sz of [-0.5, 0.5]) {
      const p = new Vector3(dev.pos.x + sx * dev.size.x, dev.pos.y + sy * dev.size.y, dev.pos.z + sz * dev.size.z).project(camera);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

const landscape = roomPose(devices, 1.6);
check('landscape keeps the established diagonal view', landscape.position.every((v, i) => v === LEGACY_POSITION[i]) && landscape.target.every((v, i) => v === LEGACY_TARGET[i]));
check('empty layout falls back to the landscape view', roomPose([], 0.6).position[0] === LEGACY_POSITION[0]);
check('explicit narrow=false keeps the diagonal view (desktop with Events panel)', roomPose(devices, 1.2, 55, [], false).position[0] === LEGACY_POSITION[0]);

for (const aspect of [0.5, 0.577, 0.85, 1.0, 1.2]) {
  const pose = roomPose(devices, aspect);
  const b = bounds(pose, aspect);
  const dist = Math.hypot(pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]);
  check(`aspect ${aspect}: every device fits inside the frame`, b.minX >= -0.91 && b.maxX <= 0.91 && b.minY >= -0.85 && b.maxY <= 0.85);
  check(`aspect ${aspect}: pose stays inside orbit limits`, dist <= 40 && dist >= 3);
  if (aspect <= 0.6) check(`aspect ${aspect}: portrait devices fill the width`, b.width > 1.5);
}

// Narrow framing also keeps the unknown-target marker and external-origin caption in view.
const frameExtras: Array<[number, number, number]> = [[-5, 0.15, 4.2], [0, 6.1, -6]];
const extrasPose = roomPose(devices, 390 / 676, 55, frameExtras);
for (const extra of frameExtras) {
  const camera = new PerspectiveCamera(55, 390 / 676, 0.1, 200);
  camera.position.set(...extrasPose.position);
  camera.lookAt(new Vector3(...extrasPose.target));
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  const p = new Vector3(...extra).project(camera);
  check(`extra frame point ${extra.join(',')} stays in the phone view`, Math.abs(p.x) <= 0.89 && Math.abs(p.y) <= 0.85);
}

const narrow = roomPose(devices, 390 / 676, 55, frameExtras);
// The old portrait code stepped the diagonal pose back by 1.8; compare against that baseline.
const oldPortrait = {
  position: LEGACY_POSITION.map((v, i) => (v - LEGACY_TARGET[i]) * 1.8 + LEGACY_TARGET[i]),
  target: [...LEGACY_TARGET],
};
const oldWide = bounds(oldPortrait, 390 / 676);
const narrowWide = bounds(narrow, 390 / 676);
check('portrait fit enlarges devices over the old diagonal view', narrowWide.width > oldWide.width * 1.3);

const target: [number, number, number] = [2, 1, 2];
const focusLandscape = focusPose(target, 1.6, 6);
const focusNarrow = focusPose(target, 0.577, 6);
const radius = (p: { position: number[]; target: number[] }): number =>
  Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
check('focus steps back on narrow screens', radius(focusNarrow) > radius(focusLandscape));
check('focus does not step closer on a desktop canvas with the Events panel', Math.abs(radius(focusPose(target, 1.21, 6)) - radius(focusLandscape)) < 1e-9);
check('focus respects the requested distance', radius(focusPose(target, 1.6, 10)) > radius(focusLandscape));
check('focus keeps the device as its target', focusLandscape.target.every((v, i) => v === target[i]));

const start = { position: [9, 7, 9] as [number, number, number], target: [0, 1.5, 0] as [number, number, number] };
const left = stepCameraKey('ArrowLeft', start);
check('ArrowLeft rotates around the target', left !== null && Math.abs(left.position[0] - start.position[0]) > 0.1 && left.target.every((v, i) => v === start.target[i]));
check('ArrowDown cannot go under the floor', (() => {
  let p = start;
  for (let i = 0; i < 30; i += 1) p = stepCameraKey('ArrowDown', p)!;
  return p.position[1] > start.target[1];
})());
check('+ zooms in and - zooms out within limits', (() => {
  let p = start;
  for (let i = 0; i < 60; i += 1) p = stepCameraKey('+', p)!;
  const min = Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
  for (let i = 0; i < 120; i += 1) p = stepCameraKey('-', p)!;
  const max = Math.hypot(p.position[0] - p.target[0], p.position[1] - p.target[1], p.position[2] - p.target[2]);
  return Math.abs(min - 3) < 1e-6 && Math.abs(max - 40) < 1e-6;
})());
check('unhandled keys are ignored', stepCameraKey('x', start) === null && stepCameraKey('Home', start) === null);

if (failures > 0) throw new Error(`${failures} framing check(s) failed`);
console.log('all framing checks passed');
