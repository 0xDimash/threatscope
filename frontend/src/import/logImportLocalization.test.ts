export {};

/**
 * Focused coverage for Logs localization: EN/RU/KK parity, fallback, presentation-only labels,
 * failure/issue/status copy, unchanged raw data/export, and state preservation across locale
 * changes. Run from `frontend/`: npm test -- logImportLocalization
 */
import {
  getLocale,
  initI18n,
  setLocale,
  type Locale,
  type Message,
} from '../i18n';
import { parseImportBytes } from './parse';
import { SYNTHETIC_SAMPLE } from './fixtures';
import {
  REDACTED_SUMMARY_FILENAME,
  createRedactedSummaryExport,
} from './redactedSummary';
import {
  LOG_DICTIONARIES,
  localizeEventType,
  localizeFailure,
  localizeIssueMessage,
  localizeSeverity,
  localizeSeverityBasis,
  localizeSkippedReason,
  localizeTypeBasis,
  logEn,
  logKk,
  logRu,
  logT,
  translateLog,
  type LogMessageKey,
} from './logUiMessages';
import { mountLogImport } from './logImport';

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
const placeholders = (text: string): string[] =>
  [...new Set([...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]))].sort();
function allStrings(message: Message): string[] {
  return typeof message === 'string'
    ? [message]
    : Object.values(message).filter((value): value is string => typeof value === 'string');
}

// Exact key parity and shape parity across local dictionaries.
const enKeys = keys(logEn);
check('local EN dictionary is non-empty', enKeys.length > 50);
eq(keys(logRu), enKeys, 'local RU has exactly the EN keys');
eq(keys(logKk), enKeys, 'local KK has exactly the EN keys');
for (const locale of ['en', 'ru', 'kk'] as const) {
  const dict = LOG_DICTIONARIES[locale] as Record<string, Message>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const message = dict[key];
    const pluralEn = typeof logEn[key as LogMessageKey] === 'object';
    if ((typeof message === 'object') !== pluralEn) problems.push(`${key}: shape differs`);
    for (const text of allStrings(message)) {
      if (!text.trim()) problems.push(`${key}: empty`);
      if (/[<>]/.test(text)) problems.push(`${key}: HTML/angle bracket`);
    }
    if (typeof message === 'object') {
      for (const text of Object.values(message)) {
        if (typeof text === 'string' && !text.includes('{count}')) {
          problems.push(`${key}: plural form missing {count}`);
        }
      }
    }
  }
  check(`${locale} local messages are non-empty plain text with matching shapes`, problems.length === 0, problems.join('; '));
}
for (const locale of ['ru', 'kk'] as const) {
  const dict = LOG_DICTIONARIES[locale] as Record<string, Message>;
  const problems: string[] = [];
  for (const key of enKeys) {
    const expected = [...new Set(allStrings(logEn[key as LogMessageKey]).flatMap(placeholders))].sort();
    const actual = [...new Set(allStrings(dict[key]).flatMap(placeholders))].sort();
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      problems.push(`${key}: [${actual.join(',')}] vs [${expected.join(',')}]`);
    }
  }
  check(`${locale} local placeholders match EN`, problems.length === 0, problems.join('; '));
}

// Fallback: active locale -> EN -> key, and injected partial dictionary.
eq(translateLog('ru', 'log.titleMissing' as LogMessageKey), 'log.titleMissing', 'missing local key falls back to key');
eq(
  translateLog('ru', 'log.row', { row: '7' }, {}),
  logEn['log.row'].replace('{row}', '7'),
  'missing RU entry falls back to EN',
);
eq(
  translateLog('kk', 'log.row', { row: '7' }, { 'log.row': 'Қатар {row}' }),
  'Қатар 7',
  'injected dictionary overrides active locale',
);
eq(
  translateLog('xx' as Locale, 'log.row', { row: '7' }),
  'Row 7',
  'unsupported locale falls back to EN',
);
eq(translateLog('en', 'log.countDuplicate', { count: 1 }), '1 duplicate', 'EN plural one');
eq(translateLog('en', 'log.countDuplicate', { count: 3 }), '3 duplicates', 'EN plural other');
check(
  'RU plural picks few/many',
  translateLog('ru', 'log.countDuplicate', { count: 2 }) === '2 дубликата' &&
    translateLog('ru', 'log.countDuplicate', { count: 5 }) === '5 дубликатов',
);

// Known fixed categories localize for presentation; raw/unknown values stay untouched.
check(
  'known event types localize in RU and KK',
  localizeEventType('port_scan', 'ru') === 'Сканирование портов' &&
    localizeEventType('port_scan', 'kk') === 'Портты сканерлеу' &&
    localizeEventType('port_scan', 'en') === 'Port scan',
);
eq(localizeEventType('FutureRawType', 'ru'), 'FutureRawType', 'unknown event type stays raw');
eq(localizeEventType('lateral_movement', 'ru'), 'Горизонтальное перемещение', 'RU lateral movement matches room label');
eq(localizeEventType('defacement', 'ru'), 'Дефейс', 'RU defacement matches room label');
eq(translateLog('ru', 'log.sensor', { sensor: 'win_evtx' }), 'Сенсор: win_evtx', 'RU sensor label matches room term');
eq(translateLog('kk', 'log.sensor', { sensor: 'win_evtx' }), 'Сенсор: win_evtx', 'KK sensor label matches room term');

// Severity labels use Room's terminology while known severity meanings stay unchanged.
eq(translateLog('ru', 'log.breakdownSeverity'), 'Уникальные записи по серьёзности', 'RU severity breakdown label');
eq(translateLog('ru', 'log.severityAll'), 'Все уровни серьёзности источника', 'RU all-severity filter label');
eq(
  localizeSeverityBasis('Syslog log level warning · not an attack severity', 'ru'),
  'Уровень журнала syslog warning · не серьёзность атаки',
  'RU syslog basis uses severity term',
);
eq(localizeIssueMessage('Severity must be text.', 'ru'), 'Серьёзность должна быть текстом.', 'RU severity issue term');
eq(translateLog('kk', 'log.breakdownSeverity'), 'Ауырлық бойынша бірегей жазбалар', 'KK severity breakdown label');
eq(translateLog('kk', 'log.severityAll'), 'Дереккөздің барлық ауырлықтары', 'KK all-severity filter label');
eq(
  localizeSeverityBasis('Syslog log level warning · not an attack severity', 'kk'),
  'Syslog журнал деңгейі warning · шабуыл ауырлығы емес',
  'KK syslog basis uses severity term',
);
eq(localizeIssueMessage('Severity must be text.', 'kk'), 'Ауырлық мәтін болуы керек.', 'KK severity issue term');
eq(localizeSeverity('critical', 'ru'), 'Критическая', 'known severity localizes');
eq(localizeSeverity('high', 'ru'), 'Высокая', 'known high severity meaning kept');
eq(localizeSeverity('low', 'kk'), 'Төмен', 'known low severity meaning kept');
eq(localizeSeverity('custom-severity', 'ru'), 'custom-severity', 'unknown severity stays raw');

// Pagination range wording stays grammatical for counts ending in 1 and 21.
eq(
  translateLog('ru', 'log.showingMatching', { start: 1, end: 1, matching: 1, total: 4 }),
  'Показано 1–1; совпадений: 1 (всего 4)',
  'RU matching range grammar for 1',
);
eq(
  translateLog('ru', 'log.showingMatching', { start: 1, end: 21, matching: 21, total: 25 }),
  'Показано 1–21; совпадений: 21 (всего 25)',
  'RU matching range grammar for 21',
);
eq(localizeTypeBasis('Contract event type · source-reported', 'ru'), logRu['log.typeBasisContract'], 'type basis localizes');
eq(
  localizeSeverityBasis('Suricata alert level 7 · source-reported', 'ru'),
  'Уровень оповещения Suricata 7 · по данным источника',
  'dynamic Suricata level keeps raw level number',
);
eq(
  localizeSeverityBasis('Syslog log level warning · not an attack severity', 'kk'),
  'Syslog журнал деңгейі warning · шабуыл ауырлығы емес',
  'dynamic syslog level keeps raw source level',
);
eq(
  localizeTypeBasis('Future parser wording', 'ru'),
  'Future parser wording',
  'unknown parser basis stays raw',
);
eq(
  localizeSkippedReason('Non-alert Suricata record (flow/context ignored)', 'ru'),
  logRu['log.skippedSuricataNonAlert'],
  'known skipped reason localizes',
);
eq(localizeIssueMessage('Malformed JSON line.', 'kk'), logKk['log.issueMalformedJsonLine'], 'known issue localizes');
eq(localizeIssueMessage('Future issue text.', 'ru'), 'Future issue text.', 'unknown issue stays raw');

const csvFailure = {
  ok: false as const,
  code: 'unsupported' as const,
  message: 'CSV is not supported. Nothing was imported.',
  guidance:
    'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog.',
};
eq(
  localizeFailure(csvFailure, 'ru').message,
  logRu['log.failureCsv'],
  'fixed parser failure localizes',
);
eq(
  localizeFailure(csvFailure, 'kk').guidance,
  logKk['log.guidanceFormats'],
  'fixed failure guidance localizes',
);
eq(
  localizeFailure(
    {
      ok: false,
      code: 'line_too_long',
      message: 'Line 42 is longer than the 16,384-character limit. Nothing was imported.',
    },
    'ru',
  ).message,
  'Строка 42 длиннее ограничения в 16 384 символа. Ничего не импортировано.',
  'dynamic line failure keeps raw line number',
);
eq(
  localizeFailure(
    { ok: false, code: 'oversize', message: 'The file is larger than the 2 MiB limit. Nothing was imported.' },
    'kk',
  ).message,
  'Файл 2 МиБ шегінен үлкен. Ештеңе импортталмаған.',
  'oversize failure localizes from code',
);
eq(
  localizeFailure(
    { ok: false, code: 'read_failed', message: 'The file could not be read. Nothing was imported.' },
    'ru',
  ).message,
  'Не удалось прочитать файл. Ничего не импортировано.',
  'read failure localizes from code',
);
eq(
  localizeFailure({ ok: false, code: 'unsupported', message: 'Future failure.' }, 'ru').message,
  'Future failure.',
  'unknown failure message stays raw',
);

// Privacy, provenance and limits remain explicit in every locale.
for (const locale of ['en', 'ru', 'kk'] as const) {
  const dict = LOG_DICTIONARIES[locale] as Record<string, Message>;
  const limits = String(dict['log.guideLimits']);
  const exportCopy = String(dict['log.exportCopy']);
  check(`${locale} limits keep exact sizes and no-storage/no-egress wording`, limits.includes('2 МиБ') || limits.includes('2 MiB'), `${locale} guide limits size`);
  check(`${locale} limits mention RFC 5737 sample and no storage`, limits.includes('RFC 5737') && /(storage|хранилище|жадқа)/.test(limits));
  check(`${locale} export copy says counts-only and no raw records`, /(JSON)/.test(exportCopy) && /(raw records|исходных записей|шикі жазбалар)/i.test(exportCopy));
}

// Imported record data, aggregate counts and export schema/filename do not change with locale.
const parsed = parseImportBytes(new TextEncoder().encode(SYNTHETIC_SAMPLE), { format: 'normalized' });
if (!parsed.ok) throw new Error('synthetic fixture failed to parse');
const before = createRedactedSummaryExport(parsed, 'synthetic_sample');
const beforeRaw = JSON.stringify(parsed);
setLocale('ru');
const after = createRedactedSummaryExport(parsed, 'synthetic_sample');
setLocale('kk');
const afterRaw = JSON.stringify(parsed);
check('parsed records stay byte-identical across locale changes', beforeRaw === afterRaw);
eq(before?.filename, REDACTED_SUMMARY_FILENAME, 'export filename stays fixed');
eq(after?.filename, before?.filename, 'export filename unchanged across locales');
eq(after?.content, before?.content, 'export content/schema unchanged across locales');
check('parsed record raw values stay unchanged', parsed.records[0].ts === '2026-11-10T09:14:22.481Z' && parsed.records[0].type === 'port_scan' && parsed.records[0].severity === 'low');
eq(afterRaw, beforeRaw, 'parser output unchanged by locale');

// Fake DOM for mount-level state-preservation checks.
type Listener = (event: unknown) => void;
class FakeElement {
  tagName: string;
  className = '';
  id = '';
  value = '';
  type = '';
  accept = '';
  disabled = false;
  hidden = false;
  tabIndex = 0;
  scrollLeft = 0;
  files: unknown = null;
  style: Record<string, string> = {};
  attributes = new Map<string, string>();
  children: Array<FakeElement | { textContent: string; parent: FakeElement | null }> = [];
  parent: FakeElement | { textContent: string; parent: FakeElement | null } | null = null;
  listeners = new Map<string, Listener[]>();
  private text: string | null = null;
  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }
  get textContent(): string {
    if (this.text !== null) return this.text;
    return this.children.map((child) => child.textContent).join('');
  }
  set textContent(value: string) {
    this.text = String(value);
    this.children = [];
  }
  get options(): FakeElement[] {
    return this.children.filter(
      (child): child is FakeElement => child instanceof FakeElement && child.tagName === 'OPTION',
    );
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, String(value));
    if (name === 'id') this.id = String(value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  append(...nodes: Array<FakeElement | string | { textContent: string }>): void {
    this.text = null;
    for (const node of nodes) {
      if (typeof node === 'string') {
        this.children.push({ textContent: node, parent: this });
      } else if (node instanceof FakeElement) {
        node.parent = this;
        this.children.push(node);
      } else {
        const textNode = { textContent: node.textContent, parent: this as FakeElement };
        this.children.push(textNode);
      }
    }
  }
  replaceChildren(...nodes: Array<FakeElement | string | { textContent: string }>): void {
    for (const child of this.children) {
      if (child instanceof FakeElement) child.parent = null;
    }
    this.children = [];
    this.text = null;
    this.append(...nodes);
  }
  remove(): void {
    if (!this.parent) return;
    const parent = this.parent;
    if (parent instanceof FakeElement) {
      const index = parent.children.indexOf(this);
      if (index >= 0) parent.children.splice(index, 1);
    }
    this.parent = null;
  }
  addEventListener(type: string, listener: Listener, options?: { signal?: AbortSignal }): void {
    const list = this.listeners.get(type) ?? [];
    list.push(listener);
    this.listeners.set(type, list);
    if (options?.signal) {
      options.signal.addEventListener('abort', () => {
        const current = this.listeners.get(type) ?? [];
        const index = current.indexOf(listener);
        if (index >= 0) current.splice(index, 1);
      });
    }
  }
  emit(type: string): void {
    const event = { type, target: this, currentTarget: this, preventDefault() {} };
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener(event);
  }
  focus(): void {
    fakeDocument.activeElement = this;
  }
}
const fakeDocument = {
  documentElement: { lang: '' },
  activeElement: null as FakeElement | null,
  createElement(tag: string): FakeElement {
    return new FakeElement(tag);
  },
  createTextNode(text: string): { textContent: string } {
    return { textContent: text };
  },
};
(globalThis as unknown as { document: unknown }).document = fakeDocument;
(globalThis as unknown as { window: unknown }).window = {
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  setTimeout: globalThis.setTimeout.bind(globalThis),
  clearTimeout: globalThis.clearTimeout.bind(globalThis),
  scrollX: 0,
  scrollY: 0,
  scrollTo() {},
};

function findAll(node: FakeElement, className: string): FakeElement[] {
  const found: FakeElement[] = [];
  for (const child of node.children) {
    if (!(child instanceof FakeElement)) continue;
    if (child.className.split(/\s+/).includes(className)) found.push(child);
    found.push(...findAll(child, className));
  }
  return found;
}
function findOne(node: FakeElement, className: string): FakeElement {
  const found = findAll(node, className)[0];
  if (!found) throw new Error(`missing ${className}`);
  return found;
}

initI18n({ locale: 'en', document: fakeDocument as never, storage: null });
const host = new FakeElement('div');
const cleanup = mountLogImport(host as unknown as HTMLElement, { getAssets: () => [] });
const root = host.children[0] as FakeElement;
const sampleBtn = findOne(root, 'ts-import-actions').children.find(
  (child): child is FakeElement => child instanceof FakeElement && child.tagName === 'BUTTON',
)!;
eq(sampleBtn.textContent, 'Load synthetic sample (demo)', 'EN sample button');
sampleBtn.emit('click');
const results = findOne(root, 'ts-import-results');
const tbody = findOne(root, 'ts-import-table').children.find(
  (child): child is FakeElement => child instanceof FakeElement && child.tagName === 'TBODY',
)!;
eq(tbody.children.length, 4, 'synthetic sample renders four unique records');
check('results become visible after load', !results.hidden);
check('summary status is localized EN', findOne(root, 'ts-import-status').textContent.includes('Review ready: 4 records'));

const severitySelect = findOne(root, 'ts-import-filters').children.find(
  (child): child is FakeElement => child instanceof FakeElement && child.className === 'ts-import-filter',
)!.children.find((child): child is FakeElement => child instanceof FakeElement && child.tagName === 'SELECT')!;
severitySelect.value = 'low';
severitySelect.emit('change');
eq(tbody.children.length, 1, 'severity filter keeps only low record');
const formatSelect = findOne(root, 'ts-import-format-field').children.find(
  (child): child is FakeElement => child instanceof FakeElement && child.tagName === 'SELECT',
)!;
formatSelect.value = 'suricata';

setLocale('ru');
eq(fakeDocument.documentElement.lang, 'ru', 'locale switch updates document.lang');
eq(findOne(root, 'ts-import-title').textContent, 'Импорт журналов', 'RU title renders on same mount');
eq(results.hidden, false, 'results stay visible after locale change');
eq(tbody.children.length, 1, 'filtered result rows survive locale change');
eq(severitySelect.value, 'low', 'active severity filter survives locale change');
eq(formatSelect.value, 'suricata', 'selected format value survives locale change');
check('RU status localizes without losing result', findOne(root, 'ts-import-status').textContent.includes('Просмотр готов'));
check('RU severity breakdown control uses Room terminology', findOne(root, 'ts-import-breakdown-label').textContent === 'Уникальные записи по серьёзности');
check('RU severity filter all-option uses Room terminology', severitySelect.options[0].textContent === 'Все уровни серьёзности источника');
check('row presentation localizes while raw timestamp stays', tbody.textContent.includes('2026-11-10T09:14:22.481Z') && tbody.textContent.includes('Сканирование портов') && tbody.textContent.includes('Сенсор: '));
check('row raw timestamp and row number preserved', tbody.textContent.includes('Строка 1') && tbody.textContent.includes('2026-11-10T09:14:22.481Z'));

setLocale('kk');
eq(findOne(root, 'ts-import-title').textContent, 'Журналдарды импорттау', 'KK title renders on same mount');
eq(tbody.children.length, 1, 'state survives KK locale switch');
eq(severitySelect.value, 'low', 'filter value survives KK switch');
check('KK status localizes', findOne(root, 'ts-import-status').textContent.includes('Қарау дайын'));

const resetBtn = findOne(root, 'ts-import-secondary-actions').children.find(
  (child): child is FakeElement => child instanceof FakeElement && child.tagName === 'BUTTON',
)!;
eq(resetBtn.textContent, 'Нәтижелерді тастау', 'KK discard button');
resetBtn.emit('click');
check('discard clears results in KK', results.hidden && findOne(root, 'ts-import-status').textContent.includes('Нәтижелер тасталды'));

cleanup();
check('cleanup removes root from host', host.children.length === 0);
setLocale('en');
check('setLocale after cleanup does not throw', getLocale() === 'en');
check('active locale remains readable after cleanup', logT('log.row', { row: '1' }) === 'Row 1');

if (failures > 0) throw new Error(`${failures} log import localization check(s) failed`);
console.log('logImportLocalization: ok');
