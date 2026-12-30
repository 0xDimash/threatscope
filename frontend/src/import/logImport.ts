import type { Asset } from '../types/contract';
import {
  formatNumber,
  getLocale,
  initI18n,
  subscribeLocale,
  translate,
  type MessageKey,
  type MessageParams,
} from '../i18n';
import { COMPACT_QUERY } from '../ui/compact';
import { ALL_FILTERS, filterRecords, recordLinkStatus, type LinkStatus, type RecordFilters } from './filters';
import { SYNTHETIC_SAMPLE } from './fixtures';
import {
  localizeEventType,
  localizeFailure,
  localizeIssueMessage,
  localizeSeverity,
  localizeSeverityBasis,
  localizeSkippedReason,
  localizeTypeBasis,
  logT,
  translateLog,
  type LogMessageKey,
} from './logUiMessages';
import { pageRecords } from './paging';
import { MAX_FILE_BYTES, parseImportBytes } from './parse';
import { REDACTED_SUMMARY_FILENAME, createRedactedSummaryExport } from './redactedSummary';
import {
  EVENT_TYPES,
  FORMATS,
  FORMAT_LABELS,
  type AssetMatch,
  type EventType,
  type FormatChoice,
  type ImportFailure,
  type ImportFormatId,
  type ImportResult,
  type ImportSuccess,
  type ImportedRecord,
  type MatchBasis,
} from './types';

export interface LogImportOptions {
  getAssets?: () => readonly Asset[];
}

const MAX_ISSUES_SHOWN = 100;

const GUIDE_FORMATS: ReadonlyArray<{ title: string; bodyKey: LogMessageKey }> = [
  { title: FORMAT_LABELS.normalized, bodyKey: 'log.guideNormalized' },
  { title: FORMAT_LABELS.suricata, bodyKey: 'log.guideSuricata' },
  { title: FORMAT_LABELS.zeek, bodyKey: 'log.guideZeek' },
  { title: FORMAT_LABELS.syslog, bodyKey: 'log.guideSyslog' },
];

const BASIS_KEYS: Record<MatchBasis, LogMessageKey> = {
  id: 'log.basisId',
  ip: 'log.basisIp',
  interface: 'log.basisInterface',
  name: 'log.basisName',
};

const SEVERITY_ORDER: readonly ImportedRecord['severity'][] = ['critical', 'high', 'medium', 'low', 'info'];
const LINK_ORDER: readonly LinkStatus[] = ['matched', 'ambiguous', 'unmapped'];
const LINK_KEYS: Record<LinkStatus, LogMessageKey> = {
  matched: 'log.matchMatched',
  ambiguous: 'log.matchAmbiguous',
  unmapped: 'log.matchUnmapped',
};

export interface FacetCount<T extends string> {
  key: T;
  count: number;
}

/** Counts for the review summary; derived only from the unique imported records shown. */
export function countBySeverity(
  records: readonly ImportedRecord[],
): Array<FacetCount<ImportedRecord['severity']>> {
  const counts = new Map<ImportedRecord['severity'], number>();
  for (const record of records) counts.set(record.severity, (counts.get(record.severity) ?? 0) + 1);
  return SEVERITY_ORDER.filter((severity) => counts.has(severity)).map((severity) => ({
    key: severity,
    count: counts.get(severity) ?? 0,
  }));
}

export function countByType(records: readonly ImportedRecord[]): Array<FacetCount<EventType>> {
  const counts = new Map<EventType, number>();
  for (const record of records) counts.set(record.type, (counts.get(record.type) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || EVENT_TYPES.indexOf(a.key) - EVENT_TYPES.indexOf(b.key));
}

export function countByLinkStatus(records: readonly ImportedRecord[]): Array<FacetCount<LinkStatus>> {
  const counts = new Map<LinkStatus, number>();
  for (const record of records) {
    const status = recordLinkStatus(record);
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  return LINK_ORDER.filter((status) => counts.has(status)).map((status) => ({
    key: status,
    count: counts.get(status) ?? 0,
  }));
}

export interface SharedRowContext {
  typeBasis: string | null;
  severityBasis: string | null;
  assetDetail: string | null;
}

function singleValue<T>(values: readonly T[]): T | null {
  if (values.length === 0) return null;
  const first = values[0];
  return values.every((value) => value === first) ? first : null;
}

/** Basis copy that is identical across the shown rows is stated once above the table. */
export function sharedRowContext(
  records: readonly ImportedRecord[],
  locale = getLocale(),
): SharedRowContext {
  const typeBases = [...new Set(records.map((record) => record.typeBasis))];
  const severityBases = [...new Set(records.map((record) => record.severityBasis))];
  const typeBasis = singleValue(typeBases);
  const severityBasis = singleValue(severityBases);

  const matches = records.flatMap((record) => [record.src, record.dst]);
  const allUnmapped = matches.length > 0 && matches.every((match) => match.status === 'unmapped');
  const reasons = matches
    .filter((match) => match.status === 'unmapped')
    .map((match) => (match.status === 'unmapped' ? match.reason : null));
  const reason = allUnmapped ? singleValue(reasons) : null;
  const assetDetail =
    reason === null
      ? null
      : translateLog(locale, reason === 'not-stated' ? 'log.noAddress' : 'log.noExactMatch');

  return {
    typeBasis: typeBasis === null ? null : localizeTypeBasis(typeBasis, locale),
    severityBasis: severityBasis === null ? null : localizeSeverityBasis(severityBasis, locale),
    assetDetail,
  };
}

let mountCounter = 0;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fillSelect(select: HTMLSelectElement, options: ReadonlyArray<readonly [string, string]>, value: string): void {
  select.replaceChildren(
    ...options.map(([optionValue, label]) => {
      const option = document.createElement('option');
      option.value = optionValue;
      option.textContent = label;
      return option;
    }),
  );
  select.value = value;
}

function selectedFormat(value: string): FormatChoice {
  return value === 'normalized' || value === 'suricata' || value === 'zeek' || value === 'syslog'
    ? value
    : 'auto';
}

const tr = (key: MessageKey, params?: MessageParams): string =>
  translate(getLocale(), key, params);
const lt = (key: LogMessageKey, params?: MessageParams): string =>
  logT(key, params, getLocale());

function formatOptions(): ReadonlyArray<readonly [string, string]> {
  return [
    ['auto', tr('logs.autoDetect')],
    ['normalized', FORMAT_LABELS.normalized],
    ['suricata', FORMAT_LABELS.suricata],
    ['zeek', FORMAT_LABELS.zeek],
    ['syslog', FORMAT_LABELS.syslog],
  ];
}

function severityOptions(): ReadonlyArray<readonly [RecordFilters['severity'], string]> {
  return [
    ['all', lt('log.severityAll')],
    ['critical', localizeSeverity('critical')],
    ['high', localizeSeverity('high')],
    ['medium', localizeSeverity('medium')],
    ['low', localizeSeverity('low')],
    ['info', localizeSeverity('info')],
  ];
}

function matchOptions(): ReadonlyArray<readonly [RecordFilters['match'], string]> {
  return [
    ['all', lt('log.matchAll')],
    ['matched', lt('log.matchMatched')],
    ['ambiguous', lt('log.matchAmbiguous')],
    ['unmapped', lt('log.matchUnmapped')],
  ];
}

function assetCell(match: AssetMatch, locale = getLocale(), hideDetail = false): HTMLElement {
  const wrap = el('div', 'ts-asset');
  if (match.status === 'matched') {
    const basis = match.bases.map((item) => translateLog(locale, BASIS_KEYS[item])).join(' + ');
    wrap.append(
      el('span', 'ts-asset-name', match.name),
      el('span', 'ts-import-sub', translateLog(locale, 'log.matchedBy', { basis })),
    );
  } else if (match.status === 'ambiguous') {
    wrap.append(
      el('span', 'ts-asset-state is-ambiguous', translateLog(locale, 'log.ambiguous', { count: match.count })),
      el('span', 'ts-import-sub', translateLog(locale, 'log.candidates', { list: match.candidates.join(', ') })),
    );
  } else {
    const notStated = match.reason === 'not-stated';
    wrap.append(
      el(
        'span',
        'ts-asset-state is-unmapped',
        translateLog(locale, notStated ? 'log.notStated' : 'log.unmapped'),
      ),
    );
    if (!hideDetail) {
      wrap.append(
        el(
          'span',
          'ts-import-sub',
          translateLog(locale, notStated ? 'log.noAddress' : 'log.noExactMatch'),
        ),
      );
    }
  }
  return wrap;
}

function recordRow(
  record: ImportedRecord,
  locale = getLocale(),
  shared: SharedRowContext = { typeBasis: null, severityBasis: null, assetDetail: null },
): HTMLTableRowElement {
  const rowTr = el('tr');
  const cell = (label: string, ...children: Array<Node | string>): HTMLTableCellElement => {
    const td = el('td');
    td.setAttribute('data-label', label);
    td.append(...children);
    rowTr.append(td);
    return td;
  };

  const recordMeta = el('div', 'ts-row-meta');
  recordMeta.append(
    el('span', 'ts-row-num', translateLog(locale, 'log.row', { row: String(record.row) })),
    el('span', 'ts-format-tag', FORMAT_LABELS[record.format]),
    el('span', 'ts-import-sub', translateLog(locale, 'log.sensor', { sensor: record.sensor })),
  );
  cell(translate(locale, 'logs.record'), recordMeta);

  cell(translate(locale, 'logs.timeUtc'), el('span', 'ts-time', record.ts));

  const typeWrap = el('div');
  typeWrap.append(el('span', 'ts-type', localizeEventType(record.type, locale)));
  if (shared.typeBasis === null) {
    typeWrap.append(el('span', 'ts-import-sub', localizeTypeBasis(record.typeBasis, locale)));
  }
  cell(translate(locale, 'logs.eventType'), typeWrap);

  const severityWrap = el('div');
  severityWrap.append(
    el('span', `ts-sev is-${record.severity}`, localizeSeverity(record.severity, locale)),
  );
  if (shared.severityBasis === null) {
    severityWrap.append(
      el('span', 'ts-import-sub', localizeSeverityBasis(record.severityBasis, locale)),
    );
  }
  if (record.logLevel) {
    severityWrap.append(
      el('span', 'ts-import-sub', translateLog(locale, 'log.logLevel', { level: record.logLevel })),
    );
  }
  cell(translate(locale, 'logs.severitySource'), severityWrap);

  cell(translate(locale, 'logs.sourceAsset'), assetCell(record.src, locale, shared.assetDetail !== null));
  cell(
    translate(locale, 'logs.destinationAsset'),
    assetCell(record.dst, locale, shared.assetDetail !== null),
  );
  return rowTr;
}

type StatusState =
  | { kind: 'initial' }
  | { kind: 'busy'; key: 'logs.reading' | 'logs.loadingSample' }
  | { kind: 'failure'; failure: ImportFailure }
  | { kind: 'success'; result: ImportSuccess }
  | { kind: 'exported' }
  | { kind: 'discarded'; cancelled: boolean };

export function mountLogImport(host: HTMLElement, options: LogImportOptions = {}): () => void {
  // Foundation init is idempotent: reads the stored UI locale on first Logs mount and keeps the
  // in-memory locale stable if the shell already initialized it.
  initI18n();

  mountCounter += 1;
  const uid = `ts-import-${mountCounter}`;

  const listenerController = new AbortController();
  const signal = listenerController.signal;
  const compactQuery = window.matchMedia(COMPACT_QUERY);

  let revealFrame = 0;
  let revealToken = 0;

  const state = {
    result: null as ImportSuccess | null,
    failure: null as ImportFailure | null,
    sourceKind: null as 'file' | 'synthetic' | null,
    inventoryEmpty: false,
    busy: false,
    filters: { ...ALL_FILTERS } as RecordFilters,
    page: 1,
    readRun: 0,
    activeReader: null as FileReader | null,
    pendingDownloadUrl: null as string | null,
    pendingRevokeTimer: null as number | null,
    status: { kind: 'initial' } as StatusState,
    disposed: false,
  };

  const root = el('section', 'ts-import');
  const visibleTitleId = `${uid}-title`;
  root.setAttribute('aria-labelledby', visibleTitleId);

  const header = el('header', 'ts-import-head');
  const headTop = el('div', 'ts-import-headrow');
  const headText = el('div', 'ts-import-headtext');
  const title = el('h1', 'ts-import-title');
  title.id = visibleTitleId;
  const lede = el('p', 'ts-import-lede');
  headText.append(title, lede);

  const steps = el('ol', 'ts-import-steps');
  const stepItems: Array<{ id: string; item: HTMLLIElement; label: HTMLSpanElement }> = [];
  const STEP_KEYS: ReadonlyArray<readonly [string, LogMessageKey]> = [
    ['source', 'log.stepSource'],
    ['review', 'log.stepReview'],
    ['export', 'log.stepExport'],
  ];
  STEP_KEYS.forEach(([id], index) => {
    const item = el('li', 'ts-import-step');
    item.setAttribute('data-step', id);
    const label = el('span', 'ts-import-step-label');
    item.append(el('span', 'ts-import-step-num', String(index + 1)), label);
    stepItems.push({ id, item, label });
    steps.append(item);
  });

  headTop.append(headText, steps);
  header.append(headTop);
  root.setAttribute('data-stage', 'source');

  const layout = el('div', 'ts-import-layout');

  const sourceCard = el('section', 'ts-import-card');

  const hintId = `${uid}-hint`;
  const fileField = el('label', 'ts-import-field ts-import-file-field');
  const fileLabel = el('span', 'ts-import-field-label');
  const fileInput = el('input', 'ts-import-fileinput');
  fileInput.type = 'file';
  fileInput.accept = '.json,.jsonl,.ndjson,.log,.txt,application/json,text/plain';
  fileInput.setAttribute('aria-describedby', hintId);
  fileField.append(fileLabel, fileInput);
  const fileHint = el('p', 'ts-import-hint');
  fileHint.id = hintId;

  const actionRow = el('div', 'ts-import-actions');
  const formatField = el('label', 'ts-import-field ts-import-format-field');
  const formatLabel = el('span', 'ts-import-field-label');
  const formatSelect = el('select', 'ts-import-select');
  formatField.append(formatLabel, formatSelect);
  const sampleBtn = el('button', 'ts-import-btn ts-import-btn-sample');
  sampleBtn.type = 'button';
  actionRow.append(formatField, sampleBtn);

  const statusEl = el('p', 'ts-import-status');
  statusEl.id = `${uid}-status`;
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');
  statusEl.setAttribute('aria-atomic', 'true');

  const cancelBtn = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-cancel');
  cancelBtn.type = 'button';
  cancelBtn.hidden = true;

  sourceCard.append(fileField, fileHint, actionRow, statusEl, cancelBtn);

  const guide = el('details', 'ts-import-guide');
  // Desk opens its existing privacy/format reference on initial desktop entry only.
  // Switching layouts in Settings leaves the user's current disclosure state intact.
  if (document.documentElement?.dataset?.design === 'desk' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(min-width: 951px)').matches) guide.open = true;
  const guideSummary = el('summary');
  guide.append(guideSummary);
  const guideBody = el('div', 'ts-import-guide-body');
  guide.append(guideBody);

  layout.append(sourceCard, guide);

  const resultsEl = el('section', 'ts-import-results');
  resultsEl.hidden = true;
  const resultHead = el('div', 'ts-import-result-head');
  const resultTitleWrap = el('div', 'ts-import-result-titlewrap');
  const provenanceEl = el('div', 'ts-import-provenance');
  const resultTitle = el('h2', 'ts-import-result-title');
  resultTitle.tabIndex = -1;
  const resultActions = el('div', 'ts-import-secondary-actions');
  const resetBtn = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-reset');
  resetBtn.type = 'button';
  resultActions.append(resetBtn);
  resultActions.hidden = true;
  resultTitleWrap.append(resultTitle, provenanceEl, resultActions);
  resultHead.append(resultTitleWrap);
  const scopeNote = el('p', 'ts-import-scope');

  const errorEl = el('div', 'ts-import-error');
  errorEl.hidden = true;
  errorEl.setAttribute('role', 'region');
  const errorTitle = el('h3');
  const errorMessageEl = el('p', '');
  const errorGuidanceEl = el('p', 'ts-import-error-guidance');
  errorEl.append(errorTitle, errorMessageEl, errorGuidanceEl);

  const successEl = el('div', 'ts-import-success');
  successEl.hidden = true;
  const statsEl = el('section', 'ts-import-stats');
  const summaryEl = el('dl', 'ts-import-summary');
  const breakdownEl = el('div', 'ts-import-breakdown');
  breakdownEl.hidden = true;
  statsEl.append(summaryEl, breakdownEl);

  const exportSection = el('section', 'ts-import-export');
  exportSection.hidden = true;
  const exportTitleId = `${uid}-export-title`;
  exportSection.setAttribute('aria-labelledby', exportTitleId);
  const exportTitle = el('h3', 'ts-import-export-title');
  exportTitle.id = exportTitleId;
  const exportCopy = el('p', 'ts-import-export-copy');
  const exportActions = el('div', 'ts-import-export-actions');
  const exportBtn = el('button', 'ts-import-btn ts-import-export-btn');
  exportBtn.type = 'button';
  exportBtn.disabled = true;
  const exportHint = el('p', 'ts-import-hint');
  exportActions.append(exportBtn, exportHint);
  exportSection.append(exportTitle, exportCopy, exportActions);

  const notesEl = el('div', 'ts-import-notes');
  notesEl.hidden = true;

  const issuesSection = el('section', 'ts-import-issues');
  issuesSection.hidden = true;
  const issuesTitle = el('h3');
  const issueList = el('ul', 'ts-import-issue-list');
  issuesSection.append(issuesTitle, issueList);

  const filtersBar = el('div', 'ts-import-filters');
  filtersBar.hidden = true;
  filtersBar.setAttribute('role', 'group');
  const makeFilter = (): {
    label: HTMLLabelElement;
    caption: HTMLSpanElement;
    select: HTMLSelectElement;
  } => {
    const label = el('label', 'ts-import-filter');
    const caption = el('span', 'ts-import-filter-label');
    const select = el('select', 'ts-import-select');
    label.append(caption, select);
    return { label, caption, select };
  };
  const severityFilterField = makeFilter();
  const severityFilter = severityFilterField.select;
  const typeFilterField = makeFilter();
  const typeFilter = typeFilterField.select;
  const formatFilterField = makeFilter();
  const formatFilter = formatFilterField.select;
  const matchFilterField = makeFilter();
  const matchFilter = matchFilterField.select;
  const filterCountEl = el('span', 'ts-import-filter-meta', '');
  const clearFiltersBtn = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-clear');
  clearFiltersBtn.type = 'button';
  clearFiltersBtn.hidden = true;
  filtersBar.append(
    severityFilterField.label,
    typeFilterField.label,
    formatFilterField.label,
    matchFilterField.label,
    filterCountEl,
    clearFiltersBtn,
  );

  const sharedEl = el('p', 'ts-import-shared');
  sharedEl.hidden = true;

  const tableWrap = el('div', 'ts-import-tablewrap');
  tableWrap.tabIndex = compactQuery.matches ? -1 : 0;
  tableWrap.setAttribute('role', 'region');
  tableWrap.hidden = true;
  compactQuery.addEventListener('change', () => {
    tableWrap.tabIndex = compactQuery.matches ? -1 : 0;
  }, { signal });
  const table = el('table', 'ts-import-table');
  const caption = el('caption');
  const thead = el('thead');
  const headRow = el('tr');
  const headings: HTMLTableCellElement[] = [];
  for (let index = 0; index < 6; index += 1) {
    const th = el('th');
    th.scope = 'col';
    headings.push(th);
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = el('tbody');
  table.append(caption, thead, tbody);
  tableWrap.append(table);

  const emptyEl = el('div', 'ts-import-empty');
  emptyEl.hidden = true;
  const emptyTitle = el('h3', '');
  const emptyHint = el('p', '');
  const emptyClearBtn = el('button', 'ts-import-btn ts-import-btn-quiet');
  emptyClearBtn.type = 'button';
  emptyEl.append(emptyTitle, emptyHint, emptyClearBtn);

  const createPager = (side: 'top' | 'bottom', live: boolean) => {
    const wrap = el('div', `ts-import-more ts-import-pager ts-import-pager-${side}`);
    wrap.hidden = true;
    wrap.setAttribute('role', 'group');
    const note = el('span', 'ts-import-hint', '');
    if (live) {
      note.setAttribute('role', 'status');
      note.setAttribute('aria-live', 'polite');
      note.setAttribute('aria-atomic', 'true');
    }
    const prev = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-page-prev');
    prev.type = 'button';
    prev.disabled = true;
    const next = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-page-next');
    next.type = 'button';
    next.disabled = true;
    wrap.append(prev, note, next);
    return { side, wrap, note, prev, next };
  };
  const topPager = createPager('top', true);
  const bottomPager = createPager('bottom', false);
  const pagers = [topPager, bottomPager];

  successEl.append(statsEl, notesEl, issuesSection, filtersBar, topPager.wrap, sharedEl, tableWrap, emptyEl, bottomPager.wrap, exportSection);
  resultsEl.append(resultHead, scopeNote, errorEl, successEl);

  const foot = el('footer', 'ts-import-foot');

  root.append(header, layout, resultsEl, foot);
  host.append(root);

  function getAssetsSafe(): readonly Asset[] | null {
    if (!options.getAssets) return null;
    try {
      const assets = options.getAssets();
      return Array.isArray(assets) ? assets : null;
    } catch {
      return null;
    }
  }

  function abortActiveRead(): void {
    const reader = state.activeReader;
    state.activeReader = null;
    if (!reader) return;
    try {
      reader.abort();
    } catch {
      // Already finished or aborted.
    }
  }

  function cancelPendingDownload(): void {
    if (state.pendingRevokeTimer !== null) {
      window.clearTimeout(state.pendingRevokeTimer);
      state.pendingRevokeTimer = null;
    }
    const url = state.pendingDownloadUrl;
    state.pendingDownloadUrl = null;
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Already revoked.
      }
    }
  }

  function cancelPendingReveal(): void {
    revealToken += 1;
    if (revealFrame) {
      window.cancelAnimationFrame(revealFrame);
      revealFrame = 0;
    }
  }

  function revealResults(): void {
    cancelPendingReveal();
    if (typeof window.requestAnimationFrame !== 'function') return;
    const token = revealToken;
    revealFrame = window.requestAnimationFrame(() => {
      revealFrame = 0;
      if (
        token !== revealToken ||
        state.disposed ||
        state.failure !== null ||
        state.result === null ||
        resultsEl.hidden
      ) {
        return;
      }
      const reduceMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      resultTitle.focus({ preventScroll: true });
      if (typeof resultTitle.scrollIntoView === 'function') {
        resultTitle.scrollIntoView({
          behavior: reduceMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    });
  }

  function exportProvenance(): 'synthetic_sample' | 'local_import' | null {
    if (state.sourceKind === 'synthetic') return 'synthetic_sample';
    if (state.sourceKind === 'file') return 'local_import';
    return null;
  }

  function failureText(failure: ImportFailure): string {
    const localized = localizeFailure(failure, getLocale());
    return localized.guidance ? `${localized.message} ${localized.guidance}` : localized.message;
  }

  function renderStatus(): void {
    const status = state.status;
    let text: string;
    switch (status.kind) {
      case 'busy':
        text = tr(status.key);
        break;
      case 'failure':
        text = failureText(status.failure);
        break;
      case 'success':
        text = summaryLine(status.result);
        break;
      case 'exported':
        text = tr('logs.exportSaved');
        break;
      case 'discarded':
        text = tr(status.cancelled ? 'logs.cancelled' : 'logs.discarded');
        break;
      default:
        text = lt('log.idleStatus');
    }
    statusEl.textContent = text;
    cancelBtn.textContent = lt('log.cancelRead');
    statusEl.setAttribute('data-state', status.kind === 'initial' ? 'idle' : status.kind);
    const stage =
      status.kind === 'exported'
        ? 'export'
        : status.kind === 'success' || status.kind === 'failure'
          ? 'review'
          : 'source';
    root.setAttribute('data-stage', stage);
  }

  function downloadRedactedSummary(): void {
    if (state.disposed || state.busy) return;
    const result = state.result;
    const provenance = exportProvenance();
    if (!result || !provenance) return;
    const payload = createRedactedSummaryExport(result, provenance);
    if (!payload) {
      exportSection.hidden = true;
      exportBtn.disabled = true;
      return;
    }
    cancelPendingDownload();
    const url = URL.createObjectURL(new Blob([payload.content], { type: 'application/json' }));
    state.pendingDownloadUrl = url;
    const anchor = el('a');
    anchor.href = url;
    anchor.download = payload.filename;
    anchor.rel = 'noopener';
    anchor.hidden = true;
    root.append(anchor);
    anchor.click();
    anchor.remove();
    state.status = { kind: 'exported' };
    renderStatus();
    state.pendingRevokeTimer = window.setTimeout(() => {
      state.pendingRevokeTimer = null;
      cancelPendingDownload();
    }, 1000);
  }

  function updateControls(): void {
    const hasEvidence = state.busy || state.result !== null || state.failure !== null;
    resetBtn.disabled = !hasEvidence;
    resultActions.hidden = !hasEvidence;
    cancelBtn.hidden = !state.busy;
    sampleBtn.disabled = state.busy;
    formatSelect.disabled = state.busy;
  }

  function syncFilterControls(): void {
    severityFilter.value = state.filters.severity;
    if ([...typeFilter.options].some((option) => option.value === state.filters.type)) {
      typeFilter.value = state.filters.type;
    } else {
      typeFilter.value = 'all';
      state.filters.type = 'all';
    }
    if ([...formatFilter.options].some((option) => option.value === state.filters.format)) {
      formatFilter.value = state.filters.format;
    } else {
      formatFilter.value = 'all';
      state.filters.format = 'all';
    }
    matchFilter.value = state.filters.match;
    const active =
      state.filters.severity !== 'all' ||
      state.filters.type !== 'all' ||
      state.filters.format !== 'all' ||
      state.filters.match !== 'all';
    clearFiltersBtn.hidden = !active;
  }

  function clearFilters(): void {
    state.filters = { ...ALL_FILTERS };
    state.page = 1;
    syncFilterControls();
    renderRecordTable();
  }

  function clearFiltersFromButton(event: Event): void {
    const trigger = event.currentTarget as HTMLButtonElement;
    const hadFocus = document.activeElement === trigger;
    clearFilters();
    if (hadFocus) severityFilter.focus({ preventScroll: true });
  }

  function clearSuccessDom(): void {
    cancelPendingReveal();
    cancelPendingDownload();
    exportSection.hidden = true;
    exportBtn.disabled = true;
    provenanceEl.replaceChildren();
    summaryEl.replaceChildren();
    breakdownEl.replaceChildren();
    breakdownEl.hidden = true;
    notesEl.replaceChildren();
    notesEl.hidden = true;
    issuesSection.hidden = true;
    issueList.replaceChildren();
    filtersBar.hidden = true;
    typeFilter.replaceChildren();
    formatFilter.replaceChildren();
    filterCountEl.textContent = '';
    clearFiltersBtn.hidden = true;
    sharedEl.hidden = true;
    sharedEl.textContent = '';
    tbody.replaceChildren();
    tableWrap.hidden = true;
    emptyEl.hidden = true;
    emptyTitle.textContent = '';
    emptyHint.textContent = '';
    emptyClearBtn.hidden = true;
    for (const pager of pagers) {
      pager.wrap.hidden = true;
      pager.note.textContent = '';
      pager.prev.disabled = true;
      pager.next.disabled = true;
    }
  }

  function renderRecordTable(): void {
    const result = state.result;
    if (!result) return;
    const locale = getLocale();
    if (result.records.length === 0) {
      tbody.replaceChildren();
      filtersBar.hidden = true;
      tableWrap.hidden = true;
      for (const pager of pagers) {
        pager.wrap.hidden = true;
        pager.note.textContent = '';
        pager.prev.disabled = true;
        pager.next.disabled = true;
      }
      emptyEl.hidden = false;
      emptyTitle.textContent = translate(locale, 'logs.emptyNoRecords');
      emptyHint.textContent =
        result.invalid > 0 || result.skipped > 0
          ? translate(locale, 'logs.emptyNoImport')
          : translateLog(locale, 'log.emptyNoImportPlain');
      emptyClearBtn.hidden = true;
      filterCountEl.textContent = '';
      sharedEl.hidden = true;
      sharedEl.textContent = '';
      return;
    }

    const filtered = filterRecords(result.records, state.filters);
    tbody.replaceChildren();

    if (filtered.length === 0) {
      state.page = 1;
      filtersBar.hidden = false;
      tableWrap.hidden = true;
      for (const pager of pagers) {
        pager.wrap.hidden = true;
        pager.note.textContent = '';
        pager.prev.disabled = true;
        pager.next.disabled = true;
      }
      emptyEl.hidden = false;
      emptyTitle.textContent = translate(locale, 'logs.emptyNoMatch');
      emptyHint.textContent = translate(locale, 'logs.emptyNoMatchHint');
      emptyClearBtn.hidden = false;
      syncFilterControls();
      filterCountEl.textContent = translateLog(locale, 'log.showingZero', {
        total: result.records.length,
      });
      clearFiltersBtn.hidden = true;
      sharedEl.hidden = true;
      sharedEl.textContent = '';
      return;
    }

    const slice = pageRecords(filtered, state.page);
    state.page = slice.page;

    filtersBar.hidden = false;
    emptyEl.hidden = true;
    tableWrap.hidden = false;
    const shared = sharedRowContext(filtered, locale);
    const sharedItems = [shared.typeBasis, shared.severityBasis, shared.assetDetail].filter(
      (item): item is string => item !== null,
    );
    sharedEl.hidden = sharedItems.length === 0;
    sharedEl.textContent =
      sharedItems.length === 0
        ? ''
        : translateLog(locale, 'log.sharedContext', { items: sharedItems.join(' · ') });
    for (const record of slice.items) tbody.append(recordRow(record, locale, shared));

    syncFilterControls();
    const range =
      filtered.length === result.records.length
        ? translate(locale, 'logs.showingRange', {
            start: slice.start,
            end: slice.end,
            total: result.records.length,
          })
        : translateLog(locale, 'log.showingMatching', {
            start: slice.start,
            end: slice.end,
            matching: filtered.length,
            total: result.records.length,
          });
    filterCountEl.textContent = range;

    const multiPage = slice.pageCount > 1;
    const pageStatus = translate(locale, 'logs.pageStatus', {
      page: slice.page,
      pages: slice.pageCount,
      range,
    });
    for (const pager of pagers) {
      pager.wrap.hidden = !multiPage;
      if (multiPage) {
        pager.prev.disabled = slice.page <= 1;
        pager.next.disabled = slice.page >= slice.pageCount;
        pager.note.textContent = pageStatus;
      } else {
        pager.prev.disabled = true;
        pager.next.disabled = true;
        pager.note.textContent = '';
      }
    }
  }

  function movePage(delta: number, trigger: HTMLButtonElement, pager: (typeof pagers)[number]): void {
    const hadFocus = document.activeElement === trigger;
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const wrapLeft = tableWrap.scrollLeft;
    state.page += delta;
    renderRecordTable();
    if (window.scrollX !== scrollX || window.scrollY !== scrollY) {
      window.scrollTo(scrollX, scrollY);
    }
    if (tableWrap.scrollLeft !== wrapLeft) tableWrap.scrollLeft = wrapLeft;
    if (hadFocus && trigger.disabled) {
      const fallback = trigger === pager.prev ? pager.next : pager.prev;
      if (!fallback.disabled) fallback.focus({ preventScroll: true });
    }
  }

  function renderBreakdown(result: ImportSuccess): void {
    breakdownEl.replaceChildren();
    const records = result.records;
    if (records.length === 0) {
      breakdownEl.hidden = true;
      return;
    }
    breakdownEl.hidden = false;
    const locale = getLocale();

    const mix = el('div', 'ts-import-breakdown-block');
    mix.append(
      el('p', 'ts-import-breakdown-label', translateLog(locale, 'log.breakdownSeverity')),
    );
    const bar = el('div', 'ts-import-mix-bar');
    bar.setAttribute('aria-hidden', 'true');
    const legend = el('ul', 'ts-import-mix-legend');
    for (const { key, count } of countBySeverity(records)) {
      const segment = el('span', `ts-import-mix-seg is-${key}`);
      segment.style.flexGrow = String(count);
      bar.append(segment);
      const item = el('li', `ts-import-mix-item is-${key}`);
      item.append(
        el('span', 'ts-import-mix-label', localizeSeverity(key, locale)),
        el('span', 'ts-import-mix-count', formatNumber(count, locale)),
      );
      legend.append(item);
    }
    mix.append(bar, legend);

    const types = el('div', 'ts-import-breakdown-block');
    types.append(el('p', 'ts-import-breakdown-label', translateLog(locale, 'log.breakdownTypes')));
    const typeList = el('ul', 'ts-import-chip-list');
    for (const { key, count } of countByType(records)) {
      const item = el('li', 'ts-import-chip');
      item.append(
        el('span', '', localizeEventType(key, locale)),
        el('span', 'ts-import-chip-count', formatNumber(count, locale)),
      );
      typeList.append(item);
    }
    types.append(typeList);

    const links = el('div', 'ts-import-breakdown-block');
    links.append(el('p', 'ts-import-breakdown-label', translateLog(locale, 'log.breakdownLinks')));
    const linkList = el('ul', 'ts-import-chip-list');
    for (const { key, count } of countByLinkStatus(records)) {
      const item = el('li', `ts-import-chip is-${key}`);
      item.append(
        el('span', '', translateLog(locale, LINK_KEYS[key])),
        el('span', 'ts-import-chip-count', formatNumber(count, locale)),
      );
      linkList.append(item);
    }
    links.append(linkList);

    breakdownEl.append(mix, types, links);
  }

  function logIssueRow(row: number, locale = getLocale()): HTMLElement {
    return el(
      'span',
      'ts-import-issue-row',
      translateLog(locale, 'log.row', { row: String(row) }),
    );
  }

  function renderSuccess(result: ImportSuccess): void {
    const locale = getLocale();
    errorEl.hidden = true;
    errorMessageEl.textContent = '';
    errorGuidanceEl.textContent = '';
    errorGuidanceEl.hidden = true;
    provenanceEl.replaceChildren();

    const sourceLabel = translate(
      locale,
      state.sourceKind === 'synthetic' ? 'logs.sourceSynthetic' : 'logs.sourceImported',
    );
    const badge = el(
      'span',
      `ts-import-badge${state.sourceKind === 'synthetic' ? ' is-synthetic' : ''}`,
      sourceLabel,
    );
    const formats = (result.formats.length > 0 ? result.formats : [result.formatHint])
      .map((format) => FORMAT_LABELS[format])
      .join(' + ');
    provenanceEl.append(
      badge,
      el('span', '', translateLog(locale, 'log.formatLabel', { formats })),
    );

    summaryEl.replaceChildren();
    const stats: ReadonlyArray<readonly [string, number]> = [
      [translateLog(locale, 'log.statRecords'), result.totalRecords],
      [translateLog(locale, 'log.statUnique'), result.records.length],
      [translateLog(locale, 'log.statDuplicates'), result.duplicates],
      [translateLog(locale, 'log.statSkipped'), result.skipped],
      [translateLog(locale, 'log.statInvalid'), result.invalid],
    ];
    for (const [label, value] of stats) {
      const stat = el('div', 'ts-import-stat');
      stat.append(el('dt', '', label), el('dd', '', formatNumber(value, locale)));
      summaryEl.append(stat);
    }
    renderBreakdown(result);

    notesEl.replaceChildren();
    notesEl.hidden = true;
    if (result.skipped > 0) {
      const note = el('p', 'ts-import-note');
      const reasonText = result.skippedReasons
        .map((reason) => `${localizeSkippedReason(reason.message, locale)} (${formatNumber(reason.count, locale)})`)
        .join(' · ');
      note.append(
        el('strong', '', translateLog(locale, 'log.skippedPrefix', { count: result.skipped })),
        document.createTextNode(reasonText),
      );
      notesEl.append(note);
      notesEl.hidden = false;
    }
    if (state.inventoryEmpty) {
      notesEl.append(
        el('p', 'ts-import-note', translateLog(locale, 'log.inventoryEmpty')),
      );
      notesEl.hidden = false;
    }

    issuesSection.hidden = result.issues.length === 0;
    issueList.replaceChildren();
    if (result.issues.length > 0) {
      issuesTitle.textContent = `${translate(locale, 'logs.invalidRows')} (${formatNumber(result.invalid, locale)})`;
      const shown = result.issues.slice(0, MAX_ISSUES_SHOWN);
      for (const item of shown) {
        const li = el('li');
        li.append(
          logIssueRow(item.row, locale),
          el('span', '', localizeIssueMessage(item.message, locale)),
        );
        issueList.append(li);
      }
      if (result.issues.length > shown.length) {
        issueList.append(
          el(
            'li',
            'ts-import-issue-more',
            translateLog(locale, 'log.issuesMore', {
              shown: shown.length,
              total: result.issues.length,
            }),
          ),
        );
      }
    }

    const hasRecords = result.records.length > 0;
    filtersBar.hidden = !hasRecords;
    if (hasRecords) {
      const presentTypes = EVENT_TYPES.filter((type) => result.records.some((record) => record.type === type));
      fillSelect(
        typeFilter,
        [
          ['all', translateLog(locale, 'log.allEventTypes')] as const,
          ...presentTypes.map((type) => [type, localizeEventType(type, locale)] as const),
        ],
        state.filters.type,
      );
      const presentFormats = FORMATS.filter((format) => result.records.some((record) => record.format === format));
      fillSelect(
        formatFilter,
        [
          ['all', translateLog(locale, 'log.allFormats')] as const,
          ...presentFormats.map((format) => [format, FORMAT_LABELS[format]] as const),
        ],
        state.filters.format,
      );
    } else {
      typeFilter.replaceChildren();
      formatFilter.replaceChildren();
    }
    const exportAvailable = createRedactedSummaryExport(result, exportProvenance()) !== null;
    exportSection.hidden = !exportAvailable;
    exportBtn.disabled = !exportAvailable;
    renderRecordTable();
  }

  function renderResults(): void {
    const failure = state.failure;
    const result = state.result;
    resultsEl.hidden = failure === null && result === null;
    errorEl.hidden = failure === null;
    successEl.hidden = result === null;
    // Results carry their own no-detection caveat; the footer stays only on the source view.
    foot.hidden = failure !== null || result !== null;

    if (failure) {
      clearSuccessDom();
      const localized = localizeFailure(failure, getLocale());
      errorMessageEl.textContent = localized.message;
      if (localized.guidance) {
        errorGuidanceEl.hidden = false;
        errorGuidanceEl.textContent = localized.guidance;
      } else {
        errorGuidanceEl.hidden = true;
        errorGuidanceEl.textContent = '';
      }
      return;
    }
    if (result) renderSuccess(result);
    else clearSuccessDom();
  }

  function summaryLine(result: ImportSuccess): string {
    const locale = getLocale();
    const parts = [
      translate(locale, 'logs.recordsCount', { count: result.records.length }),
      translateLog(locale, 'log.countDuplicate', { count: result.duplicates }),
      translateLog(locale, 'log.countSkipped', { count: result.skipped }),
      translateLog(locale, 'log.countInvalid', { count: result.invalid }),
    ];
    return translateLog(locale, 'log.summaryReady', { parts: parts.join(', ') });
  }

  function finishFailure(run: number, failure: ImportFailure): void {
    if (run !== state.readRun || state.disposed) return;
    cancelPendingReveal();
    state.busy = false;
    state.result = null;
    state.failure = failure;
    state.sourceKind = null;
    state.inventoryEmpty = false;
    state.status = { kind: 'failure', failure };
    root.removeAttribute('aria-busy');
    renderResults();
    updateControls();
    renderStatus();
  }

  function applyBytes(run: number, bytes: Uint8Array, sourceKind: 'file' | 'synthetic', format: FormatChoice): void {
    if (run !== state.readRun || state.disposed) return;
    const assets = getAssetsSafe();
    let result: ImportResult;
    try {
      result = parseImportBytes(bytes, { format, assets: assets ?? [] });
    } catch {
      finishFailure(run, { ok: false, code: 'unsupported', message: 'The file could not be parsed. Nothing was imported.' });
      return;
    }
    if (run !== state.readRun || state.disposed) return;
    state.inventoryEmpty = assets === null || assets.length === 0;
    state.busy = false;
    root.removeAttribute('aria-busy');
    if (result.ok) {
      state.result = result;
      state.failure = null;
      state.sourceKind = sourceKind;
      state.filters = { ...ALL_FILTERS };
      state.page = 1;
      state.status = { kind: 'success', result };
    } else {
      cancelPendingReveal();
      state.result = null;
      state.failure = result;
      state.sourceKind = null;
      state.status = { kind: 'failure', failure: result };
    }
    renderResults();
    updateControls();
    renderStatus();
    if (result.ok) revealResults();
  }

  function startBusy(messageKey: 'logs.reading' | 'logs.loadingSample'): number {
    cancelPendingReveal();
    state.readRun += 1;
    const run = state.readRun;
    abortActiveRead();
    state.busy = true;
    state.result = null;
    state.failure = null;
    state.sourceKind = null;
    state.inventoryEmpty = false;
    state.filters = { ...ALL_FILTERS };
    state.page = 1;
    state.status = { kind: 'busy', key: messageKey };
    root.setAttribute('aria-busy', 'true');
    renderStatus();
    renderResults();
    updateControls();
    return run;
  }

  async function loadFile(file: File): Promise<void> {
    const run = startBusy('logs.reading');
    if (file.size > MAX_FILE_BYTES) {
      finishFailure(run, {
        ok: false,
        code: 'oversize',
        message: 'The file is larger than the 2 MiB limit. Nothing was imported.',
      });
      return;
    }

    let buffer: ArrayBuffer;
    try {
      const reader = new FileReader();
      state.activeReader = reader;
      buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        reader.onload = () => {
          if (reader.result instanceof ArrayBuffer) resolve(reader.result);
          else reject(new Error('read'));
        };
        reader.onerror = () => reject(new Error('read'));
        reader.onabort = () => reject(new Error('abort'));
        reader.readAsArrayBuffer(file);
      });
    } catch {
      if (run !== state.readRun || state.disposed) return;
      state.activeReader = null;
      finishFailure(run, {
        ok: false,
        code: 'read_failed',
        message: 'The file could not be read. Nothing was imported.',
      });
      return;
    }

    if (run !== state.readRun || state.disposed) return;
    state.activeReader = null;
    applyBytes(run, new Uint8Array(buffer), 'file', selectedFormat(formatSelect.value));
  }

  function loadSynthetic(): void {
    const run = startBusy('logs.loadingSample');
    applyBytes(run, new TextEncoder().encode(SYNTHETIC_SAMPLE), 'synthetic', 'normalized');
  }

  function discard(): void {
    cancelPendingReveal();
    cancelPendingDownload();
    const wasBusy = state.busy;
    state.readRun += 1;
    abortActiveRead();
    state.busy = false;
    state.result = null;
    state.failure = null;
    state.sourceKind = null;
    state.inventoryEmpty = false;
    state.filters = { ...ALL_FILTERS };
    state.page = 1;
    state.status = { kind: 'discarded', cancelled: wasBusy };
    root.removeAttribute('aria-busy');
    fileInput.value = '';
    renderResults();
    updateControls();
    renderStatus();
    fileInput.focus({ preventScroll: true });
  }

  function applyLocale(): void {
    if (state.disposed) return;
    title.textContent = tr('logs.title');
    lede.textContent = tr('logs.lede');
    sourceCard.setAttribute('aria-label', tr('logs.sourceFile'));
    fileLabel.textContent = tr('logs.sourceFile');
    fileInput.setAttribute('aria-label', tr('logs.sourceFile'));
    fileHint.textContent = lt('log.fileHint');
    formatLabel.textContent = tr('logs.inputFormat');
    fillSelect(formatSelect, formatOptions(), selectedFormat(formatSelect.value));
    sampleBtn.textContent = tr('logs.loadSample');
    resetBtn.textContent = tr('logs.discard');
    steps.setAttribute('aria-label', lt('log.stepsLabel'));
    STEP_KEYS.forEach(([, key], index) => {
      stepItems[index].label.textContent = lt(key);
    });
    guideSummary.textContent = tr('logs.guideSummary');
    guideBody.replaceChildren();
    for (const item of GUIDE_FORMATS) {
      const block = el('div', 'ts-import-guide-item');
      block.append(el('h3', '', item.title), el('p', '', logT(item.bodyKey)));
      guideBody.append(block);
    }
    guideBody.append(el('p', 'ts-import-guide-note', lt('log.guideLimits')));

    resultsEl.setAttribute('aria-label', lt('log.resultsLabel'));
    resultTitle.textContent = tr('logs.reviewTitle');
    scopeNote.textContent = tr('logs.scopeNote');
    errorEl.setAttribute('aria-label', lt('log.errorLabel'));
    errorTitle.textContent = tr('logs.errorTitle');
    statsEl.setAttribute('aria-label', lt('log.statsLabel'));
    summaryEl.setAttribute('aria-label', lt('log.countsLabel'));
    exportTitle.textContent = tr('logs.exportTitle');
    exportCopy.textContent = lt('log.exportCopy');
    exportBtn.textContent = tr('logs.exportButton');
    exportHint.textContent = lt('log.exportHint', { filename: REDACTED_SUMMARY_FILENAME });
    issuesTitle.textContent = tr('logs.invalidRows');
    filtersBar.setAttribute('aria-label', tr('logs.filterRecords'));
    severityFilterField.caption.textContent = tr('logs.sourceSeverity');
    typeFilterField.caption.textContent = tr('logs.eventType');
    formatFilterField.caption.textContent = tr('logs.sourceFormat');
    matchFilterField.caption.textContent = tr('logs.assetLink');
    fillSelect(severityFilter, severityOptions(), state.filters.severity);
    fillSelect(matchFilter, matchOptions(), state.filters.match);
    clearFiltersBtn.textContent = tr('logs.clearFilters');

    tableWrap.setAttribute('aria-label', lt('log.tableWrapLabel'));
    caption.textContent = lt('log.tableCaption');
    const headingKeys: readonly MessageKey[] = [
      'logs.record',
      'logs.timeUtc',
      'logs.eventType',
      'logs.severitySource',
      'logs.sourceAsset',
      'logs.destinationAsset',
    ];
    headingKeys.forEach((key, index) => {
      headings[index].textContent = tr(key);
    });

    emptyClearBtn.textContent = tr('logs.clearFilters');
    for (const pager of pagers) {
      const sideKey: LogMessageKey = pager.side === 'top' ? 'log.sideTop' : 'log.sideBottom';
      pager.wrap.setAttribute(
        'aria-label',
        lt(pager.side === 'top' ? 'log.paginationTop' : 'log.paginationBottom'),
      );
      pager.prev.textContent = tr('logs.previous');
      pager.next.textContent = tr('logs.next');
      pager.prev.setAttribute('aria-label', lt('log.previousPage', { side: lt(sideKey) }));
      pager.next.setAttribute('aria-label', lt('log.nextPage', { side: lt(sideKey) }));
    }
    foot.textContent = tr('logs.footer');

    renderResults();
    renderStatus();
    updateControls();
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
    // Clear the native input at once: the filename is sensitive and is never shown or kept.
    fileInput.value = '';
    if (file) void loadFile(file);
  }, { signal });
  sampleBtn.addEventListener('click', loadSynthetic, { signal });
  resetBtn.addEventListener('click', discard, { signal });
  cancelBtn.addEventListener('click', discard, { signal });
  exportBtn.addEventListener('click', downloadRedactedSummary, { signal });
  severityFilter.addEventListener('change', () => {
    state.filters.severity = severityFilter.value as RecordFilters['severity'];
    state.page = 1;
    renderRecordTable();
  }, { signal });
  typeFilter.addEventListener('change', () => {
    state.filters.type = typeFilter.value as RecordFilters['type'];
    state.page = 1;
    renderRecordTable();
  }, { signal });
  formatFilter.addEventListener('change', () => {
    state.filters.format = formatFilter.value as ImportFormatId | 'all';
    state.page = 1;
    renderRecordTable();
  }, { signal });
  matchFilter.addEventListener('change', () => {
    state.filters.match = matchFilter.value as RecordFilters['match'];
    state.page = 1;
    renderRecordTable();
  }, { signal });
  clearFiltersBtn.addEventListener('click', clearFiltersFromButton, { signal });
  emptyClearBtn.addEventListener('click', clearFiltersFromButton, { signal });
  for (const pager of pagers) {
    pager.prev.addEventListener('click', () => movePage(-1, pager.prev, pager), { signal });
    pager.next.addEventListener('click', () => movePage(1, pager.next, pager), { signal });
  }

  const unsubscribeLocale = subscribeLocale(() => applyLocale());
  applyLocale();

  return () => {
    if (state.disposed) return;
    state.disposed = true;
    cancelPendingReveal();
    unsubscribeLocale();
    listenerController.abort();
    cancelPendingDownload();
    state.readRun += 1;
    abortActiveRead();
    state.busy = false;
    state.result = null;
    state.failure = null;
    state.sourceKind = null;
    state.inventoryEmpty = false;
    state.filters = { ...ALL_FILTERS };
    state.page = 1;
    fileInput.value = '';
    clearSuccessDom();
    errorMessageEl.textContent = '';
    errorGuidanceEl.textContent = '';
    statusEl.textContent = '';
    root.replaceChildren();
    root.remove();
  };
}
