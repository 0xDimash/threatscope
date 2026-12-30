/**
 * Tests for the pure reveal view transform. Plain script; run from `frontend/`:
 *   npm test -- networkReveal
 */
import { NODE, type MapView } from './netLayout';
import { panViewForNode, revealViewForNode } from './networkReveal';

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

// Compact phone view already at 1:1 with the node inside the safe rect: leave it untouched.
const phoneFit: MapView = { x: 0, y: 0, width: 390, height: 700 };
const phoneStage = { stageWidth: 390, stageHeight: 700 };
const phoneNode = { x: 100, y: 420 };
const phoneOptions = {
  ...phoneStage,
  sideInset: 16,
  topInset: 58,
  bottomInset: 16,
  pad: 12,
};
const panned = revealViewForNode(phoneFit, phoneNode, { width: 366, height: 1600 }, phoneOptions);
ok(panned === phoneFit, 'compact fit already safe stays unchanged');
// An off-safe node pans just enough and still respects the top control inset.
const phoneTop = revealViewForNode(
  phoneFit,
  { x: 100, y: 0 },
  { width: 366, height: 1600 },
  phoneOptions,
);
near(phoneTop.width, 390, 'compact pan keeps width');
near(phoneTop.height, 700, 'compact pan keeps height');
near(phoneTop.x, 0, 'compact pan does not move horizontally when the node fits');
near(phoneTop.y, -58, 'compact pan moves just enough to clear the top controls');

// Two-column compact map after the details pane opens: selecting the left card must not recentre
// it and crop the right-hand neighbor that is already visible.
const twoColumnView: MapView = { x: -12, y: -225, width: 390, height: 329 };
const twoColumnOptions = {
  stageWidth: 390,
  stageHeight: 329,
  sideInset: 16,
  topInset: 58,
  bottomInset: 16,
  pad: 12,
};
const egov = { x: 16, y: 30 };
const municipal = { x: 16 + NODE.width + 22, y: 30 };
const keptMap = revealViewForNode(twoColumnView, egov, { width: 366, height: 1600 }, twoColumnOptions);
ok(keptMap === twoColumnView, 'already-safe compact two-column selection keeps the current view');
const keptScale = Math.min(390 / keptMap.width, 329 / keptMap.height);
const safeRight = 390 - 16;
const selectedRight = (egov.x + NODE.width - keptMap.x) * keptScale;
const neighborLeft = (municipal.x - keptMap.x) * keptScale;
const neighborRight = (municipal.x + NODE.width - keptMap.x) * keptScale;
ok(selectedRight <= safeRight && neighborLeft >= 16 && neighborRight <= safeRight, 'selected node and visible neighbor stay in view');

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

// Focus reveal: pan only, keep zoom, and leave an already-visible node untouched.
const focusOptions = {
  stageWidth: 390,
  stageHeight: 700,
  sideInset: 16,
  topInset: 58,
  bottomInset: 16,
  pad: 12,
};
const focusView: MapView = { x: 0, y: 0, width: 390, height: 700 };
const visibleNode = { x: 100, y: 200, width: NODE.width, height: NODE.height };
const untouched = panViewForNode(focusView, visibleNode, { width: 1000, height: 2000 }, focusOptions);
ok(untouched === focusView, 'focusing a fully visible node does not pan');

const farRight = panViewForNode(focusView, { x: 330, y: 200, width: NODE.width, height: NODE.height }, { width: 1000, height: 2000 }, focusOptions);
near(farRight.width, 390, 'focus pan keeps zoom width');
near(farRight.height, 700, 'focus pan keeps zoom height');
near(farRight.x, 330 + NODE.width - (390 - 16), 'focus pan moves just enough horizontally');
near(farRight.y, 0, 'focus pan does not move vertically when the node fits');

const farTop = panViewForNode(focusView, { x: 100, y: 0, width: NODE.width, height: NODE.height }, { width: 1000, height: 2000 }, focusOptions);
near(farTop.x, 0, 'focus pan does not move horizontally when the node fits');
near(farTop.y, -58, 'focus pan respects the compact top control inset');
const farBottom = panViewForNode(focusView, { x: 100, y: 900, width: NODE.width, height: NODE.height }, { width: 1000, height: 2000 }, focusOptions);
near(farBottom.y, 900 + NODE.height - (700 - 16), 'focus pan moves just enough vertically');

// Letterboxed desktop stage: the viewBox aspect differs from the stage aspect.
const desktopFocus = panViewForNode(
  { x: 0, y: 0, width: 4400, height: 2400 },
  { x: 3900, y: 1900, width: NODE.width, height: NODE.height },
  { width: 5000, height: 3000 },
  { stageWidth: 1100, stageHeight: 600, sideInset: 16, topInset: 16, bottomInset: 56, pad: 24 },
);
near(desktopFocus.width, 4400, 'desktop focus pan keeps zoom width');
near(desktopFocus.height, 2400, 'desktop focus pan keeps zoom height');
const dScale = Math.min(1100 / desktopFocus.width, 600 / desktopFocus.height);
const dOffsetX = (1100 - desktopFocus.width * dScale) / 2;
const dOffsetY = (600 - desktopFocus.height * dScale) / 2;
const dLeft = (3900 - desktopFocus.x) * dScale + dOffsetX;
const dTop = (1900 - desktopFocus.y) * dScale + dOffsetY;
ok(dLeft >= 16 - 1e-6 && dLeft + NODE.width * dScale <= 1100 - 16 + 1e-6, 'desktop focus node inside side safe area');
ok(dTop >= 16 - 1e-6 && dTop + NODE.height * dScale <= 600 - 56 + 1e-6, 'desktop focus node clears top and zoom-control inset');

// Node bigger than the safe area centres inside it instead of oscillating.
const huge = panViewForNode(focusView, { x: 100, y: 100, width: 500, height: 52 }, { width: 1000, height: 2000 }, focusOptions);
const hugeLeft = (100 - huge.x) * 1;
near(hugeLeft + 250, 195, 'oversized node centres horizontally');

const focusDegenerate = panViewForNode(focusView, visibleNode, { width: 1000, height: 2000 }, {
  ...focusOptions,
  stageWidth: 0,
  stageHeight: 0,
});
ok(Number.isFinite(focusDegenerate.x) && Number.isFinite(focusDegenerate.y), 'focus pan stays finite for zero stage');

console.log('all networkReveal checks passed');
