import type { Asset } from '../types/contract';
import { eventTypeLabel } from '../ui/assetInfo';
import { COMPACT_QUERY } from '../ui/compact';
import { ALL_FILTERS, filterRecords, recordLinkStatus, type LinkStatus, type RecordFilters } from './filters';
import { SYNTHETIC_SAMPLE } from './fixtures';
import { pageRecords } from './paging';
import { MAX_FILE_BYTES, MAX_LINE_CHARS, MAX_RECORDS, parseImportBytes } from './parse';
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

const GUIDE_FORMATS: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Normalized contract JSON',
    body: 'A JSON array, a single object, or JSON Lines (one object per line). Needs ts, type, severity, src and dst. Time zones are required; unknown types or severities are shown as Other / info.',
  },
  {
    title: 'Suricata eve.json',
    body: 'Only event_type "alert" records become rows. flow, dns, http and stats context is counted as skipped, never as a detection. Alert levels 1, 2 and 3 map to high, medium and low; every other level is shown as info, attributed to the source.',
  },
  {
    title: 'Zeek notice.log TSV',
    body: 'Classic #fields notice TSV only — conn/dns logs and Zeek JSON are not supported. Notice names use the same allowlisted rules as the local parser; unclassified notices show as Other / info.',
  },
  {
    title: 'Syslog RFC 5424',
    body: 'Version 1 header with a timestamp and explicit time zone. PRI is a log level, not an attack severity: records show as info / Other and message text is never displayed. RFC 3164 is rejected because it has no year or time zone.',
  },
];

const BASIS_LABELS: Record<MatchBasis, string> = {
  id: 'asset ID',
  ip: 'IP address',
  interface: 'interface IP',
  name: 'name / hostname',
};

const SEVERITY_OPTIONS: ReadonlyArray<readonly [RecordFilters['severity'], string]> = [
  ['all', 'All source severities'],
  ['critical', 'Critical'],
  ['high', 'High'],
  ['medium', 'Medium'],
  ['low', 'Low'],
  ['info', 'Info'],
];

const MATCH_OPTIONS: ReadonlyArray<readonly [RecordFilters['match'], string]> = [
  ['all', 'All asset links'],
  ['matched', 'Matched asset'],
  ['ambiguous', 'Ambiguous match'],
  ['unmapped', 'Unmapped / not stated'],
];

const SEVERITY_ORDER: readonly ImportedRecord['severity'][] = ['critical', 'high', 'medium', 'low', 'info'];
const LINK_ORDER: readonly LinkStatus[] = ['matched', 'ambiguous', 'unmapped'];
const LINK_LABELS: Record<LinkStatus, string> = {
  matched: 'Matched asset',
  ambiguous: 'Ambiguous match',
  unmapped: 'Unmapped / not stated',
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

function assetCell(match: AssetMatch): HTMLElement {
  const wrap = el('div', 'ts-asset');
  if (match.status === 'matched') {
    wrap.append(
      el('span', 'ts-asset-name', match.name),
      el('span', 'ts-import-sub', `Matched by ${match.bases.map((basis) => BASIS_LABELS[basis]).join(' + ')}`),
    );
  } else if (match.status === 'ambiguous') {
    wrap.append(
      el('span', 'ts-asset-state is-ambiguous', `Ambiguous (${match.count})`),
      el('span', 'ts-import-sub', `Candidates: ${match.candidates.join(', ')}`),
    );
  } else {
    const notStated = match.reason === 'not-stated';
    wrap.append(
      el('span', 'ts-asset-state is-unmapped', notStated ? 'Not stated' : 'Unmapped'),
      el('span', 'ts-import-sub', notStated ? 'No address in this record' : 'No exact local asset match'),
    );
  }
  return wrap;
}

function recordRow(record: ImportedRecord): HTMLTableRowElement {
  const tr = el('tr');
  const cell = (label: string, ...children: Array<Node | string>): HTMLTableCellElement => {
    const td = el('td');
    td.setAttribute('data-label', label);
    td.append(...children);
    tr.append(td);
    return td;
  };

  const recordMeta = el('div', 'ts-row-meta');
  recordMeta.append(
    el('span', 'ts-row-num', `Row ${record.row}`),
    el('span', 'ts-format-tag', FORMAT_LABELS[record.format]),
    el('span', 'ts-import-sub', `Sensor: ${record.sensor}`),
  );
  cell('Record', recordMeta);

  cell('Time (UTC)', el('span', 'ts-time', record.ts));

  const typeWrap = el('div');
  typeWrap.append(
    el('span', 'ts-type', eventTypeLabel(record.type)),
    el('span', 'ts-import-sub', record.typeBasis),
  );
  cell('Event type', typeWrap);

  const severityWrap = el('div');
  severityWrap.append(
    el('span', `ts-sev is-${record.severity}`, record.severity),
    el('span', 'ts-import-sub', record.severityBasis),
  );
  if (record.logLevel) severityWrap.append(el('span', 'ts-import-sub', `Log level: ${record.logLevel}`));
  cell('Source-reported severity', severityWrap);

  cell('Source asset', assetCell(record.src));
  cell('Destination asset', assetCell(record.dst));
  return tr;
}

export function mountLogImport(host: HTMLElement, options: LogImportOptions = {}): () => void {
  mountCounter += 1;
  const uid = `ts-import-${mountCounter}`;

  const listenerController = new AbortController();
  const signal = listenerController.signal;
  const compactQuery = window.matchMedia(COMPACT_QUERY);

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
    disposed: false,
  };

  const root = el('section', 'ts-import');
  const visibleTitleId = `${uid}-title`;
  root.setAttribute('aria-labelledby', visibleTitleId);

  const header = el('header', 'ts-import-head');
  const title = el('h1', 'ts-import-title', 'Import logs');
  title.id = visibleTitleId;
  header.append(
    title,
    el(
      'p',
      'ts-import-lede',
      'Inspect supported log exports locally. Files stay in this browser tab — nothing is uploaded, saved, or sent to the live scene, risk scores, or a backend.',
    ),
  );

  const layout = el('div', 'ts-import-layout');

  const sourceCard = el('section', 'ts-import-card');
  sourceCard.setAttribute('aria-label', 'Source file');
  const cardHead = el('div', 'ts-import-card-head');
  cardHead.append(
    el('h2', 'ts-import-card-title', 'Choose a source'),
    el('span', 'ts-import-badge', 'Local only'),
  );

  const hintId = `${uid}-hint`;
  const fileField = el('label', 'ts-import-field ts-import-file-field');
  const fileLabel = el('span', 'ts-import-field-label', 'Source file');
  const fileInput = el('input', 'ts-import-fileinput');
  fileInput.type = 'file';
  fileInput.accept = '.json,.jsonl,.ndjson,.log,.txt,application/json,text/plain';
  fileInput.setAttribute('aria-label', 'Source file');
  fileInput.setAttribute('aria-describedby', hintId);
  fileField.append(fileLabel, fileInput);
  const fileHint = el(
    'p',
    'ts-import-hint',
    `UTF-8 text only · up to ${MAX_FILE_BYTES / (1024 * 1024)} MiB, ${MAX_RECORDS.toLocaleString('en-US')} records and ${MAX_LINE_CHARS.toLocaleString('en-US')} characters per line. Filenames are not shown or kept.`,
  );
  fileHint.id = hintId;

  const actionRow = el('div', 'ts-import-actions');
  const formatField = el('label', 'ts-import-field ts-import-format-field');
  const formatLabel = el('span', 'ts-import-field-label', 'Input format');
  const formatSelect = el('select', 'ts-import-select');
  fillSelect(
    formatSelect,
    [
      ['auto', 'Auto-detect'],
      ['normalized', FORMAT_LABELS.normalized],
      ['suricata', FORMAT_LABELS.suricata],
      ['zeek', FORMAT_LABELS.zeek],
      ['syslog', FORMAT_LABELS.syslog],
    ],
    'auto',
  );
  formatField.append(formatLabel, formatSelect);
  const sampleBtn = el('button', 'ts-import-btn', 'Load synthetic sample (demo)');
  sampleBtn.type = 'button';
  actionRow.append(formatField, sampleBtn);

  const secondaryRow = el('div', 'ts-import-actions ts-import-secondary-actions');
  const resetBtn = el('button', 'ts-import-btn ts-import-btn-quiet', 'Discard results');
  resetBtn.type = 'button';
  const resetHint = el('span', 'ts-import-hint ts-import-reset-hint', 'Clears results and cancels an in-progress read.');
  secondaryRow.append(resetBtn, resetHint);

  const statusEl = el('p', 'ts-import-status');
  statusEl.id = `${uid}-status`;
  statusEl.setAttribute('role', 'status');
  statusEl.setAttribute('aria-live', 'polite');
  statusEl.setAttribute('aria-atomic', 'true');
  statusEl.textContent = 'Nothing imported yet. Files stay in memory until you discard them or leave this page.';

  sourceCard.append(cardHead, fileField, fileHint, actionRow, secondaryRow, statusEl);

  const guide = el('details', 'ts-import-guide');
  guide.append(el('summary', '', 'Supported formats, limits & privacy'));
  const guideBody = el('div', 'ts-import-guide-body');
  for (const item of GUIDE_FORMATS) {
    const block = el('div', 'ts-import-guide-item');
    block.append(el('h3', '', item.title), el('p', '', item.body));
    guideBody.append(block);
  }
  guideBody.append(
    el(
      'p',
      'ts-import-guide-note',
      `Limits: 2 MiB, 5,000 records and 16,384 characters per line. CSV is not supported. The sample button loads fictional RFC 5737 demo records. Message text, signatures, metadata and descriptions are never shown. Records are kept only in this tab, are not written to storage, and are cleared by Discard or when you leave this page.`,
    ),
  );
  guide.append(guideBody);

  layout.append(sourceCard, guide);

  const resultsEl = el('section', 'ts-import-results');
  resultsEl.hidden = true;
  resultsEl.setAttribute('aria-label', 'Import review');
  const resultHead = el('div', 'ts-import-result-head');
  const resultTitleWrap = el('div', 'ts-import-result-titlewrap');
  const provenanceEl = el('div', 'ts-import-provenance');
  resultTitleWrap.append(
    el('h2', 'ts-import-result-title', 'Local evidence review'),
    provenanceEl,
  );
  resultHead.append(resultTitleWrap);
  const scopeNote = el(
    'p',
    'ts-import-scope',
    'Reviewed in browser memory only. Nothing is ingested, no attack is confirmed, and the scene and risk scores are unchanged.',
  );

  const errorEl = el('div', 'ts-import-error');
  errorEl.hidden = true;
  errorEl.setAttribute('role', 'region');
  errorEl.setAttribute('aria-label', 'Import error');
  const errorMessageEl = el('p', '');
  const errorGuidanceEl = el('p', 'ts-import-error-guidance');
  errorEl.append(el('h3', '', 'Could not import this file'), errorMessageEl, errorGuidanceEl);

  const successEl = el('div', 'ts-import-success');
  successEl.hidden = true;
  const statsEl = el('section', 'ts-import-stats');
  statsEl.setAttribute('aria-label', 'Import summary');
  const summaryEl = el('dl', 'ts-import-summary');
  summaryEl.setAttribute('aria-label', 'Import counts');
  const breakdownEl = el('div', 'ts-import-breakdown');
  breakdownEl.hidden = true;
  statsEl.append(summaryEl, breakdownEl);

  const exportSection = el('section', 'ts-import-export');
  exportSection.hidden = true;
  const exportTitleId = `${uid}-export-title`;
  exportSection.setAttribute('aria-labelledby', exportTitleId);
  const exportTitle = el('h3', 'ts-import-export-title', 'Redacted aggregate summary');
  exportTitle.id = exportTitleId;
  const exportCopy = el(
    'p',
    'ts-import-export-copy',
    'Download a counts-only JSON summary with fixed categories and aggregate integers. Counts cover all unique imported records, regardless of current filters or page. It contains no raw records, hosts, IPs, asset names, filenames, paths or times. Counts are aggregated and may still be sensitive if shared; you choose where to share the file manually.',
  );
  const exportActions = el('div', 'ts-import-export-actions');
  const exportBtn = el('button', 'ts-import-btn ts-import-export-btn', 'Download redacted summary (JSON)');
  exportBtn.type = 'button';
  exportBtn.disabled = true;
  const exportHint = el(
    'p',
    'ts-import-hint',
    `Fixed filename: ${REDACTED_SUMMARY_FILENAME} · created locally in this tab.`,
  );
  exportActions.append(exportBtn, exportHint);
  exportSection.append(exportTitle, exportCopy, exportActions);

  const notesEl = el('div', 'ts-import-notes');
  notesEl.hidden = true;

  const issuesSection = el('section', 'ts-import-issues');
  issuesSection.hidden = true;
  const issuesTitle = el('h3', '', 'Invalid rows');
  const issueList = el('ul', 'ts-import-issue-list');
  issuesSection.append(issuesTitle, issueList);

  const filtersBar = el('div', 'ts-import-filters');
  filtersBar.hidden = true;
  filtersBar.setAttribute('role', 'group');
  filtersBar.setAttribute('aria-label', 'Filter records');
  const makeFilter = (labelText: string): { label: HTMLLabelElement; select: HTMLSelectElement } => {
    const label = el('label', 'ts-import-filter');
    const select = el('select', 'ts-import-select');
    label.append(el('span', 'ts-import-filter-label', labelText), select);
    return { label, select };
  };
  const severityFilterField = makeFilter('Source severity');
  const severityFilter = severityFilterField.select;
  fillSelect(severityFilter, SEVERITY_OPTIONS, 'all');
  const typeFilterField = makeFilter('Event type');
  const typeFilter = typeFilterField.select;
  fillSelect(typeFilter, [['all', 'All event types'], ...EVENT_TYPES.map((type) => [type, eventTypeLabel(type)] as const)], 'all');
  const formatFilterField = makeFilter('Source format');
  const formatFilter = formatFilterField.select;
  const matchFilterField = makeFilter('Asset link');
  const matchFilter = matchFilterField.select;
  fillSelect(matchFilter, MATCH_OPTIONS, 'all');
  const filterCountEl = el('span', 'ts-import-filter-meta', '');
  const clearFiltersBtn = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-clear', 'Clear filters');
  clearFiltersBtn.type = 'button';
  clearFiltersBtn.hidden = true;
  filtersBar.append(severityFilterField.label, typeFilterField.label, formatFilterField.label, matchFilterField.label, filterCountEl, clearFiltersBtn);

  const tableWrap = el('div', 'ts-import-tablewrap');
  tableWrap.tabIndex = compactQuery.matches ? -1 : 0;
  tableWrap.setAttribute('role', 'region');
  tableWrap.setAttribute('aria-label', 'Imported records with local asset links');
  tableWrap.hidden = true;
  compactQuery.addEventListener('change', () => {
    tableWrap.tabIndex = compactQuery.matches ? -1 : 0;
  }, { signal });
  const table = el('table', 'ts-import-table');
  const caption = el('caption', '', 'Unique imported records with local asset links');
  const thead = el('thead');
  const headRow = el('tr');
  for (const heading of [
    'Record',
    'Time (UTC)',
    'Event type',
    'Source-reported severity',
    'Source asset',
    'Destination asset',
  ]) {
    const th = el('th', '', heading);
    th.scope = 'col';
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
  const emptyClearBtn = el('button', 'ts-import-btn ts-import-btn-quiet', 'Clear filters');
  emptyClearBtn.type = 'button';
  emptyEl.append(emptyTitle, emptyHint, emptyClearBtn);

  const createPager = (label: string, side: 'top' | 'bottom', live: boolean) => {
    const wrap = el('div', `ts-import-more ts-import-pager ts-import-pager-${side}`);
    wrap.hidden = true;
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', label);
    const note = el('span', 'ts-import-hint', '');
    if (live) {
      note.setAttribute('role', 'status');
      note.setAttribute('aria-live', 'polite');
      note.setAttribute('aria-atomic', 'true');
    }
    const prev = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-page-prev', 'Previous');
    prev.type = 'button';
    prev.disabled = true;
    prev.setAttribute('aria-label', `Previous page (${side})`);
    const next = el('button', 'ts-import-btn ts-import-btn-quiet ts-import-page-next', 'Next');
    next.type = 'button';
    next.disabled = true;
    next.setAttribute('aria-label', `Next page (${side})`);
    wrap.append(prev, note, next);
    return { wrap, note, prev, next };
  };
  const topPager = createPager('Pagination top', 'top', true);
  const bottomPager = createPager('Pagination bottom', 'bottom', false);
  const pagers = [topPager, bottomPager];

  successEl.append(statsEl, notesEl, issuesSection, filtersBar, topPager.wrap, tableWrap, emptyEl, bottomPager.wrap, exportSection);
  resultsEl.append(resultHead, scopeNote, errorEl, successEl);

  const foot = el(
    'footer',
    'ts-import-foot',
    'Local evidence review only — not production ingest, not a confirmed detection, and no automatic intrusion or risk scoring. Imported records never enter the live scene or database.',
  );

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

  function exportProvenance(): 'synthetic_sample' | 'local_import' | null {
    if (state.sourceKind === 'synthetic') return 'synthetic_sample';
    if (state.sourceKind === 'file') return 'local_import';
    return null;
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
    statusEl.textContent =
      'Redacted aggregate summary prepared locally. Check your downloads folder; nothing was uploaded.';
    state.pendingRevokeTimer = window.setTimeout(() => {
      state.pendingRevokeTimer = null;
      cancelPendingDownload();
    }, 1000);
  }

  function updateControls(): void {
    resetBtn.disabled = !(state.busy || state.result !== null || state.failure !== null);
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
      emptyTitle.textContent = 'No unique records to review';
      emptyHint.textContent =
        result.invalid > 0 || result.skipped > 0
          ? 'Nothing was imported. Check the invalid and skipped details above.'
          : 'Nothing was imported from this file.';
      emptyClearBtn.hidden = true;
      filterCountEl.textContent = '';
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
      emptyTitle.textContent = 'No records match these filters';
      emptyHint.textContent = 'Adjust or clear the filters to see the unique records.';
      emptyClearBtn.hidden = false;
      syncFilterControls();
      filterCountEl.textContent = `Showing 0 of 0 matching (${result.records.length} total)`;
      clearFiltersBtn.hidden = true;
      return;
    }

    const slice = pageRecords(filtered, state.page);
    state.page = slice.page;

    filtersBar.hidden = false;
    emptyEl.hidden = true;
    tableWrap.hidden = false;
    for (const record of slice.items) tbody.append(recordRow(record));

    syncFilterControls();
    const range =
      filtered.length === result.records.length
        ? `Showing ${slice.start}–${slice.end} of ${result.records.length}`
        : `Showing ${slice.start}–${slice.end} of ${filtered.length} matching (${result.records.length} total)`;
    filterCountEl.textContent = range;

    const multiPage = slice.pageCount > 1;
    const pageStatus = `Page ${slice.page} of ${slice.pageCount} · ${range}`;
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

    const mix = el('div', 'ts-import-breakdown-block');
    mix.append(el('p', 'ts-import-breakdown-label', 'Unique records by severity'));
    const bar = el('div', 'ts-import-mix-bar');
    bar.setAttribute('aria-hidden', 'true');
    const legend = el('ul', 'ts-import-mix-legend');
    for (const { key, count } of countBySeverity(records)) {
      const segment = el('span', `ts-import-mix-seg is-${key}`);
      segment.style.flexGrow = String(count);
      bar.append(segment);
      const item = el('li', `ts-import-mix-item is-${key}`);
      item.append(
        el('span', 'ts-import-mix-label', key),
        el('span', 'ts-import-mix-count', String(count)),
      );
      legend.append(item);
    }
    mix.append(bar, legend);

    const types = el('div', 'ts-import-breakdown-block');
    types.append(el('p', 'ts-import-breakdown-label', 'Event types'));
    const typeList = el('ul', 'ts-import-chip-list');
    for (const { key, count } of countByType(records)) {
      const item = el('li', 'ts-import-chip');
      item.append(el('span', '', eventTypeLabel(key)), el('span', 'ts-import-chip-count', String(count)));
      typeList.append(item);
    }
    types.append(typeList);

    const links = el('div', 'ts-import-breakdown-block');
    links.append(el('p', 'ts-import-breakdown-label', 'Local asset links'));
    const linkList = el('ul', 'ts-import-chip-list');
    for (const { key, count } of countByLinkStatus(records)) {
      const item = el('li', `ts-import-chip is-${key}`);
      item.append(el('span', '', LINK_LABELS[key]), el('span', 'ts-import-chip-count', String(count)));
      linkList.append(item);
    }
    links.append(linkList);

    breakdownEl.append(mix, types, links);
  }

  function renderSuccess(result: ImportSuccess): void {
    errorEl.hidden = true;
    errorMessageEl.textContent = '';
    errorGuidanceEl.textContent = '';
    errorGuidanceEl.hidden = true;
    provenanceEl.replaceChildren();

    const sourceLabel = state.sourceKind === 'synthetic' ? 'Synthetic demo fixture' : 'Imported local file';
    const badge = el('span', `ts-import-badge${state.sourceKind === 'synthetic' ? ' is-synthetic' : ''}`, sourceLabel);
    const formats = (result.formats.length > 0 ? result.formats : [result.formatHint])
      .map((format) => FORMAT_LABELS[format])
      .join(' + ');
    provenanceEl.append(badge, el('span', '', `Format: ${formats}`));

    summaryEl.replaceChildren();
    const stats: ReadonlyArray<readonly [string, number]> = [
      ['Records', result.totalRecords],
      ['Unique records', result.records.length],
      ['Duplicates', result.duplicates],
      ['Skipped', result.skipped],
      ['Invalid', result.invalid],
    ];
    for (const [label, value] of stats) {
      const stat = el('div', 'ts-import-stat');
      stat.append(el('dt', '', label), el('dd', '', String(value)));
      summaryEl.append(stat);
    }
    renderBreakdown(result);

    notesEl.replaceChildren();
    notesEl.hidden = true;
    if (result.skipped > 0) {
      const note = el('p', 'ts-import-note');
      const reasonText = result.skippedReasons
        .map((reason) => `${reason.message} (${reason.count})`)
        .join(' · ');
      note.append(el('strong', '', `Skipped ${result.skipped}: `), document.createTextNode(reasonText));
      notesEl.append(note);
      notesEl.hidden = false;
    }
    if (state.inventoryEmpty) {
      notesEl.append(
        el(
          'p',
          'ts-import-note',
          'No local asset inventory was available, so every endpoint is shown as unmapped.',
        ),
      );
      notesEl.hidden = false;
    }

    issuesSection.hidden = result.issues.length === 0;
    issueList.replaceChildren();
    if (result.issues.length > 0) {
      issuesTitle.textContent = `Invalid rows (${result.invalid})`;
      const shown = result.issues.slice(0, MAX_ISSUES_SHOWN);
      for (const item of shown) {
        const li = el('li');
        li.append(logIssueRow(item.row), el('span', '', item.message));
        issueList.append(li);
      }
      if (result.issues.length > shown.length) {
        issueList.append(
          el(
            'li',
            'ts-import-issue-more',
            `Showing the first ${shown.length} of ${result.issues.length} invalid rows. The count above is complete.`,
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
        [['all', 'All event types'] as const, ...presentTypes.map((type) => [type, eventTypeLabel(type)] as const)],
        state.filters.type,
      );
      const presentFormats = FORMATS.filter((format) => result.records.some((record) => record.format === format));
      fillSelect(
        formatFilter,
        [['all', 'All formats'] as const, ...presentFormats.map((format) => [format, FORMAT_LABELS[format]] as const)],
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

  function logIssueRow(row: number): HTMLElement {
    return el('span', 'ts-import-issue-row', `Row ${row}`);
  }

  function renderResults(): void {
    const failure = state.failure;
    const result = state.result;
    resultsEl.hidden = failure === null && result === null;
    errorEl.hidden = failure === null;
    successEl.hidden = result === null;

    if (failure) {
      clearSuccessDom();
      errorMessageEl.textContent = failure.message;
      if (failure.guidance) {
        errorGuidanceEl.hidden = false;
        errorGuidanceEl.textContent = failure.guidance;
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
    const parts = [
      `${result.records.length} unique record${result.records.length === 1 ? '' : 's'}`,
      `${result.duplicates} duplicate${result.duplicates === 1 ? '' : 's'}`,
      `${result.skipped} skipped`,
      `${result.invalid} invalid`,
    ];
    return `Review ready: ${parts.join(', ')}. Nothing was ingested.`;
  }

  function finishFailure(run: number, failure: ImportFailure): void {
    if (run !== state.readRun || state.disposed) return;
    state.busy = false;
    state.result = null;
    state.failure = failure;
    state.sourceKind = null;
    state.inventoryEmpty = false;
    root.removeAttribute('aria-busy');
    statusEl.textContent = failure.guidance ? `${failure.message} ${failure.guidance}` : failure.message;
    renderResults();
    updateControls();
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
      statusEl.textContent = summaryLine(result);
    } else {
      state.result = null;
      state.failure = result;
      state.sourceKind = null;
      statusEl.textContent = result.guidance ? `${result.message} ${result.guidance}` : result.message;
    }
    renderResults();
    updateControls();
  }

  function startBusy(message: string): number {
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
    root.setAttribute('aria-busy', 'true');
    statusEl.textContent = message;
    renderResults();
    updateControls();
    return run;
  }

  async function loadFile(file: File): Promise<void> {
    const run = startBusy('Reading local file…');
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
    const run = startBusy('Loading synthetic demo fixture…');
    applyBytes(run, new TextEncoder().encode(SYNTHETIC_SAMPLE), 'synthetic', 'normalized');
  }

  function discard(): void {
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
    root.removeAttribute('aria-busy');
    fileInput.value = '';
    renderResults();
    updateControls();
    statusEl.textContent = wasBusy
      ? 'Read cancelled. Local evidence cleared.'
      : 'Results discarded. Local evidence cleared.';
    fileInput.focus({ preventScroll: true });
  }

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0] ? fileInput.files[0] : null;
    // Clear the native input at once: the filename is sensitive and is never shown or kept.
    fileInput.value = '';
    if (file) void loadFile(file);
  }, { signal });
  sampleBtn.addEventListener('click', loadSynthetic, { signal });
  resetBtn.addEventListener('click', discard, { signal });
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

  renderResults();
  updateControls();

  return () => {
    if (state.disposed) return;
    state.disposed = true;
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
