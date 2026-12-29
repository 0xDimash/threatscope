/**
 * Guards the standalone language switcher: native select (keyboard for free), localized label
 * and aria-label, locale autonyms, option lang attributes, persistence, subscription and cleanup.
 * Uses a tiny fake DOM because the test runner has no jsdom dependency.
 * Run from `frontend/`: npm test -- languageSwitcher
 */
import {
  LOCALE_STORAGE_KEY,
  formatNumber,
  initI18n,
  setLocale,
  type StorageLike,
} from '../i18n';
import { mountLanguageSwitcher } from './languageSwitcher';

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

type Listener = (event: unknown) => void;

class FakeElement {
  tagName: string;
  className = '';
  id = '';
  htmlFor = '';
  lang = '';
  value = '';
  title = '';
  name = '';
  textContent = '';
  dataset: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: FakeElement[] = [];
  parent: FakeElement | null = null;
  listeners = new Map<string, Set<Listener>>();

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
    if (name === 'id') this.id = String(value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      node.parent = this;
      this.children.push(node);
    }
  }
  remove(): void {
    if (!this.parent) return;
    const index = this.parent.children.indexOf(this);
    if (index >= 0) this.parent.children.splice(index, 1);
    this.parent = null;
  }
  addEventListener(type: string, listener: Listener): void {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(listener);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }
  emit(type: string): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener({ type, target: this });
  }
  listenerCount(type: string): number {
    return this.listeners.get(type)?.size ?? 0;
  }
}

const docElement = { lang: 'fr' };
const fakeDocument = {
  documentElement: docElement,
  createElement(tag: string): FakeElement {
    return new FakeElement(tag);
  },
};
(globalThis as unknown as { document: unknown }).document = fakeDocument;

const memory: Record<string, string> = {};
const storage: StorageLike = {
  getItem: (key) => (Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null),
  setItem: (key, value) => {
    memory[key] = value;
  },
};
initI18n({ document: { documentElement: docElement }, storage });

const host = new FakeElement('div');
const handle = mountLanguageSwitcher(host as unknown as HTMLElement, { id: 'lang-test' });
const root = handle.element as unknown as FakeElement;
const select = handle.select as unknown as FakeElement;

// Structure and accessible naming
eq(host.children.length, 1, 'switcher mounts one root into the host');
eq(root.className, 'ts-lang', 'root carries the standalone class');
const [label, selectChild] = root.children;
check('root contains a label and a select', label?.tagName === 'LABEL' && selectChild === select);
eq(select.tagName, 'SELECT', 'uses a native select element (keyboard, Home/End, typeahead)');
eq(select.id, 'lang-test', 'custom id is applied');
eq(label.htmlFor, select.id, 'visible label is programmatically tied to the select');
eq(label.textContent, 'Language', 'label is localized in English');
eq(select.getAttribute('aria-label'), 'Interface language', 'select has a localized accessible name');
eq(select.getAttribute('role'), null, 'native select keeps its implicit combobox role');
eq(select.getAttribute('tabindex'), null, 'no custom tabindex needed for keyboard access');
eq(select.value, 'en', 'default English is selected');
eq(root.dataset.locale, 'en', 'root exposes the active locale for hosts/QA');

// Autonyms and lang attributes
eq(select.children.length, 3, 'offers exactly EN/RU/KK');
eq(
  select.children.map((option) => [option.tagName, option.value, option.lang, option.textContent]),
  [
    ['OPTION', 'en', 'en', 'English'],
    ['OPTION', 'ru', 'ru', 'Русский'],
    ['OPTION', 'kk', 'kk', 'Қазақша'],
  ],
  'options show each locale autonym with its lang attribute',
);
check(
  'preference note is exposed as the title',
  select.title === 'Language preference is stored only in this browser.',
);

// Change event switches locale, persists and updates document.lang + labels
select.value = 'ru';
select.emit('change');
eq(memory[LOCALE_STORAGE_KEY], 'ru', 'change persists the UI locale preference');
eq(docElement.lang, 'ru', 'change updates document.documentElement.lang');
eq(select.value, 'ru', 'select keeps the chosen value');
eq(label.textContent, 'Язык', 'visible label switches to Russian');
eq(select.getAttribute('aria-label'), 'Язык интерфейса', 'aria-label switches to Russian');
eq(root.dataset.locale, 'ru', 'root dataset follows the locale');
eq(formatNumber(1234, 'ru'), new Intl.NumberFormat('ru').format(1234), 'Intl locale data matches the selected locale');

// External locale change updates the mounted select and label
setLocale('kk');
eq(select.value, 'kk', 'external setLocale updates select value');
eq(label.textContent, 'Тіл', 'external setLocale updates label to Kazakh');
eq(select.getAttribute('aria-label'), 'Интерфейс тілі', 'external setLocale updates aria-label to Kazakh');
eq(docElement.lang, 'kk', 'document.lang follows external setLocale');

// Dispose removes listeners and DOM; later locale changes do not touch the disposed control
handle.dispose();
eq(host.children.length, 0, 'dispose removes the switcher DOM');
eq(select.listenerCount('change'), 0, 'dispose removes the change listener');
setLocale('en');
eq(select.value, 'kk', 'disposed select is no longer synced');
eq(label.textContent, 'Тіл', 'disposed label is no longer synced');
let secondDisposeThrew = false;
try {
  handle.dispose();
} catch {
  secondDisposeThrew = true;
}
check('dispose is idempotent', !secondDisposeThrew);

// A second mount gets its own ids and does not interfere with the first.
const host2 = new FakeElement('div');
const handle2 = mountLanguageSwitcher(host2 as unknown as HTMLElement);
const handle3 = mountLanguageSwitcher(new FakeElement('div') as unknown as HTMLElement);
const select2 = handle2.select as unknown as FakeElement;
const select3 = handle3.select as unknown as FakeElement;
check('auto ids are unique', select2.id !== select3.id && select2.id.startsWith('ts-language-'));
handle2.dispose();
handle3.dispose();

// Settings row can hide the visible label while keeping the programmatic association.
const hiddenHost = new FakeElement('div');
const hiddenHandle = mountLanguageSwitcher(hiddenHost as unknown as HTMLElement, { hideLabel: true });
const hiddenRoot = hiddenHandle.element as unknown as FakeElement;
const hiddenLabel = hiddenRoot.children[0];
check(
  'hideLabel keeps the label associated but visually hidden',
  hiddenLabel.tagName === 'LABEL' &&
    hiddenLabel.className.includes('ts-lang-label-hidden') &&
    hiddenLabel.htmlFor === (hiddenHandle.select as unknown as FakeElement).id &&
    (hiddenHandle.select as unknown as FakeElement).getAttribute('aria-label') === 'Interface language',
);
hiddenHandle.dispose();

// Source/CSS guards: accessible focus, compact touch target, no HTML sinks
type Fs = { readFileSync(path: string, encoding: string): string };
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const tsSource = fs.readFileSync(`${cwd}/src/ui/languageSwitcher.ts`, 'utf8');
const cssSource = fs.readFileSync(`${cwd}/src/ui/languageSwitcher.css`, 'utf8');
check('switcher source never uses innerHTML', !/\.(?:inner|outer)HTML\s*=|insertAdjacentHTML\s*\(/.test(tsSource));
check('switcher source sets option lang attributes', tsSource.includes('option.lang = info.code'));
check('switcher source uses a change listener', tsSource.includes("addEventListener('change'"));
check('switcher source is standalone (does not import app shells)', !/shellRoutes|main\.ts|menu\.ts/.test(tsSource));
check('CSS has a visible focus ring', cssSource.includes(':focus-visible'));
check('CSS has the visually hidden label class', cssSource.includes('.ts-lang-label-hidden'));
check('CSS uses the shell compact breakpoint', cssSource.includes('(max-width: 899px), (max-height: 500px) and (max-width: 950px)'));
check('CSS grows the control to 44px on compact screens', /min-height:\s*44px;/.test(cssSource));
check('CSS never fixes a width wider than 320px', !/(?<!max-|min-)width:\s*(?:3[3-9]\d|[4-9]\d\d)px/.test(cssSource));
check('CSS allows wrapping and shrinking', cssSource.includes('flex-wrap: wrap') && cssSource.includes('max-width: 100%'));

if (failures > 0) throw new Error(`${failures} language switcher check(s) failed`);
console.log('languageSwitcher: ok');
