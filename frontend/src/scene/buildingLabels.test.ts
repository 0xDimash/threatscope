/**
 * Tests for building label texture sizing. Plain script; run from `frontend/`: npm test
 */
import { MAX_LABEL_TEXTURE_WIDTH, labelTextureSize } from './buildingLabels';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

{
  const short = labelTextureSize(120);
  check('short label keeps base pill height and aspect', short.width === 184 && short.height === 120 && short.scale === 1);
  const room = labelTextureSize(320);
  check('room pill is wide enough for its text padding', room.width === 384 && room.height === 120);
  const long = labelTextureSize(3000);
  check('long caption is capped at 2048px wide', long.width === MAX_LABEL_TEXTURE_WIDTH && long.width <= 2048);
  check('long caption scales height with the width cap instead of clipping', long.height < 120 && long.height >= 64 && long.scale < 1 && long.scale > 0.5);
  check('zero/negative width still yields a valid positive texture', labelTextureSize(-50).width === 120 && labelTextureSize(0).height === 120);
  check('texture budget constant stays within the 2048 guard', MAX_LABEL_TEXTURE_WIDTH === 2048);
}

if (failures > 0) {
  throw new Error(`buildingLabels tests failed: ${failures}`);
}
console.log('buildingLabels tests passed');
