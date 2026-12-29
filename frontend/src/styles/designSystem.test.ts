/**
 * Guards the 2026-12-29 art-direction contract in the shell stylesheets: warm neutral tokens,
 * separated colour roles and measured contrast, flat workspace rows, neutral primary actions,
 * retained provenance/figure-mode/reduced-motion rules. Run from `frontend/`: npm test
 */
export {};

type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

const menu = read('src/styles/menu.css');
const shell = read('src/styles/shell.css');
const mobile = read('src/styles/mobile.css');
const owned = { 'menu.css': menu, 'shell.css': shell, 'mobile.css': mobile };

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
}

// ----- token extraction + WCAG contrast math -----
const tokens: Record<string, string> = {};
for (const match of menu.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) tokens[match[1]] = match[2].toLowerCase();

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
}
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const need = (name: string, a: string, b: string, min: number): void => {
  const ca = tokens[a];
  const cb = tokens[b];
  if (!ca || !cb) {
    check(`${name}: tokens ${a}/${b} exist`, false);
    return;
  }
  const r = ratio(ca, cb);
  check(`${name}: ${a} ${ca} on ${b} ${cb} = ${r.toFixed(2)}:1 (>= ${min})`, r >= min);
};

// ----- tokens exist and roles are separate -----
for (const key of [
  'bg', 'bg-deep', 'surface-1', 'surface-2', 'surface-3', 'border', 'border-strong',
  'text', 'text-2', 'text-3', 'action', 'action-hover', 'action-ink', 'focus',
  'accent', 'accent-strong', 'accent-ink', 'danger', 'synthetic',
  'sev-critical', 'sev-high', 'sev-medium', 'sev-low', 'sev-info',
]) {
  check(`token --${key} is a hex colour`, typeof tokens[key] === 'string' && /^#[0-9a-f]{6}$/.test(tokens[key]));
}
const roleTokens = ['action', 'action-ink', 'focus', 'accent', 'accent-ink', 'danger', 'synthetic', 'sev-critical', 'sev-high', 'sev-medium', 'sev-low'];
check('action, focus, accent, danger, synthetic and severity tokens are distinct', new Set(roleTokens.map((k) => tokens[k])).size === roleTokens.length);
check('accent is no longer the pale-blue default', tokens.accent !== '#8cc2ff' && tokens.accent !== '#b5d7ff' && tokens.accent === '#7cd9bd');

// warm neutral ground: r >= g >= b and low saturation rather than blue-black
const [br, bgc, bb] = rgb(tokens.bg);
check('ground is a warm neutral charcoal (red >= green >= blue)', br >= bgc && bgc >= bb && br - bb <= 0.04, tokens.bg);

// ----- measured contrast -----
for (const surface of ['bg', 'bg-deep', 'surface-1', 'surface-2', 'surface-3']) {
  need('body text', 'text', surface, 7);
  need('secondary text', 'text-2', surface, 4.5);
  need('muted text', 'text-3', surface, 4.5);
}
need('primary action label', 'action-ink', 'action', 7);
need('accent ink', 'accent-ink', 'accent', 4.5);
need('focus ring on page', 'focus', 'bg', 3);
need('focus ring on surface', 'focus', 'surface-1', 3);
need('focus ring on deep chrome', 'focus', 'bg-deep', 3);
need('danger text', 'danger', 'surface-1', 4.5);
need('synthetic provenance text', 'synthetic', 'surface-1', 4.5);
need('synthetic provenance text on page', 'synthetic', 'bg', 4.5);
for (const sev of ['sev-critical', 'sev-high', 'sev-medium', 'sev-low', 'sev-info']) {
  need('severity marker non-text contrast', sev, 'surface-1', 3);
}
need('control border non-text contrast', 'border-strong', 'surface-1', 3);
need('control border on page', 'border-strong', 'bg', 3);
need('accent selection indicator', 'accent', 'bg', 3);
need('accent selection indicator on surface', 'accent', 'surface-1', 3);

// ----- workspace rules -----
const activeNav = /\.wk-nav-item\.is-active\s*\{[^}]*\}/.exec(menu)?.[0] ?? '';
check('active nav item is not a filled tile', activeNav.length > 0 && !/background:\s*var\(--(accent|surface)/.test(activeNav));
check('active nav item draws a jade bar', /\.wk-nav-item\.is-active::before\s*\{[^}]*background:\s*var\(--accent\)/.test(menu));
const newBtn = /\.wk-new\s*\{[^}]*\}/.exec(menu)?.[0] ?? '';
check('New space uses the neutral primary action, not the accent', /background:\s*var\(--action\)/.test(newBtn) && /color:\s*var\(--action-ink\)/.test(newBtn) && !/var\(--accent\)/.test(newBtn));
check('primary solid button uses the neutral primary action', /\.btn-solid\s*\{[^}]*background:\s*var\(--action\)/.test(menu) && /\.btn-solid\s*\{[^}]*color:\s*var\(--action-ink\)/.test(menu));
const roomRow = /\.wk-room \.menu-row\s*\{[^}]*\}/.exec(menu)?.[0] ?? '';
check('space rows are flat list rows (no card border/background)', roomRow.length > 0 && /border:\s*0/.test(roomRow) && /background:\s*transparent/.test(roomRow) && /border-radius:\s*var\(--radius-sm\)/.test(roomRow));
const tool = /\.wk-tool\s*\{[^}]*\}/.exec(menu)?.[0] ?? '';
check('tool links are flat (no card border/background)', /border:\s*0/.test(tool) && /background:\s*transparent/.test(tool));
const notesLi = /\.wk-notes li\s*\{[^}]*\}/.exec(menu)?.[0] ?? '';
check('provenance notes are borderless columns, not cards', /border:\s*0/.test(notesLi) && /background:\s*transparent/.test(notesLi));
check('workspace icon boxes removed (room icon hidden, logo unboxed)', /\.wk-room-icon\s*\{[^}]*display:\s*none/.test(menu) && /\.wk-logo\s*\{[^}]*border:\s*0|\.wk-logo\s*\{[^}]*width:\s*28px/.test(menu) && !/\.wk-logo\s*\{[^}]*border:\s*1px/.test(menu));

// ----- shell / HUD / provenance rules -----
check('synthetic provenance uses dashed amber, not blue', /\.ws-prov\s*\{[^}]*border:\s*1px dashed/.test(menu) && /\.ws-prov\s*\{[^}]*color:\s*#f0c97e/.test(menu) && !/#35506f|#0f1a28|#cfe3ff/.test(menu + shell));
check('local provenance chip is neutral hairline', /\.ws-prov\.is-local\s*\{[^}]*border:\s*1px solid var\(--border\)/.test(menu) && /\.ws-prov\.is-local\s*\{[^}]*background:\s*transparent/.test(menu));
check('event rows use severity colour + shape + text label tokens', /\.hud-event\.hud-sev-critical \.hud-event-dot\s*\{[^}]*background:\s*var\(--sev-critical\)/.test(shell) && /\.hud-event\.hud-sev-medium \.hud-event-dot\s*\{[^}]*border-radius:\s*50%/.test(shell) && /\.hud-event-sev\s*\{[^}]*text-transform:\s*capitalize/.test(shell));
check('event selection is neutral tint + jade bar', /\.hud-event\.is-selected\s*\{[^}]*box-shadow:\s*inset 2px 0 0 var\(--accent\)/.test(shell));
check('replay active mode is neutral fill + jade underline', /\.replay button\.active\s*\{[^}]*background:\s*var\(--surface-3\)/.test(shell) && /\.replay button\.active\s*\{[^}]*box-shadow:\s*inset 0 -2px 0 var\(--accent\)/.test(shell));
check('simulated replay badge stays an inverted cream state marker', /\.replay\.is-replay \.replay-badge\s*\{[^}]*background:\s*var\(--action\)/.test(shell) && /\.replay\.is-replay \.replay-badge\s*\{[^}]*color:\s*var\(--action-ink\)/.test(shell));
check('AI selected tab is a flat underline, not a filled block', /body \.ai-ws \.ai-ws-tab\[aria-selected='true'\]\s*\{[^}]*background:\s*transparent/.test(shell) && /body \.ai-ws \.ai-ws-tab\[aria-selected='true'\]\s*\{[^}]*box-shadow:\s*inset 0 -2px 0 var\(--accent\)/.test(shell));
check('logs card gradient is overridden with the flat shell surface', /body \.ts-import \.ts-import-card\s*\{[^}]*background:\s*var\(--surface-1\)/.test(shell));
check(
  'print/figure mode keeps monochrome HUD + timeline overrides',
  /body\.figure-mode \.hud-event\.hud-sev-critical \.hud-event-dot[^{]*\{[^}]*background:\s*#000000/.test(shell) &&
    /body\.figure-mode \.hud-event\.hud-sev-low \.hud-event-dot\s*\{[^}]*border:\s*1\.5px solid #8a8d93/.test(shell) &&
    /body\.figure-mode \.tl-sev-critical \.tl-glyph/.test(shell) &&
    /body\.figure-mode \.hud-filter\[data-sev='medium'\]::before/.test(shell),
);
check('focus ring uses the focus token, not the accent', /\[tabindex\]:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--focus\)/.test(menu) && !/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/.test(menu));
check('reduced-motion block covers menu, dialogs, header, timeline, replay, HUD', /@media \(prefers-reduced-motion: reduce\)/.test(menu) && /\.modal-backdrop \*/.test(menu) && /\.hud-event,/.test(menu) && /\.replay,/.test(menu));

// ----- compact workspace/tab rules -----
check('compact workspace uses flat tabs with an underline bar', /\.wk-nav-item::before\s*\{[^}]*left:\s*8px/.test(mobile) && /\.wk-nav-item::before\s*\{[^}]*height:\s*2px/.test(mobile) && /\.wk-nav-item\.is-active\s*\{[^}]*background:\s*transparent/.test(mobile));
check('compact New space sits beside the title, 44px tall', /\.wk-head-text\s*\{[^}]*display:\s*contents/.test(mobile) && /\.wk-new\s*\{[^}]*grid-area:\s*action/.test(mobile) && /\.wk-new\s*\{[^}]*min-height:\s*var\(--tap\)/.test(mobile));
check('compact dock is flat tabs with jade indicator', /\.dock-bar > button\.open\s*\{[^}]*box-shadow:\s*inset 0 -2px 0 var\(--accent\)/.test(mobile) && /\.dock-bar > button\.open\s*\{[^}]*background:\s*rgba\(243, 241, 233, 0\.06\)/.test(mobile));
check('compact severity filters keep the 44px target and jade-free state', /\.hud-filter\s*\{[^}]*min-height:\s*var\(--tap\)/.test(mobile) && !/\.hud-filter\.active\s*\{[^}]*background:\s*var\(--accent\)/.test(mobile));
check('compact release summaries and AI code blocks keep 44px targets', /\.whats-new-release > summary\s*\{[^}]*min-height:\s*var\(--tap\)/.test(mobile) && /body \.ai-ws \.ai-ws-code\s*\{[^}]*min-height:\s*44px/.test(shell));

// ----- no leftover old blue palette in owned files -----
for (const [name, css] of Object.entries(owned)) {
  const old = css.match(/#8cc2ff|#b5d7ff|#08131f|#35506f|#0f1a28|#cfe3ff|rgba\(140,\s*194,\s*255|rgba\(15,\s*26,\s*40/g);
  check(`${name}: no leftover pale-blue palette values`, old === null, old ? old.slice(0, 5).join(', ') : '');
}

// ----- layout semantics preserved -----
const panels = read('src/ui/panels.css');
check('--events-inset is owned by panels.css and never redefined by this wave', panels.includes('--events-inset: 350px') && panels.includes('var(--events-inset)') && !/--events-inset:/.test(menu + shell + mobile));
check('owned stylesheets do not override the desktop #scene width', !/(^|\n)#scene\s*\{[^}]*width:/.test(menu + shell + mobile) && !/var\(--events-inset/.test(menu + shell + mobile));
check('compact query still matches ui/compact.ts', mobile.includes('@media (max-width: 899px), (max-height: 500px) and (max-width: 950px)') && read('src/ui/compact.ts').includes("'(max-width: 899px), (max-height: 500px) and (max-width: 950px)'"));
check('compact layout keeps at least 44px tap tokens', /--tap:\s*44px/.test(mobile));

if (failures > 0) throw new Error(`${failures} design-system check(s) failed`);
console.log('designSystem: ok');
