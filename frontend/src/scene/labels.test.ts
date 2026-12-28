/**
 * Tests for the screen-sized device-label helper. Plain script; run from `frontend/`:
 *   node_modules/.bin/esbuild src/scene/labels.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import { labelSpriteHeight } from './labels';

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

if (failures > 0) throw new Error(`${failures} label test(s) failed`);
console.log('all passed');
