/**
 * Guards the narrow Aster floor route and the building page initial-floor wiring.
 * Run from `frontend/`: npm test -- buildingFloorRoute
 */
import { parseRoute } from './shellRoutes';
import { floorViewForLevel, parseBuildingModel } from './buildingData';
import { TOWER_MODEL } from '../scene/towerModel';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
function eq(actual: unknown, expected: unknown, name: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  check(name, a === e, `expected ${e}, got ${a}`);
}

const tower = parseBuildingModel(TOWER_MODEL);
for (const level of ['L0', 'L19', 'L39']) {
  const route = parseRoute(`#/building/aster/${level}`);
  const view = route.name === 'building' ? floorViewForLevel(tower, route.initialFloor?.level ?? '') : null;
  const expectedFloor = TOWER_MODEL.floors.find((floor) => floor.shortName === level);
  check(
    `${level} route resolves to the exact existing Aster floor`,
    route.name === 'building' && route.initialFloor?.variant === 'aster' && view?.kind === 'floor' && view.floorId === expectedFloor?.id,
    JSON.stringify({ route, view, expected: expectedFloor?.id }),
  );
}
eq(parseRoute('#/building'), { name: 'building' }, 'ordinary building route has no floor intent');
eq(floorViewForLevel(tower, 'L40'), null, 'out-of-range route level finds no floor');
eq(floorViewForLevel(tower, 'L01'), null, 'legacy padded level finds no floor');

type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const page = read('src/ui/buildingPage.ts');
const main = read('src/main.ts');

check('building page accepts typed initialFloor intent', /initialFloor\?: BuildingFloorIntent/.test(page) && /options\.initialFloor/.test(page));
check('building page resolves intent against the parsed model and consumes it once', /initialRestoreForModel\(targetModel: BuildingModel\)/.test(page) && /floorViewForLevel\(targetModel, pendingInitialFloor\.level\)/.test(page) && /const effectiveRestore = restore \?\? initialRestoreForModel\(model\)/.test(page) && /pendingInitialFloor = null/.test(page));
check('both 3D and 2D renderers apply the initial floor restore', (page.match(/const effectiveRestore = restore \?\? initialRestoreForModel\(model\)/g) ?? []).length === 2 && (page.match(/applyRestore\((?:nextScene|handle), effectiveRestore\)/g) ?? []).length === 2);
check('main passes the route floor intent into mountBuildingPage', /mountBuildingPage\(pageRoot, \{[\s\S]*?initialFloor: route\.initialFloor/.test(main));
check('building page makes no storage or network calls for the intent', !/fetch\(|localStorage|sessionStorage|indexedDB|sendBeacon/.test(page));

if (failures > 0) throw new Error(`${failures} building floor route check(s) failed`);
console.log('buildingFloorRoute: ok');
