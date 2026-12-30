/**
 * Contract checks for the workspace-home SVG previews and the scoped workspace stylesheet.
 * Plain script, same style as the other source/CSS guards. Run from frontend/: `npm test -- workspacePreview`
 */
import type { ComponentKind, RoomComponent } from '../scene/componentKinds';
import { previewDeviceCount, previewPlacedCount, renderBuildingThumb, renderCityThumb, renderRoomPreview, workspaceDeviceSummary, workspaceKindBreakdown, workspaceSummary } from './workspacePreview';
import { NAV_ITEMS } from './shellRoutes';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
}

const fixture: RoomComponent[] = [
  { id: 'rack', kind: 'rack', x: -4, z: -3, asset_id: null },
  { id: 'switch', kind: 'switch', x: -4, z: -3, asset_id: null },
  { id: 'pc-1', kind: 'pc', x: 2, z: 2, asset_id: null },
  { id: 'pc-2', kind: 'pc', x: 2, z: 2, asset_id: null },
  { id: 'monitor', kind: 'monitor', x: 2, z: 1.6, asset_id: null },
  { id: 'nas', kind: 'nas', x: 5, z: -2, asset_id: null },
  { id: 'cam', kind: 'cam', x: 0, z: -4.5, asset_id: null },
  { id: 'iot', kind: 'iot', x: -1, z: 1, asset_id: null },
];

// ---- honest counts: loaded layout wins over meta, meta only fills a missing layout
check('count uses loaded components when present', previewDeviceCount(fixture, '99 devices · shared') === fixture.length);
check('count falls back to meta digits when coordinates are unavailable', previewDeviceCount(undefined, '8 devices · vertical tracking') === 8);
check('singular meta is read as one device', previewDeviceCount(undefined, '1 device · shared') === 1);
check('missing layout and meta yields no count', previewDeviceCount(undefined, 'vertical tracking') === null);
check('empty loaded layout is an honest zero', previewDeviceCount([], '8 devices') === 0);
check('summary sums only loaded layouts', workspaceSummary([{ components: fixture, meta: '' }, { components: fixture.slice(0, 6) }, { components: fixture.slice(0, 4) }]) === '3 rooms · 18 devices');
check('summary uses singular units and meta fallback', workspaceSummary([{ components: fixture.slice(0, 1) }]) === '1 room · 1 device' && workspaceSummary([{ meta: '8 devices · shared' }]) === '1 room · 8 devices');
check('summary drops the total when any layout is unknown', workspaceSummary([{ components: fixture }, { meta: 'no count' }]) === '2 rooms');
check('summary handles zero rooms', workspaceSummary([]) === '0 rooms');

// ---- genuine dashboard summary figures
const summaryFixture = workspaceDeviceSummary([{ components: fixture }, { components: fixture.slice(0, 4) }]);
check('device summary counts rooms, devices and distinct loaded kinds', summaryFixture.rooms === 2 && summaryFixture.devices === 12 && summaryFixture.types === 7);
check('device summary returns zeros for an empty workspace', JSON.stringify(workspaceDeviceSummary([])) === JSON.stringify({ rooms: 0, devices: 0, types: 0 }));
check('device summary drops unknown totals when a layout is missing', (() => {
  const missing = workspaceDeviceSummary([{ components: fixture }, { meta: 'no count' }]);
  return missing.rooms === 2 && missing.devices === null && missing.types === null;
})());
check('device summary counts distinct kinds from loaded zero-device layouts as zero', (() => {
  const empty = workspaceDeviceSummary([{ components: [] }]);
  return empty.rooms === 1 && empty.devices === 0 && empty.types === 0;
})());
check('device summary keeps meta-only device totals while types stay unknown', (() => {
  const metaOnly = workspaceDeviceSummary([{ meta: '8 devices · shared' }]);
  return metaOnly.devices === 8 && metaOnly.types === null;
})());

// ---- aggregate kind breakdown (actual loaded components only)
const breakdown = workspaceKindBreakdown([{ components: fixture }]);
check(
  'kind breakdown counts the fixture by real kind',
  JSON.stringify(breakdown) === JSON.stringify([
    { kind: 'rack', count: 1 },
    { kind: 'switch', count: 1 },
    { kind: 'pc', count: 2 },
    { kind: 'monitor', count: 1 },
    { kind: 'nas', count: 1 },
    { kind: 'cam', count: 1 },
    { kind: 'iot', count: 1 },
  ]),
  JSON.stringify(breakdown),
);
check(
  'kind breakdown aggregates across available spaces',
  JSON.stringify(
    workspaceKindBreakdown([
      { components: fixture.slice(0, 4) },
      { components: fixture.slice(4) },
    ]),
  ) === JSON.stringify(breakdown),
);
check('kind breakdown omits empty workspace', workspaceKindBreakdown([]) === null);
check(
  'kind breakdown omits unknown/missing layouts instead of guessing',
  workspaceKindBreakdown([{ components: fixture }, { meta: '8 devices · shared' }]) === null &&
    workspaceKindBreakdown([{ components: undefined }]) === null,
);
check(
  'kind breakdown omits loaded zero-device layouts',
  workspaceKindBreakdown([{ components: [] }]) === null,
);
check(
  'kind breakdown groups unknown kinds as other and ignores malformed entries',
  JSON.stringify(
    workspaceKindBreakdown([
      {
        components: [
          { id: 'r', kind: 'rack', x: 0, z: 0, asset_id: null },
          { id: 'u', kind: 'printer', x: 1, z: 1, asset_id: null },
          { id: 'u2', kind: '', x: 1, z: 1, asset_id: null },
          null,
          'raw',
          { id: 'p', kind: 'pc', x: 2, z: 2, asset_id: null },
        ] as unknown as RoomComponent[],
      },
    ]),
  ) === JSON.stringify([
    { kind: 'rack', count: 1 },
    { kind: 'pc', count: 1 },
    { kind: 'other', count: 2 },
  ]),
);
check(
  'kind breakdown keeps custom loaded component counts honest',
  JSON.stringify(
    workspaceKindBreakdown([{ components: [{ id: 'cam-1', kind: 'cam', x: 0, z: 0, asset_id: null }] }]),
  ) === JSON.stringify([{ kind: 'cam', count: 1 }]),
);

// ---- actual room preview
const layout = renderRoomPreview(fixture);
check('layout preview is an accessible SVG img with the real count', layout.startsWith('<svg ') && layout.includes('role="img"') && layout.includes('8 devices placed in a 12 by 10 metre room'));
check('renders one device group per loaded component', (layout.match(/class="wsh-pv-device"/g) ?? []).length === fixture.length);
check('renders every supported kind without NaN', (['rack', 'switch', 'pc', 'monitor', 'nas', 'cam', 'iot'] as ComponentKind[]).every((kind) => layout.includes(`data-kind="${kind}"`)) && !layout.includes('NaN'));
check('every device is drawn as three shaded axonometric faces', (layout.match(/class="wsh-pv-face /g) ?? []).length === fixture.length * 3);
const stacked = renderRoomPreview([
  { id: 'a', kind: 'rack', x: 0, z: 0, asset_id: null },
  { id: 'b', kind: 'switch', x: 0, z: 0, asset_id: null },
]);
const tops = [...stacked.matchAll(/wsh-pv-face-top" points="([^"]+)"/g)].map((m) => m[1]);
check('co-located components stack vertically instead of collapsing', tops.length === 2 && tops[0] !== tops[1] && (stacked.match(/class="wsh-pv-device"/g) ?? []).length === 2);

// ---- recognizable type details, same canonical boxes/counts
const kinds: ComponentKind[] = ['rack', 'switch', 'pc', 'monitor', 'nas', 'cam', 'iot'];
for (const kind of kinds) {
  const single = renderRoomPreview([{ id: 'one', kind, x: 0, z: 0, asset_id: null }]);
  check(
    `${kind} keeps three faces and draws projected type details`,
    (single.match(/class="wsh-pv-face /g) ?? []).length === 3 &&
      (single.match(/class="wsh-pv-device"/g) ?? []).length === 1 &&
      /class="wsh-pv-(detail|screen)"/.test(single) &&
      /class="wsh-pv-glyph"/.test(single) &&
      !single.includes('wsh-pv-led') &&
      !single.includes('NaN'),
  );
}
const monitorOnly = renderRoomPreview([{ id: 'm', kind: 'monitor', x: 0, z: 0, asset_id: null }]);
check('monitor draws a dark screen panel without adding devices', monitorOnly.includes('class="wsh-pv-screen"') && (monitorOnly.match(/class="wsh-pv-device"/g) ?? []).length === 1);
check('fixture details do not add labels, links or interactive controls', !/<text\b|<a\b|<button\b|tabindex|onload=/i.test(layout));

const colliding = renderRoomPreview([
  { id: 'a', kind: 'rack', x: 1, z: 1, asset_id: null },
  { id: 'b', kind: 'nas', x: 1.2, z: 1, asset_id: null },
  { id: 'c', kind: 'monitor', x: 1, z: 1.3, asset_id: null },
]);
check('colliding devices at nearby coordinates all render without fabricating a stack count', (colliding.match(/class="wsh-pv-device"/g) ?? []).length === 3 && colliding.includes('3 devices placed'));

const empty = renderRoomPreview([]);
check('empty layout draws the room with no device marks', empty.includes('empty 12 by 10 metre room') && !empty.includes('class="wsh-pv-device"'));

const generic = renderRoomPreview(undefined);
check('undefined coordinates fall back to the generic silhouette', generic.includes('wsh-pv--generic') && generic.includes('Generic room silhouette') && !generic.includes('class="wsh-pv-device"'));
check('generic silhouette makes no count or device claim', !/\bdevices? placed\b|\b\d+\s+devices?\b/i.test(generic.replace(/12 × 10 m/g, '')));
check('out-of-range and non-finite coordinates are clamped, never NaN', (() => {
  const odd = renderRoomPreview([
    { id: 'a', kind: 'rack', x: 99, z: -99, asset_id: null },
    { id: 'b', kind: 'pc', x: Number.NaN, z: Number.POSITIVE_INFINITY, asset_id: null },
  ]);
  return !odd.includes('NaN') && !odd.includes('Infinity') && odd.includes('2 devices placed');
})());

// safe framing: boundary devices and dense layouts remain inside the 480x260 viewBox
function withinViewBox(svg: string): boolean {
  const fit = /<g transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)">/.exec(svg);
  const tx = fit ? Number(fit[1]) : 0;
  const ty = fit ? Number(fit[2]) : 0;
  const scale = fit ? Number(fit[3]) : 1;
  let count = 0;
  for (const match of svg.matchAll(/points="([^"]+)"/g)) {
    const values = match[1].trim().split(/\s+/).map((pair) => pair.split(',').map(Number));
    for (const [x, y] of values) {
      count += 1;
      const px = x * scale + tx;
      const py = y * scale + ty;
      if (!(px >= -0.6 && px <= 480.6 && py >= -0.6 && py <= 260.6)) return false;
    }
  }
  return count > 0;
}

const boundaryCorners: RoomComponent[] = kinds.map((kind, index) => ({
  id: `edge-${index}`,
  kind,
  x: index % 2 === 0 ? -6 : 6,
  z: index % 4 < 2 ? -5 : 5,
  asset_id: null,
}));
const boundary = renderRoomPreview(boundaryCorners);
check('boundary devices are safely framed inside the fixed viewBox', boundary.includes('transform="translate(') && withinViewBox(boundary) && !boundary.includes('NaN'));
const emptyFits = withinViewBox(empty);
check('default empty room fits the viewBox without a fit transform', emptyFits && !empty.includes('transform="translate(') && withinViewBox(layout));

const dense: RoomComponent[] = Array.from({ length: 64 }, (_, index) => ({
  id: `dense-${index}`,
  kind: kinds[index % kinds.length],
  x: index % 8 === 0 ? -6 : index % 8 === 7 ? 6 : -6 + ((index % 8) * 12) / 7,
  z: index < 8 ? -5 : index >= 56 ? 5 : -5 + (Math.floor(index / 8) * 10) / 7,
  asset_id: null,
}));
const denseSvg = renderRoomPreview(dense);
check('64-component layout draws all 64 devices and keeps them in frame', (denseSvg.match(/class="wsh-pv-device"/g) ?? []).length === 64 && denseSvg.includes('64 devices placed') && withinViewBox(denseSvg) && !denseSvg.includes('NaN'));
const piled = renderRoomPreview(Array.from({ length: 64 }, (_, index) => ({ id: `pile-${index}`, kind: kinds[index % kinds.length], x: 0, z: 0, asset_id: null })));
check('64 stacked components stay drawn, counted and framed', (piled.match(/class="wsh-pv-device"/g) ?? []).length === 64 && piled.includes('64 devices placed') && withinViewBox(piled));

const hostile = renderRoomPreview([
  { id: '"><script>alert(1)</script>', kind: '<img src=x onerror=alert(1)>', x: 1, z: 1, asset_id: null },
  null,
  'raw',
  { id: 'bad', kind: 'rack', x: String(Number.NaN), z: {}, asset_id: null },
] as unknown as RoomComponent[]);
const unknownBox = /<g class="wsh-pv-device" data-kind="unknown">([\s\S]*?)<\/g>/.exec(hostile)?.[1];
check(
  'unknown runtime kind renders one neutral box with safe data-kind, no PC detail or raw string',
  Boolean(unknownBox) &&
    (unknownBox!.match(/class="wsh-pv-face /g) ?? []).length === 3 &&
    !/wsh-pv-(detail|glyph|screen)/.test(unknownBox!) &&
    !hostile.includes('data-kind="pc"') &&
    hostile.includes('data-kind="rack"') &&
    (hostile.match(/class="wsh-pv-device"/g) ?? []).length === 2,
);
check(
  'malformed and hostile entries render safely as neutral unknown boxes without injection',
  !/script|onerror|img src=|<text/i.test(hostile) &&
    !hostile.includes('NaN') &&
    !hostile.includes('<img') &&
    hostile.includes('data-kind="unknown"') &&
    hostile.includes('2 devices placed'),
);
const safeKinds = [...hostile.matchAll(/data-kind="([^"]*)"/g)].map((match) => match[1]);
check('preview data-kind values come only from the known set plus unknown', safeKinds.every((value) => value === 'unknown' || kinds.includes(value as ComponentKind)));
check('renderable device count skips malformed entries for truthful labels', previewPlacedCount([null, 7, { id: 'x', kind: 'pc', x: 0, z: 0, asset_id: null }] as unknown as RoomComponent[]) === 1 && previewPlacedCount(undefined) === 0);

const building = renderBuildingThumb();
check('building thumbnail is a static original SVG with no numeric claims', building.startsWith('<svg ') && building.includes('aria-hidden="true"') && !/>\s*\d+\s*</.test(building));
check('building thumbnail contains no external reference or script', !/href=|url\(|<script/i.test(building));
check('building thumbnail is a stylized high-rise tower with dense floor bands, not a three-storey block', building.includes('class="wsh-bld-tower"') && building.includes('M133 24V8') && (building.match(/wsh-bld-line/g) ?? []).length >= 2 && (building.match(/wsh-bld-tower/g) ?? []).length === 1);
check('building thumbnail adds no labels, links or floor-plan text', !/<text\b|<a\b|<button\b|tabindex/i.test(building));

const city = renderCityThumb();
check('city thumbnail is a static original SVG with no numeric claims', city.startsWith('<svg ') && city.includes('aria-hidden="true"') && !/>\s*\d+\s*</.test(city));
check('city thumbnail contains no external reference or script', !/href=|url\(|<script/i.test(city));
check('city thumbnail shows all eight fictional campus buildings', (city.match(/class="wsh-city-bld/g) ?? []).length === 8 && ['archive', 'signal', 'relay', 'grid', 'clinic', 'transit', 'permit', 'aster'].every((id) => city.includes(`data-building="${id}"`)));
check('city thumbnail gives Aster a tall highrise silhouette and signal a dish', city.includes('wsh-city-aster') && city.includes('wsh-city-highrise') && city.includes('wsh-city-dish') && city.includes('wsh-city-link'));

// ---- scoped stylesheet contract
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const css = fs.readFileSync(`${cwd}/src/ui/workspace.css`, 'utf8');
const menu = fs.readFileSync(`${cwd}/src/ui/menu.ts`, 'utf8');

check('stylesheet is imported only by menu.ts', menu.includes("import './workspace.css';") && css.length > 0);
check('every selector is scoped under #menu or the workspace root', (() => {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]+\{/g, '');
  const selectors = [...stripped.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).filter((s) => s && !s.startsWith('@'));
  return selectors.length > 0 && selectors.every((s) => s.split(',').every((part) => /(^|\s)(#menu|\.wsh|\.pg-|\.wsh-bld)/.test(part.trim())));
})(), 'unscoped selector found');
check('does not edit shared tokens or old workspace rules', !/^:root\s*\{/m.test(css) && !/^\.wk-(side|nav-item|room|tool|notes|provenance)\s*\{/m.test(css));
check('uses no gradients, external URLs or fixed overlays', !/gradient\(|url\(|@import|position:\s*fixed/i.test(css));
check(
  'full-width workspace rows override the legacy 920px column to share the main gutters',
  /#menu \.wsh-main > \* \{[^}]*width:\s*auto;[^}]*max-width:\s*none;[^}]*margin-right:\s*0;[^}]*margin-left:\s*0;/.test(css),
);
const roomCss = css.slice(
  css.indexOf('/* ---------- axonometric room SVG ---------- */'),
  css.indexOf('/* ---------- lower band:'),
);
check(
  'room preview glyphs stay neutral and tonal, with no accent/LED status styling',
  roomCss.length > 0 &&
    !/wsh-pv-led/.test(roomCss) &&
    !/wsh-pv-led/.test(layout) &&
    !/var\(--accent/.test(roomCss) &&
    /#menu \.wsh-pv-glyph\s*\{[^}]*fill:\s*var\(--text-3\)/.test(roomCss),
);
const withoutPaletteTokens = css.replace(/--wsh-[a-z0-9-]+:\s*#[0-9a-fA-F]{6};/g, '');
check(
  'hard-coded colours live only in workspace-local palette tokens',
  !/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(withoutPaletteTokens) &&
    (css.match(/--wsh-[a-z0-9-]+:\s*#[0-9a-fA-F]{6};/g)?.length ?? 0) >= 20,
);
const paletteBlock = css.slice(css.indexOf('/* ---------- workspace dashboard palette'), css.indexOf('/* ---------- main:'));
const paletteParts = paletteBlock.split("html[data-workspace-appearance='dark'] #menu .wsh {");
const lightTokens = [...(paletteParts[0] ?? '').matchAll(/--wsh-([a-z0-9-]+):/g)].map((m) => m[1]).sort();
const darkTokens = [...(paletteParts[1] ?? '').matchAll(/--wsh-([a-z0-9-]+):/g)].map((m) => m[1]).sort();
check(
  'dark palette overrides every light dashboard token with tonal equivalents',
  lightTokens.length >= 20 && JSON.stringify(lightTokens) === JSON.stringify(darkTokens),
);
const darkBlock = (paletteParts[1] ?? '').split('}')[0];
const lightBlock = (paletteParts[0] ?? '').split('{')[1] ?? '';
const lightVals = Object.fromEntries([...lightBlock.matchAll(/--wsh-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1], m[2].toLowerCase()]));
const darkVals = Object.fromEntries([...darkBlock.matchAll(/--wsh-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)].map((m) => [m[1], m[2].toLowerCase()]));
check('light and dark dashboard palettes are intentionally distinct', Object.keys(lightVals).every((key) => darkVals[key] && darkVals[key] !== lightVals[key]));
check('uses the shared compact query', css.includes('@media (max-width: 899px), (max-height: 500px) and (max-width: 950px)'));
check(
  'desktop overview has external headings, one four-track row and no redundant Tools grid',
  menu.includes('appendOverviewHeadings(section, jobs)') &&
    menu.includes("className = 'wsh-lower'") &&
    menu.includes('lowerRow.append(roomsSection, callout)') &&
    !menu.includes('wsh-tool') &&
    menu.includes("navLink('city', false, jobs)") &&
    menu.includes("navLink('building', false, jobs)") &&
    menu.includes("navLink('logs', false, jobs)") &&
    menu.includes("navLink('ai', false, jobs)") &&
    css.includes('grid-template-columns: minmax(0, 2.5fr) repeat(3, minmax(0, 1fr));') &&
    css.includes('grid-template-rows: auto 232px;'),
);
check(
  'dashboard keeps the blue visual tile, three pastel summary tiles, room table and charcoal callout',
  menu.includes("open.className = 'wsh-blue'") &&
    menu.includes("className = 'wsh-stats'") &&
    ['wsh-stat-lav', 'wsh-stat-mint', 'wsh-stat-cream'].every((name) => menu.includes(name)) &&
    menu.includes("table.className = 'wsh-table'") &&
    menu.includes("aside.className = 'wsh-callout'") &&
    css.includes('#menu .wsh-blue {') &&
    css.includes('#menu .wsh-callout {') &&
    css.includes('background: var(--wsh-blue);') &&
    css.includes('background: var(--wsh-callout);'),
);
check(
  'room rows keep accessible open, edit and delete controls with 44px actions',
  menu.includes('roomActions(space, onEdit, onDelete, jobs)') &&
    menu.includes("t('workspace.editSpaceAria'") &&
    menu.includes("t('workspace.deleteSpaceAria'") &&
    menu.includes('open.setAttribute(\'aria-label\', roomAria(space))') &&
    css.includes('width: var(--wsh-tap);') &&
    css.includes('min-height: var(--wsh-tap);') &&
    menu.includes('window.confirm('),
);
check(
  'one truthful provenance warning stays while callout carries the single guide trigger',
  menu.includes("sub.className = 'wsh-sub wsh-prov-brief'") &&
    !menu.includes("t('provenance.syntheticTag')") &&
    (menu.match(/mountGuideTrigger\(/g) ?? []).length === 1 &&
    !menu.includes("className = 'pg-head-actions'"),
);
check('compact controls keep 44px targets', /--wsh-tap:\s*44px/.test(css) && /min-height:\s*var\(--wsh-tap\)/.test(css) && /width:\s*var\(--wsh-tap\)/.test(css));
check('respects reduced motion', css.includes('@media (prefers-reduced-motion: reduce)'));
check('defaults to the neutral cream primary action and focus token', css.includes('background: var(--action)') && css.includes('color: var(--action-ink)') && css.includes('var(--focus)'));
const hrefs = NAV_ITEMS.map((item) => item.href);
check(
  'menu keeps the route links, confirmation, guide mount and status hooks',
  ['#/city', '#/building', '#/logs', '#/ai'].every((href) => hrefs.includes(href)) &&
    [
      'NAV_ITEMS',
      'window.confirm(',
      'mountGuideTrigger(triggerHost, panelHost, onClose)',
      'startConnectionStatus(status)',
      'disposeMenuGuide()',
      "navLink('city', false, jobs)",
    ].every((needle) => menu.includes(needle)),
);

const mobileCss = fs.readFileSync(`${cwd}/src/styles/mobile.css`, 'utf8');
check(
  'compact workspace nav fits short labels without hidden horizontal scroll and keeps 44px targets',
  css.includes('overflow: visible;') &&
    !css.includes('scrollbar-width: none;') &&
    css.includes('.wsh-nav-label-short') &&
    css.includes('justify-content: space-between;') &&
    css.includes('flex: 0 1 auto;') &&
    css.includes('min-width: var(--wsh-tap);') &&
    css.includes('white-space: nowrap;') &&
    css.includes('overflow-wrap: normal;') &&
    !css.includes('overflow-wrap: anywhere;'),
);
check(
  'narrow phones keep workspace nav icons visible',
  !/\.wk-nav-item\s+\.icon\s*\{[^}]*display:\s*none;/.test(mobileCss),
);
check('workspace still uses the actual room preview for room cards', menu.includes('localizedRoomPreview(space.components)'));
check(
  'kind breakdown renders after the room table with compact localized rows',
  menu.includes('workspaceKindBreakdown') &&
    menu.includes('buildKindBreakdown') &&
    menu.includes('const kindBreakdown = buildKindBreakdown(spaces, jobs)') &&
    menu.includes('if (kindBreakdown) roomsSection.append(kindBreakdown);') &&
    menu.includes("workspaceT('kindBreakdownCaption')") &&
    menu.includes('workspaceKindLabel(item.kind)'),
);
check(
  'kind breakdown uses quiet divider, 32px rows, two columns and tabular counts',
  /#menu \.wsh-kind-breakdown\s*\{[^}]*border-top:\s*1px solid var\(--border\);/.test(css) &&
    /#menu \.wsh-kind-list\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);/.test(css) &&
    /#menu \.wsh-kind-row\s*\{[^}]*min-height:\s*32px;/.test(css) &&
    /#menu \.wsh-kind-count\s*\{[^}]*font-variant-numeric:\s*tabular-nums;/.test(css),
);
check(
  'provenance follows lower band without bottom-pinning margin',
  !/#menu \.wsh-prov\s*\{[^}]*margin-top:\s*auto;/.test(css) &&
    css.includes('#menu .wsh-prov {'),
);
check(
  'nav and settings keep aria-labels but no redundant native title tooltip',
  !menu.includes("link.title = fullLabel()") &&
    !menu.includes("settingsButton.title = t('nav.settings')") &&
    !menu.includes("trackLocale(jobs, link, 'title', fullLabel)") &&
    !menu.includes("trackLocale(jobs, settingsButton, 'title'") &&
    menu.includes("link.setAttribute('aria-label', fullLabel())") &&
    menu.includes("settingsButton.setAttribute('aria-label', t('nav.settings'))"),
);

if (failures > 0) throw new Error(`${failures} workspace preview check(s) failed`);
console.log('workspacePreview: ok');
