/**
 * Contract checks for the workspace-home SVG previews and the scoped workspace stylesheet.
 * Plain script, same style as the other source/CSS guards. Run from frontend/: `npm test -- workspacePreview`
 */
import type { ComponentKind, RoomComponent } from '../scene/componentKinds';
import { previewDeviceCount, renderBuildingThumb, renderCityThumb, renderRoomPreview, workspaceSummary } from './workspacePreview';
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

const building = renderBuildingThumb();
check('building thumbnail is a static original SVG with no numeric claims', building.startsWith('<svg ') && building.includes('aria-hidden="true"') && !/>\s*\d+\s*</.test(building));
check('building thumbnail contains no external reference or script', !/href=|url\(|<script/i.test(building));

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
check('contains no hard-coded colours', !/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(css));
check('uses the shared compact query', css.includes('@media (max-width: 899px), (max-height: 500px) and (max-width: 950px)'));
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
      'mountGuideTrigger(triggerHost, panelHost)',
      'startConnectionStatus(status)',
      'disposeMenuGuide()',
      'renderCityThumb()',
    ].every((needle) => menu.includes(needle)),
);

check('compact workspace nav gives five equal-width items and narrow phone labels room', css.includes('flex: 1 1 0;') && css.includes('@media (max-width: 399px)') && css.includes('#menu .wsh-nav .wk-nav-item'));
check('workspace still uses the actual room preview for room cards', menu.includes('localizedRoomPreview(space.components)'));

if (failures > 0) throw new Error(`${failures} workspace preview check(s) failed`);
console.log('workspacePreview: ok');
