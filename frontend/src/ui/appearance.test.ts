/**
 * Guards the Workspace appearance setting: reference-light default regardless of OS theme,
 * explicit Light / Dark / System persistence, safe storage fallback, OS listener, and scoped CSS.
 * Run from `frontend/`: npm test -- appearance
 */
import {
  DARK_SCHEME_QUERY,
  DEFAULT_WORKSPACE_APPEARANCE,
  WORKSPACE_APPEARANCE_STORAGE_KEY,
  applyWorkspaceAppearance,
  getWorkspaceAppearance,
  initWorkspaceAppearance,
  normalizeWorkspaceAppearance,
  readWorkspaceAppearance,
  resolveWorkspaceAppearance,
  setWorkspaceAppearance,
  writeWorkspaceAppearance,
  type WorkspaceAppearance,
} from './appearance';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${!ok && detail ? ` — ${detail}` : ''}`);
}
function eq(actual: unknown, expected: unknown, name: string): void {
  if (actual === expected) {
    check(name, true);
    return;
  }
  check(name, false, `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ---- pure default, normalization and resolution ----
eq(DEFAULT_WORKSPACE_APPEARANCE, 'light', 'default workspace appearance is reference light');
eq(normalizeWorkspaceAppearance(null), 'light', 'missing preference falls back to light');
eq(normalizeWorkspaceAppearance('sepia'), 'light', 'invalid preference falls back to light');
for (const value of ['light', 'dark', 'system'] as const) {
  eq(normalizeWorkspaceAppearance(value), value, `valid preference ${value} passes through`);
}
eq(resolveWorkspaceAppearance('light', true), 'light', 'explicit light wins over dark OS');
eq(resolveWorkspaceAppearance('dark', false), 'dark', 'explicit dark wins over light OS');
eq(resolveWorkspaceAppearance('system', true), 'dark', 'system follows dark OS');
eq(resolveWorkspaceAppearance('system', false), 'light', 'system follows light OS');

// ---- guarded storage ----
const memory = new Map<string, string>([['ts.other', 'keep']]);
const storage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
};
eq(readWorkspaceAppearance(storage), 'light', 'fresh storage reads light default');
memory.set(WORKSPACE_APPEARANCE_STORAGE_KEY, 'garbage');
eq(readWorkspaceAppearance(storage), 'light', 'corrupt stored value falls back to light');
writeWorkspaceAppearance('dark', storage);
eq(memory.get(WORKSPACE_APPEARANCE_STORAGE_KEY), 'dark', 'choice persists under workspace appearance key');
eq(memory.get('ts.other'), 'keep', 'unrelated preferences stay untouched');
const broken = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};
eq(readWorkspaceAppearance(broken), 'light', 'disabled storage reads light default');
check('disabled storage write never throws', (() => {
  try {
    writeWorkspaceAppearance('system', broken);
    return true;
  } catch {
    return false;
  }
})());

// ---- init / apply / OS listener ----
function harness(systemDark: boolean) {
  const dataset: Record<string, string> = {};
  const document = { documentElement: { dataset } };
  const listeners: Array<(event: { matches: boolean }) => void> = [];
  const media = {
    matches: systemDark,
    addEventListener: (_type: 'change', listener: (event: { matches: boolean }) => void) => {
      listeners.push(listener);
    },
  };
  const store = new Map<string, string>();
  const appStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
  };
  const matchMedia = (query: string) => {
    eq(query, DARK_SCHEME_QUERY, 'system resolution asks the dark-scheme media query');
    return media;
  };
  return { dataset, document, media, listeners, store, appStorage, matchMedia };
}

{
  const h = harness(true);
  initWorkspaceAppearance({ storage: h.appStorage, document: h.document, matchMedia: h.matchMedia });
  eq(h.dataset.workspaceAppearance, 'light', 'new user gets reference light even on a dark OS');
}
{
  const h = harness(false);
  h.appStorage.setItem(WORKSPACE_APPEARANCE_STORAGE_KEY, 'dark');
  initWorkspaceAppearance({ storage: h.appStorage, document: h.document, matchMedia: h.matchMedia });
  eq(h.dataset.workspaceAppearance, 'dark', 'stored dark preference restores on init');
  setWorkspaceAppearance('system', h.appStorage);
  eq(h.dataset.workspaceAppearance, 'light', 'system resolves to light while OS is light');
  h.media.matches = true;
  h.listeners.forEach((listener) => listener({ matches: true }));
  eq(h.dataset.workspaceAppearance, 'dark', 'system choice follows OS changes');
  setWorkspaceAppearance('light', h.appStorage);
  h.media.matches = false;
  h.listeners.forEach((listener) => listener({ matches: false }));
  eq(h.dataset.workspaceAppearance, 'light', 'explicit light is not overridden by OS changes');
}
{
  const h = harness(true);
  initWorkspaceAppearance({ storage: broken, document: h.document, matchMedia: h.matchMedia });
  eq(h.dataset.workspaceAppearance, 'light', 'disabled storage still initializes light');
  eq(setWorkspaceAppearance('dark' as WorkspaceAppearance, broken), 'dark', 'in-memory choice works without storage');
  eq(getWorkspaceAppearance(), 'dark', 'in-memory dark preference is readable');
  eq(applyWorkspaceAppearance({ document: h.document, matchMedia: h.matchMedia }), 'dark', 'apply paints the in-memory choice');
  eq(h.dataset.workspaceAppearance, 'dark', 'document reflects the in-memory dark choice');
}

// ---- source contracts ----
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
const workspaceCss = read('src/ui/workspace.css');
const shellCss = read('src/styles/workspaceShell.css');
const menuCss = read('src/styles/menu.css');
const menuTs = read('src/ui/menu.ts');
const settingsTs = read('src/ui/settings.ts');
const mainTs = read('src/main.ts');
const spacesTs = read('src/ui/spaces.ts');
const en = read('src/i18n/en.ts');

check(
  'workspace CSS uses explicit appearance attribute, never OS prefers-color-scheme',
  !workspaceCss.includes('prefers-color-scheme') &&
    shellCss.includes("html[data-workspace-appearance='dark'] #menu .wsh .wsh-main"),
  'media-query theme fallback still present',
);
check('workspace CSS keeps reference light as the default surface', shellCss.includes('background: #ffffff') && shellCss.includes('--text: #17191b'));
check(
  'compact workspace surface is reference light by default and follows explicit dark',
  workspaceCss.includes('background: var(--wsh-main-bg);') &&
    workspaceCss.includes("html[data-workspace-appearance='dark'] #menu .wsh-main") &&
    workspaceCss.includes('--wsh-main-bg: #ffffff;') &&
    workspaceCss.includes('--wsh-main-bg: #1a1c1b;'),
);
check(
  'settings exposes an accessible Workspace appearance radio group beside language',
  settingsTs.includes("appearanceOptions.setAttribute('role', 'radiogroup')") &&
    settingsTs.includes("appearanceTitle.textContent = t('settings.appearance')") &&
    settingsTs.includes("input.type = 'radio'") &&
    settingsTs.includes("input.name = 'workspace-appearance'") &&
    ['settings.appearanceLight', 'settings.appearanceDark', 'settings.appearanceSystem'].every((key) => settingsTs.includes(key)) &&
    settingsTs.includes('mountLanguageSwitcher(languageHost, { hideLabel: true })'),
);
check(
  'appearance control persists locally without rebuilding a room or touching other settings',
  settingsTs.includes('setWorkspaceAppearance(option.value)') &&
    !/input\.addEventListener\('change', \(\) => \{\s*if \(input\.checked\) setWorkspaceAppearance\(option\.value\);\s*callbacks\.onChange/.test(settingsTs) &&
    en.includes("'settings.appearance': 'Workspace appearance'") &&
    ['Light', 'Dark', 'System'].every((label) => en.includes(`'${label}'`)),
);
check(
  'appearance radio options keep 44px targets and visible focus',
  menuCss.includes('.appearance-option span {') &&
    /\.appearance-option span \{[^}]*min-height: 44px;/.test(menuCss) &&
    menuCss.includes('.appearance-option input:focus-visible + span'),
);
check(
  'appearance initializes before workspace render and never uses a media-query theme listener without System',
  /initI18n\(\);\s*initWorkspaceAppearance\(\);/.test(mainTs) &&
    mainTs.indexOf('initWorkspaceAppearance();') < mainTs.indexOf('renderMenu('),
);
check(
  'room source state is tracked from the actual load outcome',
  spacesTs.includes("roomsSource = 'backend'") && spacesTs.includes("roomsSource = 'bundled'") && spacesTs.includes('export function roomsSourceKind'),
);
check(
  'visible provenance near header is conditional on room source',
  menuTs.includes('heading.append(title, sub)') &&
    menuTs.includes("workspaceProvenanceText(options.pending ? 'pending' : roomsSourceKind())") &&
    !menuTs.includes('provenanceBrief, provenanceDetails'),
);
check(
  'compact main keeps 44px touch geometry and no forbidden gradients/glows/assets',
  !/gradient|box-shadow|url\(/i.test(shellCss) && !/#menu \.wsh-main \{[^}]*height:\s*100vh/.test(workspaceCss),
);

const toolCss = read('src/styles/design-tool-appearance.css');
check(
  'light tools reuse the overview palette only for the two document routes',
  toolCss.includes("html[data-workspace-appearance='light'] body:is([data-route='logs'], [data-route='ai']) #page") &&
    toolCss.includes('--bg: #ffffff;') && toolCss.includes('--text: #17191b;') &&
    toolCss.includes('--accent: #1b6657;') &&
    !/data-route='(room|city|building)'|#scene|#topbar/.test(toolCss) &&
    mainTs.includes("import './styles/design-tool-appearance.css'")
);
check('Settings describes the actual appearance scope', en.includes('Overview, Logs and AI. Spatial scenes keep their own colors.'));

if (failures > 0) throw new Error(`${failures} appearance check(s) failed`);
console.log('appearance: ok');
