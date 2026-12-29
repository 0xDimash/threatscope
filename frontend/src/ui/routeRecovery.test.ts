import { initI18n, setLocale, t } from '../i18n';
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

// City module copy is synthetic, local and distinct from Logs/AI.
{
  const failures: ModuleFailure[] = ['missing', 'load-error', 'invalid', 'mount-error'];
  const titles = new Set(failures.map((failure) => moduleRecoveryCopy('city', failure).title));
  eq(titles.size, failures.length, 'city failure titles are distinct');
  for (const failure of failures) {
    const copy = moduleRecoveryCopy('city', failure);
    const text = `${copy.eyebrow} ${copy.title} ${copy.body} ${copy.note} ${copy.source}`;
    ok(/Synthetic data/i.test(copy.source) && /no backend request/i.test(copy.source) && /no live feed/i.test(copy.source), 'city labels synthetic no-backend no-live-feed source');
    ok(!/frontend\/|\.ts\b|https?:\/\/|assets\/|\.js\b|raw stack|Error:/i.test(text), `city/${failure} leaks no path or raw error`);
    ok(!/\bready\b|real-time|live telemetry/i.test(text), `city/${failure} makes no ready or live claim`);
  }
  const loading = moduleLoadingCopy('city');
  ok(/loading city/i.test(loading.title), 'city loading title');
  ok(/no backend, live feed or storage/i.test(loading.body), 'city loading names its local boundary');
  ok(/no backend request/i.test(loading.source) && /no live feed/i.test(loading.source), 'city loading source is honest');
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

// Localized recovery/loading copy is resolved through t() on each call.
initI18n({ document: null, storage: null });
const englishRoomErrorTitle = roomRecoveryCopy('room-load-error').title;
const englishLogsSource = moduleRecoveryCopy('logs', 'missing').source;
const englishCityTitle = moduleLoadingCopy('city').title;
for (const locale of ['ru', 'kk'] as const) {
  setLocale(locale);
  const localizedRoomTitles = new Set(roomStates.map((state) => roomRecoveryCopy(state).title));
  eq(localizedRoomTitles.size, roomStates.length, `${locale} room recovery titles stay distinct`);
  for (const state of roomStates) {
    const copy = roomRecoveryCopy(state);
    const text = `${copy.eyebrow} ${copy.title} ${copy.body} ${copy.note} ${copy.source}`;
    ok(copy.eyebrow.length > 0 && copy.body.length > 0 && copy.note.length > 0, `${locale}/${state} copy complete`);
    eq(copy.source, t('status.nothingChanged'), `${locale}/${state} source is localized`);
    ok(copy.source !== 'No room data was changed', `${locale}/${state} does not fall back to English source`);
    ok(!/frontend\/|\.ts\b|https?:\/\/|Error:|raw stack/i.test(text), `${locale}/${state} leaks no path or raw error`);
  }
  ok(roomRecoveryCopy('room-load-error').title !== englishRoomErrorTitle, `${locale} room error title is translated`);
  const fallback = roomLoadingCopy('   ');
  eq(
    fallback.title,
    t('status.roomLoadingTitle', { name: t('status.roomFallbackName') }),
    `${locale} empty space title uses localized fallback`,
  );
  if (locale === 'ru') eq(fallback.title, 'Открытие комнаты', 'RU room loading fallback grammar');
  if (locale === 'kk') eq(fallback.title, 'Бөлме ашылуда', 'KK room loading fallback grammar');
  ok(roomLoadingCopy('Minimal Room').title.includes('Minimal Room'), `${locale} room loading keeps raw space name`);
  ok(roomLoadingCopy('Minimal Room').title !== roomLoadingCopy('   ').title, `${locale} room loading templates name`);

  for (const kind of ['logs', 'ai'] as ModuleKind[]) {
    const failures: ModuleFailure[] = ['missing', 'load-error', 'invalid', 'mount-error'];
    const titles = new Set(failures.map((failure) => moduleRecoveryCopy(kind, failure).title));
    eq(titles.size, failures.length, `${locale} ${kind} failure titles stay distinct`);
    const expectedSource = t(kind === 'logs' ? 'status.localSource' : 'ai.sourceLabel');
    for (const failure of failures) {
      const copy = moduleRecoveryCopy(kind, failure);
      const text = `${copy.eyebrow} ${copy.title} ${copy.body} ${copy.note} ${copy.source}`;
      eq(copy.source, expectedSource, `${locale}/${kind}/${failure} source localized`);
      ok(copy.body.length > 0 && copy.note.length > 0, `${locale}/${kind}/${failure} has body and note`);
      ok(!/frontend\/|\.ts\b|https?:\/\/|assets\/|\.js\b|raw stack|Error:/i.test(text), `${locale}/${kind}/${failure} leaks no path or raw error`);
    }
  }
  ok(
    moduleRecoveryCopy('logs', 'missing').source !== englishLogsSource,
    `${locale} logs source is translated`,
  );
  ok(moduleLoadingCopy('city').title !== englishCityTitle, `${locale} city loading title is translated`);
  ok(moduleRecoveryCopy('city', 'missing').source !== 'Synthetic data · no backend request · no live feed', `${locale} city source is translated`);
  for (const failure of ['missing', 'load-error', 'invalid', 'mount-error'] as ModuleFailure[]) {
    const copy = moduleRecoveryCopy('city', failure);
    ok(copy.eyebrow.length > 0 && copy.body.length > 0 && copy.note.length > 0, `${locale}/city/${failure} copy complete`);
    ok(copy.source === t('status.citySource'), `${locale}/city/${failure} source localized`);
  }
  eq(moduleLoadingCopy('logs').title, t('logs.loading'), `${locale} logs loading title localized`);
  eq(moduleLoadingCopy('ai').title, t('ai.loading'), `${locale} AI loading title localized`);
  eq(moduleLoadingCopy('logs').source, t('status.localSource'), `${locale} logs loading source localized`);
  eq(moduleLoadingCopy('ai').source, t('ai.sourceLabel'), `${locale} AI loading source localized`);
}
setLocale('en');
eq(roomRecoveryCopy('room-load-error').title, englishRoomErrorTitle, 'EN recovery copy returns after switching back');

console.log('routeRecovery: ok');
