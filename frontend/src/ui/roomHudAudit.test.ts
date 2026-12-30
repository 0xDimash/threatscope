/**
 * Focused guards for the Room HUD stage contrast fix and localized main.ts notifications.
 * Run from `frontend/`: npm test -- roomHudAudit
 */
import { translate } from '../i18n';

type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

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

const hud = read('src/ui/hud.ts');
const sceneCss = read('src/styles/scene.css');
const menuCss = read('src/styles/menu.css');
const mobileCss = read('src/styles/mobile.css');
const main = read('src/main.ts');

// Stage labels keep full opacity; progress lives in a separate meter with accessible values.
check('hud never opacity-scales stage labels', !/item\.style\.opacity/.test(hud));
check(
  'hud renders a separate stage meter and localized label',
  hud.includes("item.setAttribute('role', 'meter')") &&
    hud.includes('hud-kill-meter') &&
    hud.includes('hud-kill-fill') &&
    hud.includes('hud-kill-label') &&
    hud.includes('aria-valuemin') &&
    hud.includes('aria-valuemax') &&
    hud.includes('aria-valuenow') &&
    hud.includes('aria-valuetext'),
);
check('hud clamps progress instead of altering state data', hud.includes('Math.min(1, Math.max(0, raw))'));
check(
  'hud localizes known risk state and top types, leaving unknown values raw',
  hud.includes('roomRiskStateLabel(risk.state)') && hud.includes('roomTopTypesLabel(risk.top_types)'),
);
check('hud no longer passes raw risk.state or raw top_types.join', !hud.includes('detailRow(roomT(\'hud.row.state\'), risk.state)') && !hud.includes('risk.top_types.join(\', \')'));
check(
  'hud remembers the detail opener and returns focus to it (or the scene) on close',
  hud.includes('let detailOpener') &&
    hud.includes('detailOpener = active instanceof HTMLElement') &&
    hud.includes('!detail.contains(active)') &&
    hud.includes('const target = opener && opener.isConnected') &&
    hud.includes("document.querySelector<HTMLElement>('#scene')") &&
    hud.includes('target?.focus({ preventScroll: true })'),
);

// Meter uses currentColor (white on dark, black in figure-mode light) and has no animation.
check(
  'scene.css meter uses currentColor and stays static',
  /\.hud-kill-meter\s*\{[^}]*border:\s*1px solid currentColor/s.test(sceneCss) &&
    /\.hud-kill-fill\s*\{[^}]*background:\s*currentColor/s.test(sceneCss) &&
    !/\.hud-kill(?:-meter|-fill)?\s*\{[^}]*animation/s.test(sceneCss) &&
    !/\.hud-kill(?:-meter|-fill)?\s*\{[^}]*transition/s.test(sceneCss),
);
check(
  'scene.css keeps stage labels opaque when the feed is reconnecting or offline',
  /#hud \.hud-banner\[data-link='reconnecting'\] \.hud-banner-kill,\s*#hud \.hud-banner\[data-link='offline'\] \.hud-banner-kill\s*\{[^}]*opacity:\s*1/s.test(sceneCss),
);
check('mobile compact keeps the banner kill-chain hidden', /\.hud-banner-counts,\s*\.hud-banner-kill,\s*\.hud-kill\s*\{\s*display:\s*none;/s.test(mobileCss) && /\.hud-banner-kill\s*\{\s*display:\s*none;/s.test(sceneCss));
check(
  'mobile compact banner wraps the threat level instead of overflowing narrow locales',
  /\.hud-banner\s*\{[^}]*flex-wrap:\s*wrap;/s.test(mobileCss) &&
    /\.hud-banner-level\s*\{[^}]*min-width:\s*0;[^}]*max-width:\s*100%;[^}]*white-space:\s*normal;[^}]*overflow-wrap:\s*anywhere;/s.test(mobileCss),
);

// Measured token contrast: dark (#c9c5ba on hud-strong over black) and figure-mode light (#000 on white).
function rgba(value: string): [number, number, number, number] {
  if (value.startsWith('#')) {
    const h = value.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
  }
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, parts[3] ?? 1];
}
function luminance(rgb: [number, number, number]): number {
  const c = rgb.map((v) => {
    const n = v / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a: [number, number, number], b: [number, number, number]): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function composite(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
  return [fg[0] * fg[3] + bg[0] * (1 - fg[3]), fg[1] * fg[3] + bg[1] * (1 - fg[3]), fg[2] * fg[3] + bg[2] * (1 - fg[3])];
}
const text2 = rgba((/--text-2:\s*(#[0-9a-fA-F]{6})/.exec(menuCss) ?? [])[1] ?? '#000000');
const hudStrong = rgba((/--hud-strong:\s*(rgba\([^)]+\))/.exec(menuCss) ?? [])[1] ?? 'rgba(0,0,0,0)');
const darkBg = composite(hudStrong, [0, 0, 0]);
const darkRatio = ratio([text2[0], text2[1], text2[2]], darkBg);
check(`dark stage label contrast >= 4.5:1 (${darkRatio.toFixed(2)}:1)`, darkRatio >= 4.5);
const lightBg = composite([255, 255, 255, 0.92], [255, 255, 255]);
const lightRatio = ratio([0, 0, 0], lightBg);
check(`figure-mode stage label contrast >= 4.5:1 (${lightRatio.toFixed(2)}:1)`, lightRatio >= 4.5);
check('figure-mode keeps stage label black', /body\.figure-mode \.hud-kill[\s\S]*?color:\s*#000000/.test(sceneCss));

// main.ts notifications use typed keys and never keep old fixed English text.
const oldEnglish = [
  'This space no longer exists on the server. It may have been deleted elsewhere.',
  'Risk numbers may be out of date.',
  'Device details could not be loaded.',
  'The network map could not be loaded.',
  'Room devices could not be loaded.',
  'No events to export.',
  'That space is not available. Back to the workspace.',
  '3D view restored.',
  'Only the newest ',
  'The server could not be reached, so these are only the events on screen.',
  'Saved ${chosen.length} events to',
];
check('main.ts has no fixed English notice literals', oldEnglish.every((text) => !main.includes(text)), oldEnglish.filter((text) => main.includes(text)).join(' | '));
for (const key of [
  'workspace.roomMissing',
  'room.riskStale',
  'workspace.deviceDetailsError',
  'workspace.mapError',
  'workspace.roomDevicesError',
  'room.exportTruncated',
  'room.exportOfflineNote',
  'room.exportEmpty',
  'room.exportSaved',
  'workspace.spaceUnavailable',
  'room.viewRestored',
]) {
  check(`main.ts uses ${key}`, main.includes(`'${key}'`));
}
const filename = 'threatscope-room-events-20261229-1200.csv';
const rawStatus = 'HTTP 500: upstream raw detail';
eq(
  translate('ru', 'room.riskStale', { status: rawStatus }),
  `${rawStatus} Оценки риска могут быть устаревшими.`,
  'RU stale-risk notice keeps raw server status/detail',
);
eq(
  translate('ru', 'room.exportSaved', { count: 2, filename }),
  `Сохранено 2 события в ${filename}.`,
  'RU saved-events notice pluralizes count and keeps filename raw',
);
eq(
  translate('ru', 'room.exportSaved', { count: 5, filename }),
  `Сохранено 5 событий в ${filename}.`,
  'RU saved-events notice many form',
);
eq(
  translate('kk', 'room.exportSaved', { count: 2, filename }),
  `2 оқиға ${filename} файлына сақталды.`,
  'KK saved-events notice keeps filename raw',
);
for (const key of [
  'workspace.roomDevicesError',
  'workspace.spaceUnavailable',
  'room.riskStale',
  'room.exportEmpty',
  'room.exportOfflineNote',
  'room.viewRestored',
] as const) {
  const en = translate('en', key, { status: 's' });
  check(`RU localizes ${key}`, translate('ru', key, { status: 's' }) !== en);
  check(`KK localizes ${key}`, translate('kk', key, { status: 's' }) !== en);
}

if (failures > 0) throw new Error(`${failures} Room HUD audit check(s) failed`);
console.log('roomHudAudit: ok');
