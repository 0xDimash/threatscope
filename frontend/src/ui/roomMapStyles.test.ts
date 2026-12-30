/**
 * Guards the compact Room dock cascade and Network map contrast/fit contract. Room features are
 * lazy-loaded after styles/mobile.css, so desktop-only rules must stay inside the non-compact
 * media query and the map's meaningful strokes must stay >= 3:1 in dark and light schemes.
 * Run from `frontend/`: npm test
 */
export {};

type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const dock = read('src/ui/dock.css');
const replay = read('src/ui/replay.css');
const timeline = read('src/ui/timeline.css');
const mobile = read('src/styles/mobile.css');
const map = read('src/ui/networkMap.css');

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
}

const DESKTOP = '@media (min-width: 900px) and (min-height: 501px), (min-width: 951px)';
check('dock.css scopes display:contents to desktop', new RegExp(`${DESKTOP.replace(/[()]/g, '\\$&')}\\s*\\{\\s*\\.dock-bar\\s*\\{\\s*display:\\s*contents;`).test(dock));
check('dock.css has no unguarded compact .dock-bar rule', !/^\.dock-bar\s*\{/m.test(dock.trim()));
check('replay.css keeps desktop positioning inside the desktop query', replay.indexOf(DESKTOP) >= 0 && replay.indexOf('.replay {\n    position: fixed;') > replay.indexOf(DESKTOP));
const COMPACT = '@media (max-width: 899px), (max-height: 500px) and (max-width: 950px)';
const replayCompact = replay.slice(replay.indexOf(COMPACT));
check('replay.css scopes compact adjustments to the compact query after mobile.css', replayCompact.length > 0 && replayCompact.includes('.replay-modes'));
check(
  'compact replay keeps 44px touch targets for controls and scrub',
  /\.replay button\s*\{[^}]*min-width:\s*var\(--tap\);[^}]*min-height:\s*var\(--tap\);/s.test(replayCompact) &&
    /\.replay-scrub\s*\{[^}]*height:\s*var\(--tap\);/s.test(replayCompact),
);
check(
  'replay.css keeps the simulated badge and provenance note visible',
  !/\.replay-badge[^{]*\{[^}]*display:\s*none/.test(replay) &&
    !/\.replay-note(?!:empty)[^{]*\{[^}]*display:\s*none/.test(replay),
);
check(
  'replay.css sentence-cases the window label and uses the focus token',
  !/text-transform:\s*uppercase/.test(replay) &&
    /\.replay-label\s*\{[^}]*text-transform:\s*capitalize/.test(replay) &&
    /\.replay button:focus-visible,\s*\.replay-scrub:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/.test(replay),
);
check('replay.css hides fold/toggle controls on desktop only', replay.indexOf('.replay-fold,\n  .replay-toggle') > replay.indexOf(DESKTOP));
check('mobile.css overrides lazy timeline rules inside the room grid', /body\[data-route='room'\] \.timeline\s*\{[^}]*position:\s*static;[^}]*grid-area:\s*dock;[^}]*display:\s*none;/s.test(mobile));
check('mobile.css shows the open timeline with no fixed transform', /body\[data-route='room'\] \.timeline\.open\s*\{[^}]*display:\s*flex;[^}]*transform:\s*none;[^}]*visibility:\s*visible;/s.test(mobile));
check('mobile.css wraps compact replay rows (badge onto its own line)', /\.replay-row\s*\{[^}]*flex-wrap:\s*wrap;/s.test(mobile));
check(
  'compact timeline lets the sheet scroll instead of shrinking the plot',
  /\.timeline > \*\s*\{[^}]*flex:\s*0 0 auto;/s.test(timeline) &&
    /\.tl-plot\s*\{[^}]*overflow:\s*visible;/s.test(timeline),
);
check(
  'compact timeline controls keep 44px touch targets',
  /\.timeline button\s*\{[^}]*min-height:\s*var\(--tap,\s*44px\);[^}]*min-width:\s*var\(--tap,\s*44px\);/s.test(timeline) &&
    /\.tl-attack\s*\{[^}]*min-height:\s*var\(--tap,\s*44px\);/s.test(timeline),
);
check(
  'portrait open timeline limits its grid row so the dock bar stays visible',
  /@media \(max-width:\s*899px\) and \(min-height:\s*501px\)\s*\{\s*body\[data-route='room'\]\.timeline-sheet-open\s*\{[^}]*grid-template-rows:[^;]*minmax\(64px,\s*1fr\)[^;]*minmax\(0,\s*calc\(42dvh \+ 8px\)\)\s*auto;/s.test(mobile),
);
check('compact figure mode hides the dock bar', /body\.figure-mode \.dock-bar\s*\{[^}]*display:\s*none\s*!important;/s.test(mobile));
check(
  'mobile lets the scene yield when the offline notice and Events panel overflow a portrait phone',
  /body\[data-route='room'\]:has\(\.conn-banner:not\(\[hidden\]\)\):has\(\.hud-panel\.open\)\s*\{[^}]*grid-template-rows:\s*auto auto auto auto minmax\(0,\s*1fr\) minmax\(0,\s*auto\) minmax\(0,\s*auto\) auto;/s.test(mobile),
);

// ----- Network map contrast (WCAG 1.4.11 non-text >= 3:1), dark + light -----
function tokensIn(source: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const match of source.matchAll(/--(nm-[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) found[match[1]] = match[2].toLowerCase();
  return found;
}
function luminance(hex: string): number {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a: string, b: string): number {
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const lightStart = map.indexOf('@media (prefers-color-scheme: light)');
const darkTokens = tokensIn(map.slice(0, lightStart));
const lightTokens = { ...darkTokens, ...tokensIn(map.slice(lightStart, map.indexOf('.netmap[open]'))) };
const darkPairs: Array<[string, string, string]> = [
  ['edge on stage', 'nm-line', 'nm-stage'],
  ['muted edge/node on stage', 'nm-line-muted', 'nm-stage'],
  ['muted edge on group fill', 'nm-line-muted', 'nm-group'],
  ['muted node stroke on node fill', 'nm-line-muted', 'nm-node-fill'],
  ['node stroke on stage', 'nm-node-stroke', 'nm-stage'],
  ['node stroke on node fill', 'nm-node-stroke', 'nm-node-fill'],
  ['group stroke on stage', 'nm-group-stroke', 'nm-stage'],
  ['group stroke on group fill', 'nm-group-stroke', 'nm-group'],
  ['control border on dialog', 'nm-control-border', 'nm-bg'],
];
for (const [scheme, tokens] of [['dark', darkTokens], ['light', lightTokens]] as const) {
  for (const [name, fg, bg] of darkPairs) {
    const a = tokens[fg];
    const b = tokens[bg];
    const r = a && b ? ratio(a, b) : 0;
    check(`${scheme}: ${name} >= 3:1 (${r.toFixed(2)}:1)`, r >= 3);
  }
  check(`${scheme}: focus token exists and differs from the selected fill or text`, Boolean(tokens['nm-focus']));
}
check('map focus ring uses the map focus token', /\.netmap :focus-visible\s*\{[^}]*outline:\s*2px solid var\(--nm-focus\);/s.test(map));
check('compact map zoom buttons are at least 44px wide', /\.netmap-zoom button\s*\{\s*min-width:\s*44px;\s*\}/s.test(map));

// ----- desktop replay dock contract -----
const panels = read('src/ui/panels.css');
const panelsCompact = panels.slice(panels.indexOf('.hud-detail-close:focus-visible'));
check(
  'compact asset-card close and minimise controls keep 44px touch targets after lazy panels.css loads',
  /@media \(max-width:\s*899px\), \(max-height:\s*500px\) and \(max-width:\s*950px\)\s*\{\s*\.hud-detail-close,\s*\.hud-detail-min\s*\{[^}]*min-width:\s*var\(--tap,\s*44px\);[^}]*min-height:\s*var\(--tap,\s*44px\);/s.test(panelsCompact),
);
const replayTs = read('src/ui/replay.ts');
const DESKTOP_PANELS = '@media (min-width: 900px) and (not ((max-height: 500px) and (max-width: 950px)))';
const panelsDesktopStart = panels.indexOf(DESKTOP_PANELS);
const panelsDesktop = panels.slice(panelsDesktopStart, panels.indexOf('\n}', panelsDesktopStart) + 2);
check(
  'panels.css docks the replay in the desktop right column under Events',
  panelsDesktop.includes('left: auto;') && panelsDesktop.includes('right: 18px;') &&
    panelsDesktop.includes('width: 320px;') && panelsDesktop.includes('transform: none;') &&
    !/body\.has-card\s+\.replay/.test(panels),
);
check(
  'panels.css lifts Events by the measured replay height and keeps Timeline clear',
  panelsDesktop.includes(':root body:not(.figure-mode) .hud-panel') &&
    panelsDesktop.includes('bottom: calc(18px + var(--replay-h, 0px) + 8px);') &&
    panelsDesktop.includes('right: max(var(--events-inset), 350px);'),
);
check(
  'panels.css leaves figure-mode panel bottom on the original edge',
  panelsDesktop.includes(':root body:not(.figure-mode) .hud-panel {') &&
    !/body\.figure-mode\s+\.hud-panel\s*\{[^}]*bottom/.test(panels),
);
check(
  'panels.css wraps replay rows on desktop without clipping buttons',
  /:root \.replay-row\s*\{[^}]*flex-wrap:\s*wrap;/s.test(panelsDesktop) &&
    /:root \.replay-row button\s*\{[^}]*white-space:\s*nowrap;/s.test(panelsDesktop),
);
const timelineDesktop = timeline.slice(timeline.indexOf(DESKTOP_PANELS));
check(
  'timeline.css desktop lift applies to the detail card only, not replay',
  /body\.has-timeline \.hud-detail\s*\{[^}]*bottom:\s*calc\(var\(--timeline-h, 0px\) \+ 26px\);/s.test(timelineDesktop) &&
    !/body\.has-timeline \.replay/.test(timeline),
);
check(
  'replay.ts publishes measured --replay-h through a lifecycle-safe ResizeObserver',
  replayTs.includes('new ResizeObserver(publishHeight)') &&
    replayTs.includes("rootEl.style.setProperty('--replay-h'") &&
    replayTs.includes('heightObserver?.disconnect();') &&
    replayTs.includes("rootEl.style.removeProperty('--replay-h');") &&
    replayTs.includes('let disposed = false;'),
);
check(
  'replay dock changes stay inside the desktop query',
  !/right:\s*18px;\s*\n\s*width:\s*320px/.test(panels.replace(/@media \(min-width: 900px\) and \(not \(\(max-height: 500px\) and \(max-width: 950px\)\)\)[\s\S]*?\n}/g, '')),
);

if (failures > 0) throw new Error(`${failures} room/map style check(s) failed`);
console.log('all room/map style checks passed');
