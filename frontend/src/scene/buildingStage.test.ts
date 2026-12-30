/**
 * Tests for the tower elevation ruler's pure tick layout. Plain script; run from `frontend/`:
 *   npm test -- buildingStage
 */
import { towerStageTicks } from './buildingStage';
import { TOWER_MODEL } from './towerModel';
import { BUILDING_MODEL } from './buildingModel';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const ticks = towerStageTicks(TOWER_MODEL);
check('40-floor tower has one tick per floor', ticks.length === 40 && ticks.every((t, i) => t.level === i));
check('tick heights follow floor elevation', ticks.every((t, i) => t.y === TOWER_MODEL.floors[i].elevation && Math.abs(t.y - t.level * 4) < 1e-9));
check('labels mark L0, decades and L39 only', ticks.filter((t) => t.label).map((t) => t.text).join(',') === 'L0,L10,L20,L30,L39');
check('major ticks mark every fifth floor plus top', ticks.filter((t) => t.major).map((t) => t.level).join(',') === '0,5,10,15,20,25,30,35,39');
check('labels stay within floor codes', ticks.filter((t) => t.label).every((t) => /^L\d+$/.test(t.text)));

const meridian = towerStageTicks(BUILDING_MODEL);
check('3-floor model labels endpoints only', meridian.filter((t) => t.label).map((t) => t.text).join(',') === 'L0,L2');
check('empty model yields no ruler ticks', towerStageTicks({ ...TOWER_MODEL, floors: [] }).length === 0);

if (failures > 0) throw new Error(`building stage tests failed: ${failures}`);
console.log('buildingStage tests passed');
