/**
 * DOM-level checks for the New space / Edit room workflow in EN/RU/KK.
 *
 * Uses a small in-memory fake DOM and a synthetic local fixture API:
 * - read-only/blocked localStorage (every write throws and is safely ignored),
 * - a fake fetch that only serves the fixture inventory/spaces and records writes,
 * - an intentional simulated save that echoes the exact payload back to the fixture.
 * No real API, network, localStorage write or backend is touched.
 *
 * Run from `frontend/`: npm test -- editorLocalization
 */
import type { Locale } from '../i18n';
import { translate } from '../i18n';
import { componentKindLabel, editorTranslate } from './editorUiMessages';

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

// ---------- small fake DOM (no jsdom dependency) ----------
type Listener = (event: FakeDomEvent) => void;
interface FakeDomEvent {
  type: string;
  target: FakeElement | null;
  currentTarget: FakeElement;
  key?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

class FakeText {
  parent: FakeElement | null = null;
  constructor(public textContent: string) {}
}

class FakeElement {
  tagName: string;
  className = '';
  id = '';
  value = '';
  type = '';
  title = '';
  placeholder = '';
  disabled = false;
  hidden = false;
  tabIndex = 0;
  dataset: Record<string, string> = {};
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: Array<FakeElement | FakeText> = [];
  parent: FakeElement | null = null;
  listeners = new Map<string, Listener[]>();

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get classList() {
    const tokens = (): Set<string> => new Set(this.className.split(/\s+/).filter(Boolean));
    const write = (set: Set<string>): void => {
      this.className = [...set].join(' ');
    };
    return {
      contains: (name: string): boolean => tokens().has(name),
      add: (...names: string[]): void => {
        const set = tokens();
        for (const name of names) set.add(name);
        write(set);
      },
      remove: (...names: string[]): void => {
        const set = tokens();
        for (const name of names) set.delete(name);
        write(set);
      },
      toggle: (name: string, force?: boolean): boolean => {
        const set = tokens();
        const next = force === undefined ? !set.has(name) : Boolean(force);
        if (next) set.add(name);
        else set.delete(name);
        write(set);
        return next;
      },
    };
  }

  get isConnected(): boolean {
    let node: FakeElement | null = this;
    while (node) {
      if (node === fakeDocument.body || (node as unknown) === fakeDocument.documentElement) return true;
      node = node.parent;
    }
    return false;
  }

  get textContent(): string {
    return this.children.map((child) => child.textContent).join('');
  }

  set textContent(value: string) {
    for (const child of this.children) child.parent = null;
    this.children = value ? [new FakeText(String(value))] : [];
    if (this.children[0]) this.children[0].parent = this;
  }

  set innerHTML(html: string) {
    for (const child of this.children) child.parent = null;
    this.children = [];
    parseHtmlInto(this, html);
  }

  get options(): FakeElement[] {
    return this.children.filter(
      (child): child is FakeElement => child instanceof FakeElement && child.tagName === 'OPTION',
    );
  }

  setAttribute(name: string, value: string): void {
    const text = String(value);
    this.attributes.set(name, text);
    if (name === 'id') this.id = text;
    else if (name === 'class') this.className = text;
    else if (name === 'value') this.value = text;
    else if (name === 'type') this.type = text;
    else if (name === 'title') this.title = text;
    else if (name === 'placeholder') this.placeholder = text;
    else if (name === 'disabled') this.disabled = true;
    else if (name === 'hidden') this.hidden = true;
    else if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_match, char: string) => char.toUpperCase());
      this.dataset[key] = text;
    }
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
    if (name === 'disabled') this.disabled = false;
    else if (name === 'hidden') this.hidden = false;
    else if (name.startsWith('data-')) {
      const key = name.slice(5).replace(/-([a-z])/g, (_match, char: string) => char.toUpperCase());
      delete this.dataset[key];
    }
  }

  appendChild(node: FakeElement): FakeElement {
    this.append(node);
    return node;
  }

  append(...nodes: Array<FakeElement | FakeText | string>): void {
    for (const node of nodes) {
      if (typeof node === 'string') {
        const text = new FakeText(node);
        text.parent = this;
        this.children.push(text);
      } else if (node instanceof FakeElement) {
        node.parent = this;
        this.children.push(node);
      } else {
        node.parent = this;
        this.children.push(node);
      }
    }
  }

  replaceChildren(...nodes: Array<FakeElement | FakeText | string>): void {
    for (const child of this.children) child.parent = null;
    this.children = [];
    this.append(...nodes);
  }

  remove(): void {
    if (!this.parent) return;
    const parent = this.parent;
    const index = parent.children.indexOf(this);
    if (index >= 0) parent.children.splice(index, 1);
    this.parent = null;
  }

  contains(node: FakeElement | null): boolean {
    let current: FakeElement | null = node;
    while (current) {
      if (current === this) return true;
      current = current.parent;
    }
    return false;
  }

  closest<T extends FakeElement = FakeElement>(selector: string): T | null {
    let node: FakeElement | null = this;
    while (node) {
      if (matchesSelector(node, selector)) return node as T;
      node = node.parent;
    }
    return null;
  }

  querySelector<T extends FakeElement = FakeElement>(selector: string): T | null {
    return this.querySelectorAll<T>(selector)[0] ?? null;
  }

  querySelectorAll<T extends FakeElement = FakeElement>(selector: string): T[] {
    const found: T[] = [];
    const visit = (element: FakeElement): void => {
      for (const child of element.children) {
        if (!(child instanceof FakeElement)) continue;
        if (matchesSelector(child, selector)) found.push(child as T);
        visit(child);
      }
    };
    visit(this);
    return found;
  }

  addEventListener(type: string, listener: Listener, options?: { signal?: AbortSignal }): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
    if (options?.signal) {
      options.signal.addEventListener('abort', () => this.removeEventListener(type, listener));
    }
  }

  removeEventListener(type: string, listener: Listener): void {
    const list = this.listeners.get(type);
    if (!list) return;
    const index = list.indexOf(listener);
    if (index >= 0) list.splice(index, 1);
  }

  emit(type: string, props: Partial<FakeDomEvent> = {}): FakeDomEvent {
    const event: FakeDomEvent = {
      type,
      target: this,
      currentTarget: this,
      preventDefault() {},
      stopPropagation() {},
      ...props,
    };
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener(event);
    return event;
  }

  focus(): void {
    if (this.disabled || this.hidden) return;
    fakeDocument.activeElement = this;
    this.emit('focus');
  }

  click(): void {
    if (this.disabled) return;
    this.emit('click');
  }

  getClientRects(): unknown[] {
    return this.hidden ? [] : [{}];
  }
}

interface FakeDocument {
  documentElement: { lang: string };
  body: FakeElement;
  activeElement: FakeElement | null;
  createElement(tag: string): FakeElement;
  querySelector(selector: string): FakeElement | null;
  addEventListener(type: string, listener: Listener): void;
  removeEventListener(type: string, listener: Listener): void;
  emit(type: string, props?: Partial<FakeDomEvent>): void;
}

let fakeDocument: FakeDocument;

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let current = '';
  let square = 0;
  let paren = 0;
  for (const char of text) {
    if (char === '[') square += 1;
    else if (char === ']') square -= 1;
    else if (char === '(') paren += 1;
    else if (char === ')') paren -= 1;
    if (char === separator && square === 0 && paren === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function splitDescendant(selector: string): string[] {
  const parts: string[] = [];
  let current = '';
  let square = 0;
  let paren = 0;
  let quote = '';
  for (const char of selector) {
    if (quote) {
      current += char;
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === '[') square += 1;
    else if (char === ']') square -= 1;
    else if (char === '(') paren += 1;
    else if (char === ')') paren -= 1;
    if (/\s/.test(char) && square === 0 && paren === 0) {
      if (current) {
        parts.push(current);
        current = '';
      }
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function matchesSimple(element: FakeElement, selector: string): boolean {
  let simple = selector.trim();
  if (!simple) return false;
  if (simple === '*') return true;
  const nots: string[] = [];
  simple = simple.replace(/:not\(([^)]*)\)/g, (_match, inner: string) => {
    nots.push(inner);
    return '';
  });
  const attrs: string[] = [];
  simple = simple.replace(/\[([^\]]*)\]/g, (_match, inner: string) => {
    attrs.push(inner);
    return '';
  });
  let tag: string | null = null;
  let id: string | null = null;
  const classes: string[] = [];
  const token = /([a-zA-Z][a-zA-Z0-9-]*)|#([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_-]+)/g;
  let match: RegExpExecArray | null;
  while ((match = token.exec(simple))) {
    if (match[1]) tag = match[1].toUpperCase();
    else if (match[2]) id = match[2];
    else if (match[3]) classes.push(match[3]);
  }
  if (tag && element.tagName !== tag) return false;
  if (id && element.id !== id) return false;
  const elementClasses = element.className.split(/\s+/).filter(Boolean);
  if (classes.some((name) => !elementClasses.includes(name))) return false;
  for (const attrExpr of attrs) {
    const attrMatch = /^([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*([!]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?$/.exec(attrExpr.trim());
    if (!attrMatch) continue;
    const name = attrMatch[1];
    const op = attrMatch[2] ?? '';
    const expected = attrMatch[3] ?? attrMatch[4] ?? attrMatch[5] ?? null;
    const actual = element.getAttribute(name);
    if (op === '=') {
      if (actual !== expected) return false;
    } else if (op === '!=') {
      if (actual === expected) return false;
    } else if (actual === null) {
      return false;
    }
  }
  for (const not of nots) {
    if (matchesSimple(element, not)) return false;
  }
  return true;
}

function matchesSelector(element: FakeElement, selector: string): boolean {
  for (const group of splitTopLevel(selector, ',')) {
    const parts = splitDescendant(group);
    if (parts.length === 0) continue;
    if (!matchesSimple(element, parts[parts.length - 1])) continue;
    let ancestor = element.parent;
    let index = parts.length - 2;
    while (index >= 0 && ancestor) {
      if (matchesSimple(ancestor, parts[index])) index -= 1;
      ancestor = ancestor.parent;
    }
    if (index < 0) return true;
  }
  return false;
}

function parseHtmlInto(root: FakeElement, html: string): void {
  const stack: FakeElement[] = [root];
  const tokenRe = /<\/([a-zA-Z0-9-]+)\s*>|<([a-zA-Z0-9-]+)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(html))) {
    if (match[1]) {
      const tag = match[1].toUpperCase();
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tagName === tag) {
          stack.length = index;
          break;
        }
      }
    } else if (match[2]) {
      const tag = match[2].toLowerCase();
      const rawAttrs = match[3] ?? '';
      const selfClosing = /\/\s*$/.test(rawAttrs) || ['input', 'br', 'hr', 'img', 'meta', 'link'].includes(tag);
      const element = new FakeElement(tag);
      const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
      let attr: RegExpExecArray | null;
      while ((attr = attrRe.exec(rawAttrs.replace(/\/\s*$/, '')))) {
        element.setAttribute(attr[1], attr[2] ?? attr[3] ?? attr[4] ?? '');
      }
      stack[stack.length - 1].append(element);
      if (!selfClosing) stack.push(element);
    } else if (match[4] && match[4].trim()) {
      stack[stack.length - 1].append(match[4]);
    }
  }
}

const body = new FakeElement('body');
const documentListeners = new Map<string, Listener[]>();
fakeDocument = {
  documentElement: { lang: '' },
  body,
  activeElement: null,
  createElement: (tag: string): FakeElement => new FakeElement(tag),
  querySelector: (selector: string): FakeElement | null => {
    if (matchesSelector(body, selector)) return body;
    return body.querySelector(selector);
  },
  addEventListener: (type: string, listener: Listener): void => {
    const list = documentListeners.get(type) ?? [];
    list.push(listener);
    documentListeners.set(type, list);
  },
  removeEventListener: (type: string, listener: Listener): void => {
    const list = documentListeners.get(type);
    if (!list) return;
    const index = list.indexOf(listener);
    if (index >= 0) list.splice(index, 1);
  },
  emit: (type: string, props: Partial<FakeDomEvent> = {}): void => {
    const event: FakeDomEvent = {
      type,
      target: null,
      currentTarget: body,
      preventDefault() {},
      stopPropagation() {},
      ...props,
    };
    for (const listener of [...(documentListeners.get(type) ?? [])]) listener(event);
  },
};

// Synthetic read-only/blocked-write storage: every write throws, as in a locked-down browser.
let storageReads = 0;
let storageWrites = 0;
const readOnlyStorage = {
  getItem(_key: string): string | null {
    storageReads += 1;
    throw new Error('synthetic read-only fixture');
  },
  setItem(_key: string, _value: string): void {
    storageWrites += 1;
    throw new Error('synthetic blocked write');
  },
  removeItem(_key: string): void {
    storageWrites += 1;
    throw new Error('synthetic blocked write');
  },
};

const noticeTimers: Array<() => void> = [];
const windowStub = {
  location: { hostname: '127.0.0.1', protocol: 'http:' },
  localStorage: readOnlyStorage,
  setTimeout: (fn: () => void): number => {
    noticeTimers.push(fn);
    return noticeTimers.length;
  },
  clearTimeout: (): void => {},
  setInterval: (): number => 1,
  clearInterval: (): void => {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
};

(globalThis as unknown as { document: unknown }).document = fakeDocument;
(globalThis as unknown as { window: unknown }).window = windowStub;
(globalThis as unknown as { HTMLElement: unknown }).HTMLElement = FakeElement;

// ---------- synthetic fixture API (no real network) ----------
interface FixtureComponent {
  id: string;
  kind: 'rack' | 'switch' | 'pc' | 'monitor' | 'nas' | 'cam' | 'iot';
  x: number;
  z: number;
  asset_id: string | null;
}
interface FixtureSpace {
  id: string;
  name: string;
  template: 'room';
  components: FixtureComponent[];
  created_at: string;
  updated_at: string;
}

const fixtureComponents: FixtureComponent[] = [
  { id: 'rack-keep', kind: 'rack', x: -4, z: -3, asset_id: 'asset-municipal-dc' },
  { id: 'switch-stack', kind: 'switch', x: -4, z: -3, asset_id: 'asset-egov-gateway' },
  { id: 'off-center-nas', kind: 'nas', x: 1.234, z: -2.345, asset_id: 'asset-missing-stale' },
  { id: 'edge-cam', kind: 'cam', x: 6, z: 5, asset_id: null },
];
const originalComponentsJson = JSON.stringify(fixtureComponents);
const inventoryFixture = {
  assets: [
    { id: 'asset-municipal-dc', name: 'Municipal DC', kind: 'server', criticality: 5, district: 'Almaly', position: { x: 0, y: 0, z: 0 }, tags: [] },
    { id: 'asset-egov-gateway', name: 'Egov Gateway', kind: 'gateway', criticality: 4, district: 'Almaly', position: { x: 0, y: 0, z: 0 }, tags: [] },
  ],
  links: [],
};
const fixtureSpaces = new Map<string, FixtureSpace>();
for (const locale of ['en', 'ru', 'kk'] as const) {
  const id = `space-fixture-${locale}`;
  fixtureSpaces.set(id, {
    id,
    name: 'HQ <Lab> & Ops',
    template: 'room',
    components: fixtureComponents.map((component) => ({ ...component })),
    created_at: '2026-12-29T00:00:00.000Z',
    updated_at: '2026-12-29T00:00:00.000Z',
  });
}
fixtureSpaces.set('room', {
  id: 'room',
  name: 'Minimal Room',
  template: 'room',
  components: [],
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
});

interface FetchCall {
  method: string;
  url: string;
  body: unknown;
}
const fetchCalls: FetchCall[] = [];
let offlineMode = false;

function jsonResponse(status: number, payload: unknown): { ok: boolean; status: number; json(): Promise<unknown> } {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json(): Promise<unknown> {
      return payload;
    },
  };
}

(globalThis as unknown as { fetch: unknown }).fetch = async (input: unknown, init?: { method?: string; body?: unknown }) => {
  const url = String(input);
  const method = (init?.method ?? 'GET').toUpperCase();
  const parsedBody = init?.body ? JSON.parse(String(init.body)) as unknown : undefined;
  fetchCalls.push({ method, url, body: parsedBody });
  if (offlineMode) throw new TypeError('synthetic offline fixture');
  if (method === 'GET' && url.endsWith('/api/assets')) return jsonResponse(200, inventoryFixture);
  if (method === 'GET' && url.endsWith('/api/spaces')) return jsonResponse(200, { spaces: [...fixtureSpaces.values()] });
  if (method === 'POST' && url.endsWith('/api/spaces')) {
    const body = parsedBody as { id: string; name: string; template: 'room'; components: FixtureComponent[] };
    const saved: FixtureSpace = {
      id: body.id,
      name: body.name,
      template: body.template,
      components: body.components,
      created_at: '2026-12-29T00:00:01.000Z',
      updated_at: '2026-12-29T00:00:01.000Z',
    };
    fixtureSpaces.set(saved.id, saved);
    return jsonResponse(201, saved);
  }
  const spaceMatch = /\/api\/spaces\/([^/]+)$/.exec(url);
  if (spaceMatch && method === 'PUT') {
    const id = decodeURIComponent(spaceMatch[1]);
    const body = parsedBody as { name: string; components: FixtureComponent[] };
    const existing = fixtureSpaces.get(id);
    const saved: FixtureSpace = {
      id,
      name: body.name,
      template: 'room',
      components: body.components,
      created_at: existing?.created_at ?? '2026-12-29T00:00:00.000Z',
      updated_at: '2026-12-29T00:00:02.000Z',
    };
    // Intentional simulated save: only the synthetic fixture store changes.
    fixtureSpaces.set(id, saved);
    return jsonResponse(200, saved);
  }
  if (spaceMatch && method === 'DELETE') {
    const id = decodeURIComponent(spaceMatch[1]);
    fixtureSpaces.delete(id);
    return jsonResponse(204, {});
  }
  throw new Error(`unexpected synthetic fetch: ${method} ${url}`);
};

// ---------- bundle newSpace/spaces/connection with CSS made empty in memory ----------
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
type NodeModuleApi = { createRequire(path: string): (id: string) => unknown };
const nodeModule = (await import('node:' + 'module')) as NodeModuleApi;
const requireFromFrontend = nodeModule.createRequire(`${cwd}/package.json`);
const esbuild = requireFromFrontend('esbuild') as {
  buildSync(options: Record<string, unknown>): { outputFiles?: Array<{ text: string }> };
};
const wrapper = `
  export { openSpaceEditor } from './src/ui/newSpace.ts';
  export { mountConnectionBanner } from './src/ui/connection.ts';
  export { createSpace, deleteSpace, updateSpace, loadSpaces, findSpace } from './src/ui/spaces.ts';
  export { initI18n, setLocale, getLocale } from './src/i18n/index.ts';
`;
const build = esbuild.buildSync({
  stdin: { contents: wrapper, resolveDir: cwd, sourcefile: 'editor-fixture-entry.ts', loader: 'ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  loader: { '.css': 'empty' },
  define: { 'import.meta.env': '{}' },
  logLevel: 'silent',
});
const bundleCode = build.outputFiles?.[0]?.text;
if (!bundleCode) throw new Error('could not bundle editor fixture');
const bytes = new TextEncoder().encode(bundleCode);
let binary = '';
for (const byte of bytes) binary += String.fromCharCode(byte);
const encoded = btoa(binary);

interface FixtureSpaceDef {
  id: string;
  title: string;
  tagline: string;
  meta: string;
  badge: string;
  accent: string;
  available: boolean;
  template: 'room';
  custom?: boolean;
  components?: FixtureComponent[];
}
interface FixtureResult {
  ok: boolean;
  error?: string;
  notice?: string;
  space?: FixtureSpaceDef;
}
interface FixtureBundle {
  initI18n(options: { locale?: Locale; document?: unknown; storage?: unknown }): Locale;
  setLocale(locale: Locale): Locale;
  getLocale(): Locale;
  openSpaceEditor(root: unknown, callbacks: { space?: FixtureSpaceDef; onSaved(id: string): void }): void;
  loadSpaces(): Promise<void>;
  findSpace(id: string): FixtureSpaceDef | null;
  updateSpace(id: string, patch: { title?: string; components?: FixtureComponent[] }): Promise<FixtureResult>;
  createSpace(title: string, template?: 'room', components?: FixtureComponent[]): Promise<FixtureResult>;
  deleteSpace(id: string): Promise<FixtureResult>;
  mountConnectionBanner(monitor: unknown): () => void;
}
const bundle = (await import(`data:text/javascript;base64,${encoded}`)) as unknown as FixtureBundle;
bundle.initI18n({ locale: 'en', document: fakeDocument, storage: null });
await bundle.loadSpaces();

const flush = async (): Promise<void> => {
  for (let index = 0; index < 8; index += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
};

function newHost(): FakeElement {
  const host = new FakeElement('div');
  body.append(host);
  return host;
}
function one(root: FakeElement, selector: string): FakeElement {
  const found = root.querySelector(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found;
}
function recordButton(root: FakeElement, id: string): FakeElement {
  const found = root
    .querySelectorAll('.room-record')
    .find((button) => button.dataset.recordId === id);
  if (!found) throw new Error(`missing record ${id}`);
  return found;
}
function fixtureEditor(id: string): FixtureSpaceDef {
  const fixture = fixtureSpaces.get(id);
  if (!fixture) throw new Error(`missing fixture space ${id}`);
  return {
    id: fixture.id,
    title: fixture.name,
    tagline: 'Room layout',
    meta: `${fixture.components.length} devices · shared`,
    badge: 'Shared',
    accent: '#ffffff',
    available: true,
    template: 'room',
    custom: true,
    components: fixture.components.map((component) => ({ ...component })),
  };
}
function writeCalls(): FetchCall[] {
  return fetchCalls.filter((call) => call.method === 'PUT' || call.method === 'POST' || call.method === 'DELETE');
}
function lastNotice(): string {
  const region = document.body.querySelector('.app-notice');
  if (!region) return '';
  const items = region.children;
  const last = items[items.length - 1];
  return last instanceof FakeElement ? last.textContent : '';
}

// ---------- EN/RU/KK: open, local fixture labels, keyboard, move, cancel ----------
for (const locale of ['en', 'ru', 'kk'] as const) {
  const id = `space-fixture-${locale}`;
  const fixture = fixtureSpaces.get(id)!;
  const editorCopy = fixtureEditor(id);
  editorCopy.components = [
    ...(editorCopy.components ?? []),
    { id: 'off-grid-iot', kind: 'iot', x: 6.1, z: 0, asset_id: 'asset-missing-outside' },
  ];
  const beforeCandidate = JSON.stringify(editorCopy);
  bundle.setLocale(locale);

  const host = newHost();
  const saved: string[] = [];
  bundle.openSpaceEditor(host, { space: editorCopy, onSaved: (spaceId) => saved.push(spaceId) });
  await flush();
  const modal = one(host, '.room-builder-modal');
  const input = one(modal, '.room-name-field .field-input') as FakeElement & { value: string };
  const records = one(modal, '.room-records');
  const grid = one(modal, '.room-grid');
  const scrollBody = one(modal, '.room-builder-scroll');
  const actionFooter = one(modal, '.modal-actions');
  check(
    `${locale} action footer stays outside the scrolling body`,
    !scrollBody.contains(actionFooter) &&
      modal.contains(scrollBody) &&
      scrollBody.contains(input) &&
      scrollBody.contains(grid) &&
      actionFooter.contains(one(actionFooter, '[data-action="cancel"]')) &&
      actionFooter.contains(one(actionFooter, '[data-action="create"]')),
  );
  const panel = modal;

  eq(panel.getAttribute('aria-label'), editorTranslate(locale, 'dialog.editTitle'), `${locale} editor aria label`);
  eq(one(modal, '.room-builder-title').textContent, editorTranslate(locale, 'dialog.editTitle'), `${locale} editor title`);
  eq(one(modal, '.modal-note').textContent, editorTranslate(locale, 'dialog.editNote'), `${locale} editor note`);
  eq(input.value, fixture.name, `${locale} raw saved title prefilled unchanged`);
  eq(input.placeholder, editorTranslate(locale, 'field.namePlaceholder'), `${locale} name placeholder`);
  eq(one(modal, '.room-clear').textContent, editorTranslate(locale, 'records.clear'), `${locale} clear devices label`);
  eq(one(modal, '.room-selection-empty').textContent, editorTranslate(locale, 'selection.empty'), `${locale} selection empty copy`);
  eq(one(modal, '.room-move').textContent, editorTranslate(locale, 'actions.move'), `${locale} move action`);
  eq(one(modal, '.room-remove').textContent, editorTranslate(locale, 'actions.remove'), `${locale} remove action`);
  eq(one(modal, '.room-asset-status').textContent, editorTranslate(locale, 'inventory.ready', { count: 2 }), `${locale} inventory status`);
  check(
    `${locale} grid aria label keeps column/row dimensions localized`,
    grid.getAttribute('aria-label') === editorTranslate(locale, 'grid.aria', { cols: 8, rows: 6 }),
  );

  const palette = modal.querySelectorAll('.room-palette-btn');
  eq(
    palette.map((button) => button.textContent),
    ['rack', 'switch', 'pc', 'monitor', 'nas', 'cam', 'iot'].map((kind) => componentKindLabel(kind, locale)),
    `${locale} component palette labels`,
  );
  eq(records.querySelectorAll('.room-record-name')[0].textContent, componentKindLabel('rack', locale), `${locale} known component type display`);
  check(
    `${locale} record keeps raw id and asset id while showing localized labels`,
    records.textContent.includes('rack-keep') &&
      records.textContent.includes('asset-municipal-dc') &&
      records.textContent.includes(componentKindLabel('rack', locale)) &&
      records.textContent.includes(editorTranslate(locale, 'binding.assetWithId', { name: 'Municipal DC', id: 'asset-municipal-dc' })),
  );
  check(
    `${locale} flags shared slot and off-grid are localized`,
    records.textContent.includes(editorTranslate(locale, 'flags.shared')) &&
      records.textContent.includes(editorTranslate(locale, 'flags.offGrid')),
  );
  check(
    `${locale} stale saved binding remains visible and is explained locally`,
    records.textContent.includes('asset-missing-stale') &&
      (() => {
        recordButton(modal, 'off-center-nas').click();
        const notes = modal.querySelector('.room-selection-notes');
        return notes?.textContent.includes(editorTranslate(locale, 'selection.note.stale', { id: 'asset-missing-stale' })) === true;
      })(),
  );
  recordButton(modal, 'off-grid-iot').click();
  check(
    `${locale} off-grid record is kept and explained without dropping it`,
    modal.querySelector('.room-selection-notes')?.textContent.includes(editorTranslate(locale, 'selection.note.offGrid')) === true &&
      modal.querySelector('.room-selection-coords')?.textContent.includes(editorTranslate(locale, 'selection.coordsOffGrid', { x: 6.1, z: 0 })) === true,
  );

  // Select rack-keep, remove it and undo: state and payload layout return exactly.
  recordButton(modal, 'rack-keep').click();
  eq(modal.querySelector('.room-selection-name')?.textContent, componentKindLabel('rack', locale), `${locale} selection name localized`);
  one(modal, '.room-remove').click();
  check(`${locale} remove hides record and offers Undo`, !records.textContent.includes('rack-keep') && !one(modal, '.room-undo-bar').hidden);
  eq(
    one(modal, '.room-status').textContent,
    editorTranslate(locale, 'status.removed', { kind: componentKindLabel('rack', locale) }),
    `${locale} removed status`,
  );
  one(modal, '.room-undo-btn').click();
  check(`${locale} Undo restores record and hides bar`, records.textContent.includes('rack-keep') && one(modal, '.room-undo-bar').hidden);
  eq(
    one(modal, '.room-status').textContent,
    editorTranslate(locale, 'status.restored', {
      what: editorTranslate(locale, 'undo.removed', { kind: componentKindLabel('rack', locale), id: 'rack-keep' }).replace(/\.$/, ''),
    }),
    `${locale} restored status`,
  );

  // Move mode: Escape cancels; arrow keys move roving focus; a committed move is cancelled later.
  recordButton(modal, 'rack-keep').click();
  one(modal, '.room-move').click();
  check(`${locale} move mode activates and shows local help`, grid.classList.contains('is-moving') && !one(modal, '.room-cancel-move').hidden);
  eq(one(modal, '.room-cancel-move').textContent, editorTranslate(locale, 'actions.cancelMove'), `${locale} cancel move control label`);
  if (locale === 'ru') {
    check(
      'RU move guide quotes the actual cancel move control',
      one(modal, '.room-grid-guide').textContent.includes(`«${one(modal, '.room-cancel-move').textContent}»`),
    );
  }
  eq(one(modal, '.room-grid-guide').textContent, editorTranslate(locale, 'grid.guideMove'), `${locale} move guide`);
  panel.emit('keydown', { key: 'Escape' });
  check(`${locale} Escape cancels move and keeps record selected`, !grid.classList.contains('is-moving') && one(modal, '.room-cancel-move').hidden);
  eq(one(modal, '.room-status').textContent, editorTranslate(locale, 'status.moveCancelled'), `${locale} move cancelled status`);

  const cells = grid.querySelectorAll('.room-cell');
  const cell9 = cells.find((cell) => cell.dataset.slot === '9')!;
  const cell10 = cells.find((cell) => cell.dataset.slot === '10')!;
  cell9.focus();
  grid.emit('keydown', { key: 'ArrowRight', target: cell9 });
  check(`${locale} arrow keys move roving grid focus`, cell10.tabIndex === 0 && fakeDocument.activeElement === cell10);
  check(
    `${locale} empty grid cell aria label is localized`,
    cell10.getAttribute('aria-label') === editorTranslate(locale, 'cell.base', { row: 2, col: 3 }) + ', ' +
      editorTranslate(locale, 'cell.emptySlot') + ', ' +
      editorTranslate(locale, 'cell.addAction', { kind: componentKindLabel('pc', locale) }),
  );

  recordButton(modal, 'rack-keep').click();
  one(modal, '.room-move').click();
  const cell12 = cells.find((cell) => cell.dataset.slot === '12')!;
  cell12.click();
  check(
    `${locale} occupied move target is refused with localized reason and keeps move mode`,
    grid.classList.contains('is-moving') &&
      one(modal, '.room-status').textContent ===
        editorTranslate(locale, 'error.model.targetOccupied', {
          row: 2,
          col: 5,
          kind: componentKindLabel('nas', locale),
          id: 'off-center-nas',
        }) &&
      recordButton(modal, 'rack-keep').textContent.includes(editorTranslate(locale, 'address.rowCol', { row: 2, col: 2 })),
  );
  cell10.click();
  check(
    `${locale} moved record keeps raw id and binding while coordinates snap`,
    recordButton(modal, 'rack-keep').textContent.includes('rack-keep') &&
      recordButton(modal, 'rack-keep').textContent.includes('asset-municipal-dc') &&
      recordButton(modal, 'rack-keep').textContent.includes(editorTranslate(locale, 'address.rowCol', { row: 2, col: 3 })),
  );
  check(
    `${locale} moved status localizes type and target slot`,
    one(modal, '.room-status').textContent ===
      editorTranslate(locale, 'status.moved', { kind: componentKindLabel('rack', locale), row: 2, col: 3 }),
  );
  one(modal, '[data-action="cancel"]').click();
  check(`${locale} Cancel closes without saving`, host.children.length === 0 && saved.length === 0);
  eq(writeCalls().length, 0, `${locale} interaction pass made no write calls`);
  eq(JSON.stringify(editorCopy), beforeCandidate, `${locale} editor input fixture was not mutated`);
  eq(JSON.stringify(fixtureSpaces.get(id)?.components), originalComponentsJson, `${locale} fixture payload unchanged after cancel`);
  host.remove();
}

// ---------- locale switch in place + title-only save preserving exact payload ----------
for (const locale of ['en', 'ru', 'kk'] as const) {
  const nextLocale: Locale = locale === 'en' ? 'ru' : locale === 'ru' ? 'kk' : 'en';
  const id = `space-fixture-${locale}`;
  const fixture = fixtureSpaces.get(id)!;
  const editorCopy = fixtureEditor(id);
  bundle.setLocale(locale);
  const writesBefore = writeCalls().length;
  const host = newHost();
  const saved: string[] = [];
  bundle.openSpaceEditor(host, { space: editorCopy, onSaved: (spaceId) => saved.push(spaceId) });
  await flush();
  const modal = one(host, '.room-builder-modal');
  const input = one(modal, '.room-name-field .field-input') as FakeElement & { value: string };
  const newTitle = `Room <Safe> & QA ${locale.toUpperCase()}`;
  input.value = newTitle;
  input.emit('input');
  check(`${locale} Save changes action enabled after typing`, !one(modal, '[data-action="create"]').disabled);
  eq(one(modal, '[data-action="create"]').textContent, editorTranslate(locale, 'actions.saveEdit'), `${locale} save edit label`);

  // Unsaved edit + undo survive a live locale switch without auto-saving.
  recordButton(modal, 'rack-keep').click();
  one(modal, '.room-remove').click();
  check(`${locale} remove sets undo before locale switch`, !one(modal, '.room-undo-bar').hidden);
  bundle.setLocale(nextLocale);
  eq(input.value, newTitle, `${locale} -> ${nextLocale} unsaved title value kept`);
  eq(one(modal, '.room-builder-title').textContent, editorTranslate(nextLocale, 'dialog.editTitle'), `${locale} -> ${nextLocale} dialog repainted in place`);
  eq(
    one(modal, '.room-status').textContent,
    editorTranslate(nextLocale, 'status.removed', { kind: componentKindLabel('rack', nextLocale) }),
    `${locale} -> ${nextLocale} status repainted in place`,
  );
  check(`${locale} -> ${nextLocale} undo bar remains available after locale switch`, !one(modal, '.room-undo-bar').hidden);
  check(
    `${locale} -> ${nextLocale} undo text repainted with localized kind and raw id`,
    one(modal, '.room-undo-text').textContent ===
      editorTranslate(nextLocale, 'undo.removed', { kind: componentKindLabel('rack', nextLocale), id: 'rack-keep' }),
  );
  eq(writeCalls().length, writesBefore, `${locale} -> ${nextLocale} locale switch did not auto-save`);
  check(
    `${locale} -> ${nextLocale} palette repainted while layout stayed removed`,
    modal.querySelectorAll('.room-palette-btn')[0].textContent === componentKindLabel('rack', nextLocale) &&
      !one(modal, '.room-records').textContent.includes('rack-keep'),
  );

  one(modal, '.room-undo-btn').click();
  check(`${nextLocale} after switch Undo restores exact record`, one(modal, '.room-records').textContent.includes('rack-keep'));
  eq(input.value, newTitle, `${nextLocale} title edit still kept after Undo`);

  // Save only the title: payload components must be the exact original records/values.
  one(modal, '[data-action="create"]').click();
  await flush();
  const callsAfter = writeCalls().slice(writesBefore);
  eq(callsAfter.length, 1, `${locale} title-only save sent exactly one write`);
  const saveCall = callsAfter[0];
  check(`${locale} title-only save used PUT fixture endpoint`, saveCall?.method === 'PUT' && saveCall.url.endsWith(`/api/spaces/${id}`));
  eq(
    saveCall?.body,
    { name: newTitle, components: JSON.parse(originalComponentsJson) },
    `${locale} title-only save payload preserves every component exactly`,
  );
  eq(saved, [id], `${locale} onSaved called with fixture id`);
  check(`${locale} modal closed after simulated save`, host.children.length === 0);
  eq(JSON.stringify(fixtureSpaces.get(id)?.components), originalComponentsJson, `${locale} simulated save fixture components exact`);
  check(`${locale} editor fixture object was not mutated`, JSON.stringify(editorCopy.components) === originalComponentsJson && fixture.id === id);
  host.remove();
}

// ---------- New space form opens localized and cancels safely ----------
for (const locale of ['en', 'ru', 'kk'] as const) {
  bundle.setLocale(locale);
  const writesBefore = writeCalls().length;
  const host = newHost();
  bundle.openSpaceEditor(host, { onSaved: () => { throw new Error('new space should not save on cancel'); } });
  await flush();
  const modal = one(host, '.room-builder-modal');
  const scrollBody = one(modal, '.room-builder-scroll');
  const actionFooter = one(modal, '.modal-actions');
  check(
    `${locale} new space footer sits outside the scrolling body`,
    !scrollBody.contains(actionFooter) &&
      scrollBody.contains(one(modal, '.room-builder')) &&
      actionFooter.contains(one(actionFooter, '[data-action="cancel"]')) &&
      actionFooter.contains(one(actionFooter, '[data-action="create"]')),
  );
  eq(one(modal, '.room-builder-title').textContent, editorTranslate(locale, 'dialog.newTitle'), `${locale} new space title`);
  eq(one(modal, '.modal-note').textContent, editorTranslate(locale, 'dialog.newNote'), `${locale} new space note`);
  eq(one(modal, '[data-action="create"]').textContent, editorTranslate(locale, 'actions.saveNew'), `${locale} create space label`);
  eq(modal.querySelectorAll('.room-record').length, 4, `${locale} new space starts with four synthetic devices`);
  eq(one(host, '.room-name-field .field-input').value, '', `${locale} new space starts with empty title`);
  one(modal, '[data-action="cancel"]').click();
  eq(writeCalls().length, writesBefore, `${locale} new space cancel made no write calls`);
  host.remove();
}

// ---------- known space errors/notices stay localized and safe offline ----------
bundle.setLocale('ru');
eq((await bundle.deleteSpace('room')).error, editorTranslate('ru', 'space.builtinDelete'), 'RU built-in delete error localized');
eq((await bundle.deleteSpace('does-not-exist')).error, editorTranslate('ru', 'space.missing'), 'RU missing space error localized');

offlineMode = true;
const offlineUpdate = await bundle.updateSpace('space-fixture-en', { title: 'No change offline' });
eq(offlineUpdate.ok, false, 'offline update reports failure');
eq(offlineUpdate.error, editorTranslate('ru', 'space.updateOffline'), 'RU offline update error localized');
const offlineCreate = await bundle.createSpace('Offline <RU> & QA', 'room', fixtureComponents);
check('offline create caches locally with blocked writes', offlineCreate.ok && offlineCreate.space?.custom === true);
eq(offlineCreate.notice, editorTranslate('ru', 'space.createdOffline'), 'RU offline create notice localized');
eq(JSON.stringify(offlineCreate.space?.components), originalComponentsJson, 'offline create keeps exact component payload');
check('offline create kept raw title', offlineCreate.space?.title === 'Offline <RU> & QA');
offlineMode = false;

// New space editor save while offline shows the localized notice and stores only local fixture.
bundle.setLocale('kk');
const host = newHost();
let offlineSaved = '';
bundle.openSpaceEditor(host, { onSaved: (id) => { offlineSaved = id; } });
await flush();
const offlineModal = one(host, '.room-builder-modal');
const offlineInput = one(offlineModal, '.room-name-field .field-input') as FakeElement & { value: string };
offlineInput.value = 'Offline <KK> & QA';
offlineInput.emit('input');
offlineMode = true;
one(offlineModal, '[data-action="create"]').click();
await flush();
offlineMode = false;
check('offline editor save closes and reports saved id', offlineSaved.length > 0 && host.children.length === 0);
eq(lastNotice(), editorTranslate('kk', 'space.createdOffline'), 'KK offline save notice shown');
const savedOfflineSpace = bundle.findSpace(offlineSaved);
check('offline editor save kept raw title and synthetic components', savedOfflineSpace?.title === 'Offline <KK> & QA' && (savedOfflineSpace.components?.length ?? 0) === 4);
host.remove();

// ---------- offline shell banner: live locale repaint, retry and reconnected notice ----------
bundle.setLocale('en');
type MonitorSnapshot = { link: 'live' | 'reconnecting' | 'offline'; connectedBefore: boolean };
const monitorState: {
  listener: ((snapshot: MonitorSnapshot) => void) | null;
  snapshot: MonitorSnapshot;
  resolveRetry: (() => void) | null;
} = {
  listener: null,
  snapshot: { link: 'offline', connectedBefore: true },
  resolveRetry: null,
};
const monitorStub = {
  snapshot: () => monitorState.snapshot,
  subscribe: (listener: (snapshot: MonitorSnapshot) => void) => {
    monitorState.listener = listener;
    listener(monitorState.snapshot);
    return () => {
      monitorState.listener = null;
    };
  },
  retry: () =>
    new Promise<void>((resolve) => {
      monitorState.resolveRetry = resolve;
    }),
};
const stopBanner = bundle.mountConnectionBanner(monitorStub);
const banner = one(body, '.conn-banner');
const bannerText = one(banner, '.conn-banner-text');
const retryButton = one(banner, '.conn-banner-retry');
eq(banner.hidden, false, 'EN offline banner visible');
eq(bannerText.textContent, editorTranslate('en', 'conn.bannerOffline'), 'EN banner copy');
eq(retryButton.textContent, translate('en', 'button.retry'), 'EN retry button uses shared dictionary');
bundle.setLocale('ru');
eq(bannerText.textContent, editorTranslate('ru', 'conn.bannerOffline'), 'RU banner repaints in place');
eq(retryButton.textContent, translate('ru', 'button.retry'), 'RU retry button repaints');
retryButton.click();
check('retry disables button and shows localized retrying state', retryButton.disabled && retryButton.textContent === editorTranslate('ru', 'conn.retrying'));
bundle.setLocale('kk');
eq(retryButton.textContent, editorTranslate('kk', 'conn.retrying'), 'KK retrying copy while request pending');
eq(bannerText.textContent, editorTranslate('kk', 'conn.bannerOffline'), 'KK banner copy while retry pending');
monitorState.resolveRetry?.();
await flush();
check('retry re-enables button with localized retry label', !retryButton.disabled && retryButton.textContent === translate('kk', 'button.retry'));
monitorState.snapshot = { link: 'live', connectedBefore: true };
monitorState.listener?.(monitorState.snapshot);
check('recovered notice appears localized in KK', lastNotice() === editorTranslate('kk', 'conn.reconnected'), lastNotice());
eq(banner.hidden, true, 'banner hides when link returns live');
stopBanner();
check('banner cleanup removes banner and locale listener', body.querySelector('.conn-banner') === null);
bundle.setLocale('en');
check('disposed banner does not throw on later locale changes', editorTranslate('en', 'conn.bannerOffline').length > 0);

// Storage fixture stayed read-only/blocked; guard probes were attempted and caught.
check('synthetic read-only storage was exercised without writes escaping', storageWrites > 0 || storageReads > 0);
eq(JSON.stringify(fixtureComponents), originalComponentsJson, 'source fixture remained untouched across every locale and save');

if (failures > 0) throw new Error(`${failures} editor localization check(s) failed`);
console.log('editorLocalization: ok');
