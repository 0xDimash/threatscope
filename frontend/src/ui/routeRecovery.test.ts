import {
  classifySceneFailure,
  moduleLoadingCopy,
  moduleRecoveryCopy,
  roomLoadingCopy,
  roomRecoveryCopy,
  type ModuleFailure,
  type ModuleKind,
} from './routeRecovery';

function ok(condition: boolean, label: string): void {
  if (!condition) throw new Error(label);
}

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

// Scene failure classification keeps WebGL distinct from a generic 3D start failure.
eq(classifySceneFailure(new Error('anything'), false), 'webgl', 'WebGL probe false');
eq(classifySceneFailure(new Error('Error creating WebGL context.'), true), 'webgl', 'WebGL error message');
eq(classifySceneFailure(new Error('Cannot read properties of null'), true), 'scene', 'generic scene error');
eq(classifySceneFailure('weird', false), 'webgl', 'non-error WebGL probe false');

// Room copy is distinct between download failure, WebGL unavailability, scene start failure
// and a graphics context lost after startup.
const roomStates = [
  'room-load-error',
  'webgl-unavailable',
  'scene-start-error',
  'graphics-interrupted',
  'graphics-lost',
] as const;
const roomTitles = new Set(roomStates.map((state) => roomRecoveryCopy(state).title));
eq(roomTitles.size, roomStates.length, 'room recovery titles are distinct');
ok(/didn't finish downloading/i.test(roomRecoveryCopy('room-load-error').body), 'room download copy says download failed');
ok(/WebGL/.test(roomRecoveryCopy('webgl-unavailable').body), 'WebGL copy names WebGL');
ok(/couldn't start/i.test(roomRecoveryCopy('scene-start-error').title), 'scene copy says could not start');
for (const state of ['graphics-interrupted', 'graphics-lost'] as const) {
  const copy = roomRecoveryCopy(state);
  const text = `${copy.eyebrow} ${copy.title} ${copy.body} ${copy.note} ${copy.source}`;
  ok(/reload/i.test(copy.note), `${state} offers an explicit reload`);
  ok(/go back to the workspace/i.test(copy.note), `${state} offers an explicit back`);
  ok(!/frontend\/|\.ts\b|https?:\/\/|Error:|raw stack/i.test(text), `${state} leaks no path, URL or raw error`);
}
const interruptedCopy = roomRecoveryCopy('graphics-interrupted');
ok(/replay/i.test(interruptedCopy.body) && /paused/i.test(interruptedCopy.body) && /resume/i.test(interruptedCopy.body), 'interrupted copy explains a paused replay');

// Module copy distinguishes unavailable, failed download, invalid export and mount failure.
for (const kind of ['logs', 'ai'] as ModuleKind[]) {
  const failures: ModuleFailure[] = ['missing', 'load-error', 'invalid', 'mount-error'];
  const titles = new Set(failures.map((failure) => moduleRecoveryCopy(kind, failure).title));
  eq(titles.size, failures.length, `${kind} failure titles are distinct`);
  for (const failure of failures) {
    const copy = moduleRecoveryCopy(kind, failure);
    const text = `${copy.eyebrow} ${copy.title} ${copy.body} ${copy.note} ${copy.source}`;
    ok(!/frontend\/|\.ts\b|https?:\/\/|assets\/|\.js\b/i.test(text), `${kind}/${failure} leaks no path or URL`);
    ok(!/raw stack|Error:/i.test(text), `${kind}/${failure} has no raw error`);
    if (kind === 'logs') {
      ok(/no backend request/i.test(copy.source), 'logs labels no backend request');
      ok(/nothing uploaded/i.test(copy.source), 'logs labels nothing uploaded');
    } else {
      ok(/no backend request/i.test(copy.source), 'AI labels no backend request');
      ok(/no external AI call/i.test(copy.source), 'AI labels no external AI call');
    }
  }
}

// Loading copy is static and honest about local scope.
const logsLoading = moduleLoadingCopy('logs');
const aiLoading = moduleLoadingCopy('ai');
ok(/loading/i.test(logsLoading.title), 'logs loading title');
ok(/no backend request/i.test(logsLoading.source), 'logs loading local label');
ok(/no external AI call/i.test(aiLoading.source), 'AI loading local label');
const roomLoading = roomLoadingCopy('Minimal Room');
ok(roomLoading.title.includes('Minimal Room'), 'room loading title uses space name');
ok(/loading/i.test(roomLoading.body), 'room loading body says loading');
ok(!/spinner|percent|\d+%/i.test(JSON.stringify(roomLoading)), 'room loading has no fake progress');

console.log('routeRecovery: ok');
