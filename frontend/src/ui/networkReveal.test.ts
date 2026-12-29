/**
 * Tests for the pure reveal view transform. Plain script; run from `frontend/`:
 *   npm test -- networkReveal
 */
import { NODE, type MapView } from './netLayout';
import { revealViewForNode } from './networkReveal';

function ok(condition: unknown, label: string): void {
  if (!condition) throw new Error(label);
}

function near(actual: number, expected: number, label: string, tolerance = 0.01): void {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
}

const bounds = { width: 5000, height: 3000 };

// Zoomed-out desktop fit (64 assets spread over a big layout): reveal zooms to readable 1:1 only.
const zoomedOut: MapView = { x: 0, y: 0, width: 4400, height: 2400 };
const stage = { stageWidth: 1100, stageHeight: 600 };
const node = { x: 3000, y: 1800 };
const revealed = revealViewForNode(zoomedOut, node, bounds, {
  ...stage,
  sideInset: 16,
  topInset: 16,
  bottomInset: 16,
  pad: 24,
});
near(revealed.width / revealed.height, zoomedOut.width / zoomedOut.height, 'aspect ratio preserved', 1e-6);
near(revealed.width, 1100, 'bounded zoom reaches 1:1 readable scale');
near(revealed.height, 600, 'bounded zoom keeps stage aspect');
const scale = Math.min(stage.stageWidth / revealed.width, stage.stageHeight / revealed.height);
const screenX = (node.x + NODE.width / 2 - revealed.x) * scale;
const screenY = (node.y + NODE.height / 2 - revealed.y) * scale;
near(screenX, stage.stageWidth / 2, 'node centred horizontally');
near(screenY, stage.stageHeight / 2, 'node centred vertically');

// Compact phone view already at 1:1: no zoom change, only pan and top control inset respected.
const phoneFit: MapView = { x: 0, y: 0, width: 390, height: 700 };
const phoneStage = { stageWidth: 390, stageHeight: 700 };
const phoneNode = { x: 100, y: 420 };
const panned = revealViewForNode(phoneFit, phoneNode, { width: 366, height: 1600 }, {
  ...phoneStage,
  sideInset: 16,
  topInset: 58,
  bottomInset: 16,
  pad: 12,
});
near(panned.width, 390, 'compact fit width is unchanged');
near(panned.height, 700, 'compact fit height is unchanged');
const phoneScale = Math.min(phoneStage.stageWidth / panned.width, phoneStage.stageHeight / panned.height);
const phoneY = (phoneNode.y + NODE.height / 2 - panned.y) * phoneScale;
near(phoneY, 58 + (700 - 16 - 58) / 2, 'compact safe area sits below top controls');

// Already zoomed in: keep the user's zoom level, just pan the node into view.
const zoomedIn: MapView = { x: 100, y: 100, width: 275, height: 150 };
const zoomedStage = { stageWidth: 1100, stageHeight: 600 };
const kept = revealViewForNode(zoomedIn, { x: 200, y: 400 }, bounds, {
  ...zoomedStage,
  sideInset: 16,
  topInset: 16,
  bottomInset: 16,
  pad: 24,
});
near(kept.width, 275, 'zoomed-in width kept');
near(kept.height, 150, 'zoomed-in height kept');

// Clamping still keeps the map in view near an edge.
const edge = revealViewForNode(zoomedOut, { x: 0, y: 0 }, bounds, {
  ...stage,
  sideInset: 16,
  topInset: 16,
  bottomInset: 16,
  pad: 24,
});
ok(edge.x + edge.width >= -24 + edge.width * 0.35 - 1e-6, 'edge reveal respects clampView on the left');
ok(edge.y + edge.height >= -24 + edge.height * 0.35 - 1e-6, 'edge reveal respects clampView on the top');

// Degenerate stage/stage size is safe (no NaN).
const degenerate = revealViewForNode(zoomedOut, node, bounds, {
  stageWidth: 0,
  stageHeight: 0,
  sideInset: 16,
  topInset: 16,
  bottomInset: 16,
  pad: 24,
});
ok(Number.isFinite(degenerate.x) && Number.isFinite(degenerate.y), 'zero stage stays finite');
ok(Number.isFinite(degenerate.width) && Number.isFinite(degenerate.height), 'zero stage dimensions stay finite');

console.log('all networkReveal checks passed');
