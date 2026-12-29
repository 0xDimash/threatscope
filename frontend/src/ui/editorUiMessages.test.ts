/**
 * Guards the Space editor / known space notice / offline banner localization:
 * exact EN/RU/KK key and placeholder parity, known component-kind display, model-error
 * translation, raw values staying untouched, and source guards against old English copy.
 * Run from `frontend/`: npm test -- editorUiMessages
 */
import type { Message } from '../i18n/types';
import type { Locale } from '../i18n';
import { COMPONENT_KINDS, type ComponentKind } from '../scene/componentKinds';
import {
  EDITOR_MESSAGES,
  componentKindLabel,
  componentKindShortLabel,
  editorEn,
  editorModelError,
  editorT,
  editorTranslate,
} from './editorUiMessages';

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

const keys = (dict: Record<string, Message>): string[] => Object.keys(dict).sort();
const allStrings = (message: Message): string[] =>
  typeof message === 'string' ? [message] : Object.values(message).filter((value): value is string => typeof value === 'string');
const placeholders = (message: Message): string[] => {
  const text = allStrings(message).join(' ');
  return [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
};

// Exact parity, non-empty plain text, plural shape and placeholder parity.
const enKeys = keys(editorEn);
for (const locale of ['en', 'ru', 'kk'] as const) {
  const dict = EDITOR_MESSAGES[locale] as Record<string, Message>;
  eq(keys(dict), enKeys, `${locale} has exactly the EN editor keys`);
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const enMessage = (editorEn as Record<string, Message>)[key];
    if ((typeof message === 'object') !== (typeof enMessage === 'object')) problems.push(`${key}: shape`);
    if (typeof message === 'string') {
      if (!message.trim()) problems.push(`${key}: empty`);
      if (/[<>]/.test(message)) problems.push(`${key}: HTML angle bracket`);
    } else if (typeof message === 'object') {
      if (typeof message.other !== 'string' || !message.other.trim()) problems.push(`${key}: missing other`);
      for (const [form, text] of Object.entries(message)) {
        if (typeof text !== 'string' || !text.trim()) problems.push(`${key}.${form}: empty`);
        else if (/[<>]/.test(text)) problems.push(`${key}.${form}: HTML angle bracket`);
        if (typeof text === 'string' && !text.includes('{count}')) problems.push(`${key}.${form}: missing {count}`);
      }
    }
    if (JSON.stringify(placeholders(message)) !== JSON.stringify(placeholders(enMessage))) {
      problems.push(`${key}: placeholders`);
    }
  }
  check(`${locale} editor messages are non-empty, plain and keep EN shape/placeholders`, problems.length === 0, problems.join('; '));
}

for (const locale of ['ru', 'kk'] as const) {
  const translated = (['dialog.newTitle', 'dialog.editTitle', 'kind.rack', 'space.titleShort', 'conn.bannerOffline'] as const)
    .filter((key) => editorTranslate(locale, key) !== editorTranslate('en', key));
  eq(translated.length, 5, `${locale} translates the main visible copy`);
}

// Known component kinds translate; unknown raw values are untouched.
for (const kind of Object.keys(COMPONENT_KINDS) as ComponentKind[]) {
  eq(componentKindLabel(kind, 'en'), COMPONENT_KINDS[kind].label, `EN kind label matches data for ${kind}`);
  check(`RU kind label for ${kind}`, componentKindLabel(kind, 'ru') !== componentKindLabel(kind, 'en') || kind === 'nas');
  check(`KK short kind label for ${kind}`, componentKindShortLabel(kind, 'kk').length > 0);
}
for (const locale of ['en', 'ru', 'kk'] as const) {
  eq(componentKindLabel('future-kind', locale), 'future-kind', `${locale} unknown kind stays raw`);
  eq(componentKindShortLabel('future-kind', locale), 'future-kind', `${locale} unknown short kind stays raw`);
}

// Interpolation keeps raw ids, names, titles and coordinates as values.
eq(editorTranslate('ru', 'selection.note.stale', { id: 'asset-missing-<x>' }), 'Сохранённая привязка asset-missing-<x> отсутствует в текущем инвентаре и остаётся видимой.', 'raw asset id stays unchanged in RU');
eq(editorTranslate('kk', 'space.pushConflict', { title: 'HQ «Lab» <02> & Co' }), '«HQ «Lab» <02> & Co» серверде бар. Сервер көшірмесі көрсетілді.', 'raw title stays unchanged in KK');
eq(editorTranslate('en', 'undo.removed', { kind: componentKindLabel('switch', 'en'), id: 'switch-17' }), 'Removed Switch (switch-17).', 'EN undo message uses localized kind and raw id');

// Move-mode guides quote the real cancel button; KK cancellation says stopped, not failed.
const ruCancelMove = editorTranslate('ru', 'actions.cancelMove');
eq(ruCancelMove, 'Отменить перемещение', 'RU cancel-move button label');
for (const key of ['grid.guideMove', 'selection.note.moving', 'status.moveMode'] as const) {
  const text = editorTranslate('ru', key);
  check(
    `RU ${key} quotes the actual cancel-move button`,
    text.includes(`«${ruCancelMove}»`) && !text.includes('«Отмена перемещения»'),
    text,
  );
}
eq(
  editorTranslate('kk', 'status.moveCancelled'),
  'Жылжыту тоқтатылды. Құрылғы бастапқы позициясында қалады.',
  'KK move-cancelled status says stopped and keeps position',
);

// Number/plural formatting via Intl and EN fallback for unknown locales.
const groupedRu = new Intl.NumberFormat('ru').format(1234);
eq(editorTranslate('ru', 'deviceCount', { count: 1234 }), `${groupedRu} устройства`, 'RU count uses Intl and few form');
eq(editorTranslate('ru', 'deviceCount', { count: 1 }), '1 устройство', 'RU one device');
eq(editorTranslate('ru', 'deviceCount', { count: 5 }), '5 устройств', 'RU many devices');
eq(editorTranslate('kk', 'deviceCount', { count: 7 }), '7 құрылғы', 'KK device count');
eq(editorTranslate('ru', 'selection.note.shared', { count: 1, total: 2 }), 'В этой ячейке ещё 1 устройство; все записи (2) хранятся отдельно в списке устройств.', 'RU one shared-slot note');
eq(editorTranslate('ru', 'selection.note.shared', { count: 2, total: 3 }), 'В этой ячейке ещё 2 устройства; все записи (3) хранятся отдельно в списке устройств.', 'RU few shared-slot note');
eq(editorTranslate('en', 'space.titleLong', { max: 40 }), 'Keep it under 40 characters.', 'EN max title');
eq(editorTranslate('kk', 'space.createdOffline'), 'Бэкенд офлайн — кеңістік осы құрылғыда кэштеледі және келесі жүктеуде синхрондалады.', 'KK offline create notice');
eq(editorTranslate('xx' as Locale, 'dialog.newTitle'), 'New space', 'unknown locale falls back to EN');
eq(editorT('dialog.newTitle', undefined, 'ru'), 'Новое пространство', 'pure locale lookup');

// Known roomEditorModel errors localize without changing the model; unknown text returns null.
eq(editorModelError('Choose a grid slot.', 'ru'), 'Выберите ячейку сетки.', 'model error grid slot');
eq(editorModelError('A space can hold at most 64 devices. Remove one before adding another.', 'ru'), 'В пространстве может быть не более 64 устройств. Сначала удалите одно.', 'model error count limit');
eq(editorModelError('Could not create a unique component id. Try again.', 'kk'), 'Бірегей компонент ID жасау мүмкін болмады. Қайталап көріңіз.', 'model error unique id');
eq(editorModelError('That slot already holds a device.', 'ru'), 'Эта ячейка уже занята устройством.', 'model error occupied slot');
eq(editorModelError('Choose Move selected first.', 'kk'), 'Алдымен «Таңдалғанды жылжыту» түймесін таңдаңыз.', 'model error choose move');
eq(editorModelError('The selected device is no longer here.', 'ru'), 'Выбранное устройство больше не здесь.', 'model error missing selected');
const occupied = editorModelError(
  'Row 2, column 3 is occupied by switch (switch-stack). Choose an empty slot or cancel the move.',
  'ru',
);
check(
  'occupied-slot model error translates the kind and keeps raw id',
  occupied === 'Строка 2, столбец 3 занята: Коммутатор (switch-stack). Выберите пустую ячейку или отмените перемещение.',
  occupied ?? 'null',
);
eq(editorModelError('Some future model error.', 'ru'), null, 'unknown model error stays null for fallback');
eq(editorModelError(undefined, 'ru'), null, 'missing model error stays null');

// Source guards: in-place locale repaint, cleanup and no old English UI literals.
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const newSpace = read('src/ui/newSpace.ts');
const spaces = read('src/ui/spaces.ts');
const connection = read('src/ui/connection.ts');
const messages = read('src/ui/editorUiMessages.ts');
const css = read('src/ui/roomBuilder.css');

check('newSpace imports the isolated editor messages and locale subscription', newSpace.includes("from './editorUiMessages'") && newSpace.includes("from '../i18n'") && newSpace.includes('subscribeLocale('));
check('newSpace repaints in place and unsubscribes on close', newSpace.includes('repaintLocale') && newSpace.includes('stopLocale();'));
check('newSpace keeps input/state while repainting copy', newSpace.includes('applyStaticCopy()') && newSpace.includes('applyPaletteCopy()') && !/input\.value\s*=/.test(newSpace.slice(newSpace.indexOf('const repaintLocale'), newSpace.indexOf('const setBusy'))));
const newSpaceLegacy = [
  "'Edit space'", "'New space'", 'Loading inventory…', 'Not bound to an asset', 'Clear all devices',
  'Component tools', 'Room grid and selected device', 'No device selected.', 'Move selected', 'Cancel move',
  'Remove selected', 'Save changes', 'Create space', 'Could not add the device.', 'Could not save the space.',
  'Could not create the space.', 'Move cancelled.', 'Move mode: choose', 'Pick a type, then choose',
];
check('newSpace has no old hardcoded English UI copy', newSpaceLegacy.every((literal) => !newSpace.includes(literal)), newSpaceLegacy.filter((literal) => newSpace.includes(literal)).join(', '));
check('newSpace does not translate raw record ids/titles as keys', !/editorT\((?:record|item|space)\./.test(newSpace) && !/componentKindLabel\(.*\?/.test(newSpace));

check('spaces localizes known errors/notices while leaving titles/records as placeholders', spaces.includes("from './editorUiMessages'") && !spaces.includes('editorT(space.title') && /title: space\.title/.test(spaces) && /title: space\.name/.test(spaces));
const spacesLegacy = [
  'Give the space a name (at least 2 characters).', 'Backend offline', 'The server sent a response this app could not read.',
  'already exists on the server', 'The server could not list spaces', 'You already have', 'Saved on this device',
  'That space no longer exists.', 'The built-in room cannot be deleted.',
];
check('spaces has no old hardcoded error/notice copy', spacesLegacy.every((literal) => !spaces.includes(literal)), spacesLegacy.filter((literal) => spaces.includes(literal)).join(', '));
check('spaces keeps persistence calls and payload fields intact', ['apiCreateSpace({ id, name: clean', 'apiUpdateSpace(id, { name: clean, components })', 'writeLocal(local)', 'writeSynced()'].every((snippet) => spaces.includes(snippet)));

check('connection localizes banner/retry/reconnected and unsubscribes locale', connection.includes("from './editorUiMessages'") && connection.includes('subscribeLocale(') && connection.includes('stopLocale();') && connection.includes("t('button.retry')"));
check('connection has no old hardcoded banner/retry copy', !connection.includes('The API is unreachable. Showing the offline mock') && !connection.includes("'Retrying…'") && !connection.includes("'Reconnected. Live data is back.'"));

check('editor message module has no HTML sink, network or storage calls', !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(|\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage/.test(messages));
check('editor message module does not edit shared dictionaries', !/from '\.\.\/i18n\/(?:en|ru|kk)'/.test(messages));

check('room builder CSS wraps long localized labels without nowrap clipping', css.includes('overflow-wrap: anywhere') && css.includes('white-space: normal') && !/white-space:\s*nowrap/.test(css));
check('room builder CSS keeps phone breakpoints and touch targets', css.includes('@media (max-width: 700px)') && css.includes('@media (max-width: 360px)') && css.includes('min-height: 44px'));
check(
  'room builder CSS scrolls the body above a fixed action row',
  /\.room-builder-modal\.modal\.wide\s*\{[^}]*display:\s*flex/s.test(css) &&
    /\.room-builder-modal \.room-builder-scroll\s*\{[^}]*overflow-y:\s*auto/s.test(css) &&
    /\.room-builder-modal \.modal-actions\s*\{[^}]*flex:\s*0 0 auto/s.test(css),
);
check(
  'newSpace keeps modal-actions outside room-builder-scroll',
  newSpace.includes('class="room-builder-scroll"') &&
    newSpace.indexOf('class="room-builder-scroll"') < newSpace.indexOf('class="modal-actions"') &&
    newSpace.slice(newSpace.indexOf('class="room-builder-scroll"'), newSpace.indexOf('class="modal-actions"')).includes('class="room-builder"'),
);

if (failures > 0) throw new Error(`${failures} editor message/localization check(s) failed`);
console.log('editorUiMessages: ok');
