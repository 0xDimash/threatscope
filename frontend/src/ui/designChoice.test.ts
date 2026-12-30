/**
 * Guards the shared layout-variant state, first-session chooser contract and integration:
 * strict four-variant enum, guarded persistence, data-design init before routing, no route rebuild
 * on switch, real preview paths, EN/RU/KK copy and flat accessible CSS.
 * Run from `frontend/`: npm test -- designChoice
 */
import {
  DEFAULT_DESIGN,
  DESIGN_NAMES,
  DESIGN_PREVIEW_BASE,
  DESIGN_SESSION_KEY,
  DESIGN_STORAGE_KEY,
  DESIGN_VARIANTS,
  designChoiceCopy,
  designPreviewSrc,
  getDesignVariant,
  initDesign,
  isDesignVariant,
  markDesignChoicePrompted,
  normalizeDesignVariant,
  readDesignPrompted,
  readDesignVariant,
  setDesignVariant,
  shouldOfferDesignChoice,
  writeDesignPrompted,
  writeDesignVariant,
  type DesignVariant,
  type StorageLike,
} from './designChoice';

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

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  };
}

const brokenStorage: StorageLike = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

// ---- strict four-enum, default and guarded persistence ----
eq(DESIGN_VARIANTS.join(','), 'atlas,plain,field,desk', 'exactly four stable variant options');
eq(DEFAULT_DESIGN, 'atlas', 'atlas is the canonical default');
eq(normalizeDesignVariant(null), 'atlas', 'missing value falls back to atlas');
eq(normalizeDesignVariant('dark'), 'atlas', 'colour theme is not a valid design variant');
eq(normalizeDesignVariant('plain'), 'plain', 'valid variant passes through');
check('isDesignVariant rejects unknown values', !isDesignVariant('sepia') && isDesignVariant('desk'));
eq(DESIGN_NAMES.atlas, 'Atlas', 'Atlas name is stable');
eq(DESIGN_NAMES.desk, 'Desk', 'Desk name is stable');

const store = memoryStorage({ 'ts.other': 'keep' });
eq(readDesignVariant(store), 'atlas', 'fresh storage reads atlas');
store.data.set(DESIGN_STORAGE_KEY, 'corrupt');
eq(readDesignVariant(store), 'atlas', 'corrupt stored value falls back to atlas');
writeDesignVariant('field', store);
eq(store.data.get(DESIGN_STORAGE_KEY), 'field', 'choice persists locally');
eq(store.data.get('ts.other'), 'keep', 'unrelated preferences stay untouched');
eq(readDesignVariant(brokenStorage), 'atlas', 'disabled storage reads atlas');
check('disabled storage write never throws', (() => {
  try {
    writeDesignVariant('desk', brokenStorage);
    return true;
  } catch {
    return false;
  }
})());

// ---- first-session prompt guard: sessionStorage + in-memory fallback ----
eq(readDesignPrompted(brokenStorage), false, 'disabled session storage reads as not prompted');
check('disabled session storage write never throws', (() => {
  try {
    writeDesignPrompted(brokenStorage);
    return true;
  } catch {
    return false;
  }
})());

function harness(storage: StorageLike | null, session: StorageLike | null) {
  const dataset: Record<string, string> = { workspaceAppearance: 'light' };
  const document = { documentElement: { dataset } };
  return { dataset, document, init: () => initDesign({ storage, sessionStorage: session, document }) };
}

{
  const h = harness(store, memoryStorage());
  const result = h.init();
  eq(result.design, 'field', 'stored layout restores on init');
  eq(result.shouldOffer, true, 'first session in a new tab offers the chooser with stored choice preselected');
  eq(h.dataset.design, 'field', 'html[data-design] is painted before route render');
  eq(h.dataset.workspaceAppearance, 'light', 'workspace appearance attribute stays separate');
  eq(getDesignVariant(), 'field', 'active design is readable');
  eq(setDesignVariant('desk'), 'desk', 'settings switch applies immediately');
  eq(h.dataset.design, 'desk', 'switch updates html[data-design] in place');
  eq(store.data.get(DESIGN_STORAGE_KEY), 'desk', 'switch persists locally');
  eq(setDesignVariant('unknown' as DesignVariant), 'atlas', 'invalid switch normalizes to atlas');
}
{
  const h = harness(memoryStorage(), memoryStorage({ [DESIGN_SESSION_KEY]: '1' }));
  eq(h.init().shouldOffer, false, 'dismissed browser session does not re-prompt');
  eq(h.dataset.design, 'atlas', 'default atlas painted when nothing stored');
}
{
  // sessionStorage disabled: in-memory flag is the fallback.
  const h = harness(memoryStorage(), null);
  eq(h.init().shouldOffer, true, 'disabled sessionStorage still offers once');
  markDesignChoicePrompted();
  eq(shouldOfferDesignChoice(), false, 'in-memory flag prevents repeated prompt');
  eq(h.init().shouldOffer, false, 'in-memory flag survives re-init without sessionStorage');
}

// ---- real preview paths and localized copy ----
for (const variant of DESIGN_VARIANTS) {
  eq(designPreviewSrc(variant), `${DESIGN_PREVIEW_BASE}/${variant}.png`, `real preview path for ${variant}`);
}
for (const locale of ['en', 'ru', 'kk'] as const) {
  const copy = designChoiceCopy(locale);
  check(`${locale} copy is complete`, Boolean(copy.title && copy.intro && copy.later && copy.continue && copy.settingsTitle && copy.settingsDesc));
  check(`${locale} has four non-empty one-line meanings`, DESIGN_VARIANTS.every((v) => copy.descriptions[v].length > 0));
}
check(
  'meanings are localized across EN/RU/KK while names stay stable',
  DESIGN_VARIANTS.every(
    (v) =>
      designChoiceCopy('en').descriptions[v] !== designChoiceCopy('ru').descriptions[v] &&
      designChoiceCopy('ru').descriptions[v] !== designChoiceCopy('kk').descriptions[v],
  ) && DESIGN_NAMES.atlas === 'Atlas' && DESIGN_NAMES.plain === 'Plain' && DESIGN_NAMES.field === 'Field' && DESIGN_NAMES.desk === 'Desk',
);

// ---- source contracts ----
type Fs = { readFileSync(path: string, encoding: string): string; statSync(path: string): { size: number }; existsSync(path: string): boolean };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');
for (const variant of DESIGN_VARIANTS) {
  const preview = `${cwd}/public${designPreviewSrc(variant)}`;
  check(`actual preview asset is included: ${variant}`, fs.existsSync(preview) && fs.statSync(preview).size > 1000);
}
const mainTs = read('src/main.ts');
const settingsTs = read('src/ui/settings.ts');
const choiceTs = read('src/ui/designChoice.ts');
const choiceCss = read('src/styles/designChoice.css');

check(
  'main initializes design before route render and offers chooser after initial route',
  /initI18n\(\);\s*initWorkspaceAppearance\(\);\s*initDesign\(\);/.test(mainTs) &&
    mainTs.indexOf('initDesign();') < mainTs.indexOf('scheduleRoute();') &&
    mainTs.indexOf('scheduleRoute();') < mainTs.indexOf('openDesignChoice(modalRoot);'),
);
check(
  'main imports designChoice CSS and the three variant stylesheets after mobile.css',
  mainTs.indexOf("import './styles/mobile.css';") < mainTs.indexOf("import './styles/designChoice.css';") &&
    ["import './styles/design-plain.css';", "import './styles/design-field.css';", "import './styles/design-desk.css';"].every(
      (imp) => mainTs.indexOf(imp) > mainTs.indexOf("import './styles/mobile.css';"),
    ),
);
check(
  'Settings switches layout natively without rebuilding the scene or losing appearance/language controls',
  settingsTs.includes('getDesignVariant()') &&
    settingsTs.includes('setDesignVariant(variant)') &&
    settingsTs.includes("designOptions.setAttribute('role', 'radiogroup')") &&
    settingsTs.includes('setWorkspaceAppearance(option.value)') &&
    settingsTs.includes('mountLanguageSwitcher(languageHost, { hideLabel: true })') &&
    (settingsTs.match(/callbacks\.onChange\(\)/g) ?? []).length === 1,
);
check(
  'chooser uses native dialog, radio semantics, real previews and decorative alt',
  choiceTs.includes("openDialog(root, 'modal design-choice'") &&
    choiceTs.includes("input.type = 'radio'") &&
    choiceTs.includes('designPreviewSrc(variant)') &&
    choiceTs.includes("preview.alt = ''") &&
    !/placeholder|fake|dummy|data:image|url\(/i.test(choiceTs),
);
check(
  'chooser CSS is flat with 44px targets, reduced motion and small/landscape scrolling',
  !/gradient|glow/i.test(choiceCss) && !/box-shadow:\s*(?!none)/i.test(choiceCss) &&
    /min-height:\s*44px/.test(choiceCss) &&
    choiceCss.includes('@media (prefers-reduced-motion: reduce)') &&
    choiceCss.includes('@media (max-width: 760px)') &&
    choiceCss.includes('@media (max-height: 500px) and (min-width: 600px) and (max-width: 950px)') &&
    choiceCss.includes('overflow-y: auto'),
);

if (failures > 0) throw new Error(`${failures} designChoice check(s) failed`);
console.log('designChoice: ok');
