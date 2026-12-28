/**
 * Tests for the arc cap, fade and pooling. Plain script that throws on failure. Run from `frontend/`:
 *   node_modules/.bin/esbuild src/viz/roomArcs.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import { Scene, Vector3 } from 'three';
import type { SecurityEvent, Severity } from '../types/contract';
import { MAX_ARCS, arcOpacity, createRoomArcsLayer } from './roomArcs';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

const ep = (asset_id: string | null) => ({ ip: '10.0.0.9', host: null, asset_id });
const ev = (severity: Severity): SecurityEvent =>
  ({ src: ep('a'), dst: ep('b'), severity }) as SecurityEvent;
const positions = new Map([['a', new Vector3(-3, 0, 0)], ['b', new Vector3(3, 0, 0)]]);

function make() {
  const scene = new Scene();
  const layer = createRoomArcsLayer({ scene, devicePositions: positions, viewportWidth: 800, viewportHeight: 600 });
  // one Line2 and one packet per arc, plus the unknown-target marker
  const arcCount = (): number => (layer.group.children.length - 1) / 2;
  return { layer, arcCount };
}

// opacity curve
check('opacity starts at zero', arcOpacity(0.8, 0, false, 0.35) === 0);
check('opacity is full mid-life', arcOpacity(0.8, 0.5, false, 0.35) === 0.8);
check('opacity fades out near the end', arcOpacity(0.8, 0.85, false, 0.35) < 0.8 * 0.55);
check('early fade scales the opacity', Math.abs(arcOpacity(0.8, 0.5, true, 0.175) - 0.4) < 1e-9);
check('early fade never goes negative', arcOpacity(0.8, 0.5, true, -0.2) === 0);

// below the cap nothing is evicted
{
  const { layer, arcCount } = make();
  for (let i = 0; i < MAX_ARCS; i += 1) layer.spawn(ev('high'));
  layer.update(0, 0.5);
  check('at the cap, every arc stays', arcCount() === MAX_ARCS);
  layer.dispose();
}

// above the cap the oldest ones leave first, within a short fade
{
  const { layer, arcCount } = make();
  for (let i = 0; i < MAX_ARCS + 20; i += 1) layer.spawn(ev('medium'));
  check('spawning past the cap does not drop arcs at once', arcCount() === MAX_ARCS + 20);
  layer.update(0, 0.1);
  check('the pushed-out arcs are still fading', arcCount() === MAX_ARCS + 20);
  layer.update(0, 0.3);
  check('after the early fade only MAX_ARCS remain', arcCount() === MAX_ARCS);
  layer.update(0, 3);
  check('all arcs end after their lifetime', arcCount() === 0);
  layer.dispose();
}

// a sustained burst never holds more than the cap plus the ones still fading
{
  const { layer, arcCount } = make();
  let peak = 0;
  for (let frame = 0; frame < 600; frame += 1) {
    for (let k = 0; k < 3; k += 1) layer.spawn(ev('critical')); // 180 events/s at 60 fps
    layer.update(frame / 60, 1 / 60);
    peak = Math.max(peak, arcCount());
  }
  check(`180 events/s: peak ${peak} stays near the cap`, peak <= MAX_ARCS + 3 * 22);
  layer.dispose();
}

// clear() empties the room and spawn works afterwards (pooled materials are reusable)
{
  const { layer, arcCount } = make();
  for (let i = 0; i < 10; i += 1) layer.spawn(ev('low'));
  layer.clear();
  check('clear removes every arc', arcCount() === 0);
  for (let i = 0; i < 5; i += 1) layer.spawn(ev('low'));
  layer.update(0, 0.1);
  check('spawn after clear draws again', arcCount() === 5);
  layer.setColor(0x222222);
  layer.resize(1024, 768);
  check('setColor and resize do not throw on pooled arcs', true);
  layer.dispose();
}

// unknown severity falls back to info and does not throw
{
  const { layer, arcCount } = make();
  layer.spawn(ev('nonsense' as Severity));
  check('unknown severity still draws', arcCount() === 1);
  layer.dispose();
}

// Object prototype names as severity must fall back to the info style, never inherited members
{
  const { layer, arcCount } = make();
  layer.spawn(ev('constructor' as Severity));
  layer.spawn(ev('toString' as Severity));
  check('prototype-name severities still draw', arcCount() === 2);
  const widths = layer.group.children
    .filter((child) => (child as { isLine2?: boolean }).isLine2)
    .map((line) => ((line as unknown as { material: { linewidth: number } }).material.linewidth));
  check('prototype-name severities use the info line width', widths.length === 2 && widths.every((w) => w === 1.0));
  layer.dispose();
}

if (failures > 0) throw new Error(`${failures} check(s) failed`);
console.log('all arc checks passed');
