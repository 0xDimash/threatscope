/**
 * Tests for the single-owner building buffer sizing (no double DPR scaling). Plain script; npm test
 */
import { BUILDING_MAX_BUFFER_SIDE, BUILDING_MAX_PIXEL_RATIO, buildingBufferSize } from './buildingSizing';

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

{
  const desktop = buildingBufferSize(1440, 900, 1);
  check('DPR 1 desktop uses CSS pixels', desktop.width === 1440 && desktop.height === 900 && desktop.ratio === 1);
}
{
  // Retina laptop: CSS 1440×900 at DPR 2 → 2160×1350 capped to 2048×1280 (never 3072×1920).
  const retina = buildingBufferSize(1440, 900, 2);
  check('Retina buffer caps at 2048 on the long side', retina.width === 2048 && retina.height === 1280 && retina.ratio === BUILDING_MAX_PIXEL_RATIO);
  check('Retina buffer is never the double-scaled 3072×1920', retina.width !== 3072 && retina.height !== 1920);
  check('Retina buffer preserves aspect ratio within rounding', Math.abs(retina.width / retina.height - 1440 / 900) < 1e-3);
}
{
  // Phone 390×844 at DPR 3 uses the 1.5 cap once: 585×1266, not 877×1899.
  const phone = buildingBufferSize(390, 844, 3);
  check('phone buffer applies the 1.5 ratio exactly once', phone.width === 585 && phone.height === 1266 && phone.ratio === 1.5);
  const low = buildingBufferSize(390, 844, 1);
  check('phone at DPR 1 stays at CSS pixels', low.width === 390 && low.height === 844);
  const tablet = buildingBufferSize(768, 1024, 2);
  check('tablet Retina buffer stays under the cap', tablet.width === 1152 && tablet.height === 1536 && tablet.width <= BUILDING_MAX_BUFFER_SIDE && tablet.height <= BUILDING_MAX_BUFFER_SIDE);
}
{
  const tall = buildingBufferSize(320, 800, 2);
  check('tall 320×800@2 buffer is 480×1200', tall.width === 480 && tall.height === 1200);
  const huge = buildingBufferSize(4000, 3000, 2);
  check('both sides respect the 2048 max', huge.width <= 2048 && huge.height <= 2048 && huge.width === 2048);
  const edge = buildingBufferSize(Number.NaN, 0, Number.NaN);
  check('invalid inputs fall back to a safe 1×1 buffer', edge.width === 1 && edge.height === 1 && edge.ratio === 1);
  const zeroDpr = buildingBufferSize(800, 600, 0);
  check('zero DPR falls back to ratio 1', zeroDpr.width === 800 && zeroDpr.height === 600 && zeroDpr.ratio === 1);
}

if (failures > 0) throw new Error(`${failures} building sizing test(s) failed`);
console.log('all building sizing checks passed');
