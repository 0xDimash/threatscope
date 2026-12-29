import {
  asBuildingScene,
  asCleanup,
  guardAiWorkspace,
  guardBuildingFactory,
  guardCityWorkspace,
  guardLogImport,
  loadOptionalModule,
  moduleErrorText,
} from './shellModules';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

// Guards accept the contracted export names and nothing else.
const logMount = (): void => {};
const aiMount = (): void => {};
const cityMount = (): void => {};
const buildingFactory = (): void => {};
eq(guardLogImport({ mountLogImport: logMount }), logMount, 'log import guard');
eq(guardLogImport({ mountLogImport: 1 }), null, 'log import rejects non-function');
eq(guardLogImport(null), null, 'log import rejects null');
eq(guardAiWorkspace({ mountAiWorkspace: aiMount }), aiMount, 'ai guard');
eq(guardAiWorkspace({}), null, 'ai rejects missing export');
eq(guardCityWorkspace({ mountCityWorkspace: cityMount }), cityMount, 'city guard');
eq(guardCityWorkspace({ mountCityWorkspace: 1 }), null, 'city rejects non-function');
eq(guardCityWorkspace(null), null, 'city rejects null');
eq(guardCityWorkspace({}), null, 'city rejects missing export');
eq(guardBuildingFactory({ createBuildingScene: buildingFactory }), buildingFactory, 'building guard');
eq(guardBuildingFactory('nope'), null, 'building rejects non-object');

eq(typeof asCleanup(undefined), 'function', 'missing cleanup becomes noop');
let called = 0;
asCleanup(() => { called += 1; })();
eq(called, 1, 'cleanup is called');
eq(asCleanup('x')(), undefined, 'non-function cleanup is ignored');

// Scene guard
eq(asBuildingScene(null), null, 'null scene');
eq(asBuildingScene({}), null, 'empty scene is not usable');
const withDispose = { dispose: () => {} };
eq(asBuildingScene(withDispose), withDispose, 'scene with dispose');
const withModel = { getModel: () => null };
eq(asBuildingScene(withModel), withModel, 'scene with model');

// Optional module loader
const missing = await loadOptionalModule({}, './import/index.ts');
eq(missing, { status: 'missing' }, 'missing optional module');
const ready = await loadOptionalModule({ './x.ts': async () => ({ ok: 1 }) }, './x.ts');
eq(ready, { status: 'ready', module: { ok: 1 } }, 'loaded optional module');
const broken = await loadOptionalModule({ './x.ts': async () => { throw new Error('chunk failed'); } }, './x.ts');
eq(broken.status, 'error', 'broken optional module');
eq(moduleErrorText(new Error('chunk failed')), 'chunk failed', 'error message');
eq(moduleErrorText('weird'), 'The module could not be loaded.', 'non-error text');

console.log('shellModules: ok');
