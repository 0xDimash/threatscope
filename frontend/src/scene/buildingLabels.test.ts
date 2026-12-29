/**
 * Tests for building label texture sizing. Plain script; run from `frontend/`: npm test
 */
import { MAX_LABEL_TEXTURE_WIDTH, avoidTopRightControl, labelTextureSize } from './buildingLabels';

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

{
  const viewport = { width: 320, height: 364 };
  const clear = avoidTopRightControl(160, 26, 160, 16, viewport, { critical: true });
  check('critical top-right label moves clear of the mode switch', Boolean(clear && clear.x + 80 <= viewport.width - 152 - 4 && clear.y - 8 >= 0), JSON.stringify(clear));
  check('ordinary label under the top-right control is hidden', avoidTopRightControl(160, 26, 160, 16, viewport, { critical: false }) === null);
  const untouched = avoidTopRightControl(100, 200, 80, 16, viewport, { critical: false });
  check('label away from the control keeps its anchor', untouched?.x === 100 && untouched?.y === 200);
  const narrow = avoidTopRightControl(200, 26, 300, 16, { width: 320, height: 364 }, { critical: true });
  check('wide critical label drops below the control when no left room exists', Boolean(narrow && narrow.y - 8 >= 64), JSON.stringify(narrow));
}

if (failures > 0) {
  throw new Error(`buildingLabels tests failed: ${failures}`);
}
console.log('buildingLabels tests passed');
