/**
 * Tests for the compact detail pane state and resize math. Plain script; run from `frontend/`:
 *   npm test -- networkPane
 */
import { detailsOpenFor, resizeMapView, type PaneInsets } from './networkPane';
import type { MapView } from './netLayout';

function ok(condition: unknown, label: string): void {
  if (!condition) throw new Error(label);
}

function near(actual: number, expected: number, label: string, tolerance = 0.01): void {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
}

// Pane state: desktop always open; compact follows explicit preference or content default.
ok(detailsOpenFor({ compact: false, preference: 'closed', hasEvent: false, hasSelection: false }), 'desktop ignores compact collapse');
ok(!detailsOpenFor({ compact: true, preference: null, hasEvent: false, hasSelection: false }), 'compact empty starts collapsed');
ok(detailsOpenFor({ compact: true, preference: null, hasEvent: false, hasSelection: true }), 'compact selection opens by default');
ok(detailsOpenFor({ compact: true, preference: null, hasEvent: true, hasSelection: false }), 'compact event opens by default');
ok(!detailsOpenFor({ compact: true, preference: 'closed', hasEvent: true, hasSelection: true }), 'explicit collapse survives selection/event');
ok(detailsOpenFor({ compact: true, preference: 'open', hasEvent: false, hasSelection: false }), 'explicit open survives no selection');

const bounds = { width: 366, height: 1600 };
const inset = (top: number, side = 16): PaneInsets => ({ top, right: side, bottom: side, left: side });

// Compact portrait: details collapse grows the stage downwards. Keep scale 1:1 and the top anchor.
const compactView: MapView = { x: 0, y: -70, width: 390, height: 330 };
const topSafe = inset(58);
const grew = resizeMapView(compactView, bounds, { width: 390, height: 330 }, { width: 390, height: 700 }, {
  pad: 12, oldSafe: topSafe, newSafe: topSafe, anchor: 'top',
});
near(grew.width, 390, 'compact collapse keeps width scale');
near(grew.height, 700, 'compact collapse keeps height fill, no letterbox');
near(grew.x, 0, 'compact collapse keeps horizontal center');
near(grew.y, -70, 'compact collapse keeps map top under controls');

// Compact orientation: width changes around the same center, scale stays 1:1, no letterbox.
const rotated = resizeMapView(compactView, bounds, { width: 390, height: 700 }, { width: 844, height: 290 }, {
  pad: 12, oldSafe: topSafe, newSafe: topSafe, anchor: 'top',
});
near(rotated.width, 844, 'rotation keeps width scale');
near(rotated.height, 290, 'rotation fills height without letterbox');
near(rotated.x + rotated.width / 2, 195, 'rotation keeps horizontal center');
near(rotated.y, -70, 'rotation keeps top anchor');

// Desktop: window resize keeps scale and view center.
const desktopView: MapView = { x: 100, y: 50, width: 1200, height: 800 };
const desktopGrew = resizeMapView(desktopView, { width: 4000, height: 3000 }, { width: 900, height: 600 }, { width: 1100, height: 700 }, {
  pad: 24, oldSafe: inset(16), newSafe: inset(16), anchor: 'center',
});
const oldScale = Math.min(900 / 1200, 600 / 800);
near(Math.min(1100 / desktopGrew.width, 700 / desktopGrew.height), oldScale, 'desktop resize keeps scale');
near(desktopGrew.x + desktopGrew.width / 2, 700, 'desktop resize keeps center x');
near(desktopGrew.y + desktopGrew.height / 2, 450, 'desktop resize keeps center y');

// A selected node visible before is kept in the new safe area under the top controls.
const node = { x: 180, y: 100, width: 156, height: 52 };
const showed = resizeMapView({ x: 0, y: -70, width: 844, height: 290 }, bounds, { width: 844, height: 290 }, { width: 520, height: 290 }, {
  pad: 12, oldSafe: inset(58), newSafe: inset(58), anchor: 'top', node,
});
const scale = Math.min(520 / showed.width, 290 / showed.height);
const nodeLeft = (node.x - showed.x) * scale;
const nodeTop = (node.y - showed.y) * scale;
ok(nodeLeft >= 16 - 0.01 && nodeLeft + node.width * scale <= 520 - 16 + 0.01, 'visible selected node kept horizontally in safe area');
ok(nodeTop >= 58 - 0.01 && nodeTop + node.height * scale <= 290 - 16 + 0.01, 'visible selected node kept under top controls');
near(Math.min(520 / showed.width, 290 / showed.height), 1, 'keeping selected node in view does not zoom');

// A selected node the user panned off-screen is not pulled back on resize.
const offscreen = { x: 320, y: 900, width: 156, height: 52 };
const panned = resizeMapView({ x: 0, y: -70, width: 390, height: 330 }, bounds, { width: 390, height: 330 }, { width: 390, height: 700 }, {
  pad: 12, oldSafe: topSafe, newSafe: topSafe, anchor: 'top', node: offscreen,
});
near(panned.y, -70, 'off-screen selected node does not trigger a pan');
near(panned.height, 700, 'off-screen selected node keeps scale');

// Degenerate sizes stay finite.
const degenerate = resizeMapView(compactView, bounds, { width: 0, height: 0 }, { width: 0, height: 0 }, {
  pad: 12, oldSafe: topSafe, newSafe: topSafe, anchor: 'top', node,
});
ok(Number.isFinite(degenerate.x) && Number.isFinite(degenerate.y) && Number.isFinite(degenerate.width), 'zero stage stays finite');

console.log('all networkPane checks passed');
