/**
 * Tests for the screen-sized device-label helper. Plain script; run from `frontend/`:
 *   node_modules/.bin/esbuild src/scene/labels.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import { labelSpriteHeight, layoutLabels, type LabelCandidate } from './labels';
import { MAX_ROOM_PILL_TEXTURE_WIDTH, roomPillTextureSize } from './textures';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

const at = (d: number, fov: number, h: number, px: number): number => labelSpriteHeight(d, fov, h, px);
const expected = (2 * 10 * Math.tan((55 * Math.PI) / 360) * 30) / 1000;
check('label height follows perspective projection', Math.abs(at(10, 55, 1000, 30) - expected) < 1e-9);
check('label grows with camera distance', at(20, 55, 1000, 30) > at(10, 55, 1000, 30));
check('label shrinks on a taller viewport', at(10, 55, 2000, 30) < at(10, 55, 1000, 30));
check('label stays finite for bad input', Number.isFinite(at(0, 0, 0, 0)) && at(0, 0, 0, 0) > 0);

// collision layout
const viewport = { width: 800, height: 600 };
const candidate = (id: string, x: number, y: number, priority: number): LabelCandidate =>
  ({ id, x, y, width: 100, height: 26, priority });
const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
  Math.abs(a.x - b.x) < 104 && Math.abs(a.y - b.y) < 30;

{
  const lonely = layoutLabels([candidate('a', 100, 100, 1)], viewport);
  check('a single on-screen label stays at its anchor', lonely[0].visible && lonely[0].offsetY === 0);
  check('a label outside the viewport is hidden', !layoutLabels([candidate('a', -500, 100, 1)], viewport)[0].visible);
}

{
  // Two stacked-device labels 14 px apart: the higher-priority one keeps its anchor, the other nudges.
  const placed = layoutLabels([candidate('low', 200, 214, 5), candidate('high', 200, 200, 1)], viewport);
  const high = placed.find((p) => p.id === 'high')!;
  const low = placed.find((p) => p.id === 'low')!;
  check('selected label keeps its anchor', high.visible && high.offsetY === 0);
  check('colliding lower label nudges instead of hiding', low.visible && low.offsetY !== 0);
  check('nudged labels no longer overlap', !overlaps(high, low));
}

{
  // Priority wins regardless of input order, and still never overlaps when many labels fight.
  const items = [
    candidate('a', 300, 300, 10),
    candidate('b', 300, 305, 20),
    candidate('c', 300, 310, 30),
    candidate('selected', 300, 308, -1),
  ];
  const placed = layoutLabels(items, viewport);
  const chosen = placed.find((p) => p.id === 'selected')!;
  check('selected label is placed first even when last in the list', chosen.visible && chosen.offsetY === 0);
  const shown = placed.filter((p) => p.visible);
  check('the selected label is always kept', shown.some((p) => p.id === 'selected'));
  let clash = false;
  for (let i = 0; i < shown.length; i += 1) {
    for (let j = i + 1; j < shown.length; j += 1) if (overlaps(shown[i], shown[j])) clash = true;
  }
  check('no two visible labels overlap', !clash);
}

{
  // maxNudges 0 is the "keep the label on its own device" mode: a collision hides instead of moving.
  const placed = layoutLabels([candidate('low', 200, 210, 5), candidate('high', 200, 200, 1)], viewport, { maxNudges: 0 });
  check('with nudges off the higher priority label stays', placed.find((p) => p.id === 'high')!.visible);
  check('with nudges off a colliding label hides instead of drifting', !placed.find((p) => p.id === 'low')!.visible);
}

const shortPill = roomPillTextureSize(96);
const longPill = roomPillTextureSize(4096);
check('room pill texture uses the larger source grid without changing sprite layout contract', shortPill.height === 144 && shortPill.width === shortPill.logicalWidth && shortPill.scale === 1);
check('long room label texture is bounded, maintaining positive dimensions and text aspect', longPill.width === MAX_ROOM_PILL_TEXTURE_WIDTH && longPill.height > 0 && longPill.scale < 1 && Math.abs(longPill.width / longPill.height - longPill.logicalWidth / 144) < 0.5);
check('malformed/non-finite width safely falls back to one square pill', roomPillTextureSize(Infinity).width === 144 && roomPillTextureSize(-2).height === 144);

if (failures > 0) throw new Error(`${failures} label test(s) failed`);
console.log('all passed');
