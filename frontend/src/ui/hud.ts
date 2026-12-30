import { getLocale, subscribeLocale } from '../i18n';
import type { Asset, RiskState, SecurityEvent, Severity } from '../types/contract';
import { MISSING, assetFields, assetTitle, dstLabel, indexAssets, severityBucket, type AssetIndex } from './assetInfo';
import type { Link } from './connectionState';
import { attachCardMinimise, attachEventsPanel, mountHideAll } from './panels';
import { button } from './dom';
import { eventBadge, type ExposureIndex } from './exposure';
import './networkMap.css';
import { addToDock, announceOpen, closeWhenOtherOpens } from './dock';
import {
  roomConnectionCopy,
  roomEmptyEventsText,
  roomEventTypeLabel,
  roomRiskStateLabel,
  roomSeverityLabel,
  roomStageLabel,
  roomT,
  roomTopTypesLabel,
  type RoomMessageKey,
} from './roomUiMessages';

export interface AggregateState {
  threat_level: 'low' | 'guarded' | 'elevated' | 'high' | 'severe';
  counts: { info: number; low: number; medium: number; high: number; critical: number };
  compromised_assets: number;
  kill_chain: Record<string, number>;
  top_types: Array<{ type: string; count: number }>;
}

export interface HudApi {
  addEvent(event: SecurityEvent): void;
  setState(state: AggregateState): void;
  selectAsset(id: string | null, risk?: RiskState | null, bound?: boolean | null, label?: string | null): void;
  updateRisk(assetId: string, risk: RiskState): void;
  /** Inventory used to name assets in the detail card and event rows. Safe to call with `[]`. */
  setInventory(assets: readonly Asset[] | null | undefined): void;
  /** CVE status of the checked devices, for the labels on event rows. */
  setExposure(exposure: ExposureIndex): void;
  /** Events on screen that pass the severity filter, newest first, and that filter. */
  shown(): { events: SecurityEvent[]; severities: ReadonlySet<Severity> };
  /** Asset whose detail card is open, or null. */
  selectedId(): string | null;
  /** Drop every event row (replay seek, live <-> replay switch). Counters are left to `setState`. */
  reset(): void;
  /** Clock used for the relative time on rows; null means wall time (live). Replay passes the playhead. */
  setClock(clock: (() => number) | null): void;
  /** Feed state for the status chip and the empty-list text. */
  setConnection(link: Link, connectedBefore: boolean): void;
  /** Override the empty-list text while a replay is selected; null restores the feed text. */
  setEmptyHint(hint: string | null): void;
  dispose(): void;
}

const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low', 'info'];

const FIELD_LABEL_KEYS: Record<string, RoomMessageKey> = {
  name: 'hud.field.name',
  kind: 'hud.field.kind',
  criticality: 'hud.field.criticality',
  district: 'hud.field.district',
  ip: 'hud.field.ip',
  model: 'hud.field.model',
  version: 'hud.field.version',
  tags: 'hud.field.tags',
};

const LEVEL_KEYS: Record<string, RoomMessageKey> = {
  low: 'hud.level.low',
  guarded: 'hud.level.guarded',
  elevated: 'hud.level.elevated',
  high: 'hud.level.high',
  severe: 'hud.level.severe',
};

function fieldLabel(label: string): string {
  const key = FIELD_LABEL_KEYS[label];
  return key ? roomT(key) : label;
}

function threatLevelLabel(level: string): string {
  const key = LEVEL_KEYS[level];
  return key ? roomT(key) : level;
}

function timeLabel(ts: string, now: number): string {
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return ts || MISSING;
    const diff = Math.max(0, (now - d.getTime()) / 1000);
    if (diff < 60) return roomT('hud.agoSeconds', { count: Math.floor(diff) });
    if (diff < 3600) return roomT('hud.agoMinutes', { count: Math.floor(diff / 60) });
    return d.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
  } catch {
    return ts || MISSING;
  }
}

export interface HudActions {
  investigate(event: SecurityEvent): void;
  openDevice(assetId: string): void;
  showOnMap(assetId: string): void;
  exportEvents(format: 'csv' | 'json'): Promise<void>;
}

const MAX_ROWS = 60;

export function createHud(host: HTMLElement, actions: HudActions): HudApi {
  // Top banner (compact on mobile)
  const banner = document.createElement('div');
  banner.className = 'hud-banner';
  banner.innerHTML = `
    <span class="hud-banner-level">—</span>
    <span class="hud-banner-counts"></span>
    <span class="hud-banner-kill"></span>
  `;
  // Connection chip: glyph + words + border style, so it never depends on colour.
  const chip = document.createElement('span');
  chip.className = 'hud-conn hud-conn-reconnecting';
  chip.setAttribute('role', 'status');
  const chipGlyph = document.createElement('span');
  chipGlyph.className = 'hud-conn-glyph';
  chipGlyph.setAttribute('aria-hidden', 'true');
  const chipLabel = document.createElement('span');
  chipLabel.className = 'hud-conn-label';
  chip.append(chipGlyph, chipLabel);
  banner.prepend(chip);
  host.appendChild(banner);
  // Field reserves the real banner height even when the attack-stage text wraps in a narrow
  // translated inspector layout. Other variants keep their existing canvas geometry.
  const publishBannerHeight = (): void => {
    if (banner.isConnected && banner.offsetHeight > 0) {
      document.documentElement.style.setProperty('--hud-banner-h', `${banner.offsetHeight}px`);
    }
  };
  const bannerObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(publishBannerHeight);
  bannerObserver?.observe(banner);
  publishBannerHeight();
  const levelEl = banner.querySelector<HTMLElement>('.hud-banner-level')!;
  let hasState = false;

  // Right panel
  const panel = document.createElement('aside');
  panel.className = 'hud-panel';
  panel.innerHTML = `
    <div class="hud-panel-head">
      <span class="hud-panel-title"><span class="hud-panel-title-label"></span> <span class="hud-panel-count"></span></span>
      <div class="hud-filters"></div>
    </div>
    <div class="hud-events"></div>
  `;
  const titleLabelEl = panel.querySelector<HTMLElement>('.hud-panel-title-label')!;
  const countEl = panel.querySelector<HTMLElement>('.hud-panel-count')!;
  host.appendChild(panel);

  const panelControls = attachEventsPanel(panel, panel.querySelector<HTMLElement>('.hud-panel-head')!);
  const stopHideAll = mountHideAll(host);

  const filtersEl = panel.querySelector<HTMLElement>('.hud-filters')!;
  const eventsEl = panel.querySelector<HTMLElement>('.hud-events')!;

  const exportBar = document.createElement('div');
  exportBar.className = 'hud-export';
  const exportLabel = document.createElement('span');
  exportBar.append(exportLabel);
  const exportButtons: Array<{ format: string; item: HTMLButtonElement }> = [];
  for (const format of ['csv', 'json'] as const) {
    const item = button('export-btn', format.toUpperCase(), () => {
      item.disabled = true;
      void actions.exportEvents(format).finally(() => (item.disabled = false));
    });
    exportButtons.push({ format: format.toUpperCase(), item });
    exportBar.append(item);
  }
  panel.append(exportBar);

  // Detail card
  let currentId: string | null = null;
  let shownId: string | null = null;
  let detailOpener: HTMLElement | null = null;
  const detail = document.createElement('div');
  detail.className = 'hud-detail';
  detail.hidden = true;
  host.appendChild(detail);

  // Mobile toggle for the event panel
  const toggle = document.createElement('button');
  toggle.className = 'hud-toggle';
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  const setEventsOpen = (open: boolean): void => {
    panel.classList.toggle('open', open);
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => {
    const open = !panel.classList.contains('open');
    setEventsOpen(open);
    if (open) announceOpen('events');
  });
  const stopDock = closeWhenOtherOpens('events', () => setEventsOpen(false));
  addToDock(host, toggle, 'events');

  // Filter state
  const activeFilters = new Set<Severity>(SEVERITIES);
  const filterButtons: HTMLButtonElement[] = [];
  for (const sev of SEVERITIES) {
    const btn = document.createElement('button');
    btn.className = 'hud-filter';
    btn.type = 'button';
    btn.dataset.sev = sev;
    btn.classList.add('active');
    btn.setAttribute('aria-pressed', 'true');
    btn.addEventListener('click', () => {
      if (activeFilters.has(sev)) {
        activeFilters.delete(sev);
        btn.classList.remove('active');
      } else {
        activeFilters.add(sev);
        btn.classList.add('active');
      }
      btn.setAttribute('aria-pressed', String(activeFilters.has(sev)));
      applyFilter();
    });
    filterButtons.push(btn);
    filtersEl.appendChild(btn);
  }

  const events: SecurityEvent[] = [];
  let clock: (() => number) | null = null;
  let inventory: AssetIndex = indexAssets([]);
  let exposure: ExposureIndex = new Map();
  /** The row the open card came from, so the card can offer to investigate it. */
  let openedEvent: SecurityEvent | null = null;
  let lastRisk: RiskState | null = null;
  let lastBound: boolean | null = null;
  let lastLabel: string | null = null;
  let link: Link = 'reconnecting';
  let connectedBefore = false;
  let lastState: AggregateState | null = null;
  let emptyHint: string | null = null;

  // Empty list: say why it is empty. A frozen feed must never read as "no attacks".
  const emptyEl = document.createElement('div');
  emptyEl.className = 'hud-empty';
  function resetFilters(): void {
    activeFilters.clear();
    SEVERITIES.forEach((sev) => activeFilters.add(sev));
    for (const btn of filterButtons) {
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');
    }
    applyFilter();
    eventsEl.querySelector<HTMLElement>('.hud-event:not([hidden])')?.focus({ preventScroll: true });
  }
  function paintEmpty(): void {
    const rows = eventsEl.querySelectorAll<HTMLElement>('.hud-event');
    const hasVisibleRows = [...rows].some((row) => !row.hidden);
    if (hasVisibleRows) {
      emptyEl.remove();
      return;
    }
    emptyEl.replaceChildren();
    const text = rows.length > 0
      ? roomT('hud.noMatchFilters')
      : emptyHint ?? roomEmptyEventsText(link);
    emptyEl.append(document.createTextNode(text));
    if (rows.length > 0) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'hud-empty-reset';
      reset.textContent = roomT('hud.showAllSeverities');
      reset.addEventListener('click', resetFilters);
      emptyEl.append(reset);
    }
    if (!emptyEl.isConnected) eventsEl.appendChild(emptyEl);
  }

  /** Header count: visible of total when filters hide rows, otherwise just the total. */
  function paintCount(): void {
    const visible = events.filter((ev) => activeFilters.has(severityBucket(ev.severity))).length;
    countEl.textContent = visible === events.length ? String(events.length) : `${visible}/${events.length}`;
    countEl.title = roomT('hud.shownTitle', { visible, total: events.length });
  }

  let selectedRow: HTMLElement | null = null;
  function markSelected(row: HTMLElement | null): void {
    if (selectedRow && selectedRow !== row) {
      selectedRow.classList.remove('is-selected');
      selectedRow.removeAttribute('aria-current');
    }
    selectedRow = row;
    if (row) {
      row.classList.add('is-selected');
      row.setAttribute('aria-current', 'true');
    }
  }

  function renderEvent(ev: SecurityEvent): HTMLElement {
    const row = document.createElement('button');
    row.className = `hud-event hud-sev-${severityBucket(ev.severity)}`;
    row.type = 'button';
    row.innerHTML = `
      <span class="hud-event-dot" aria-hidden="true"></span>
      <span class="hud-event-body">
        <span class="hud-event-type"></span>
        <span class="hud-event-meta">
          <span class="hud-event-asset"></span>
          <span class="hud-event-sep" aria-hidden="true">·</span>
          <span class="hud-event-sev"></span>
        </span>
      </span>
      <span class="hud-event-time"></span>
    `;
    const typeEl = row.querySelector<HTMLElement>('.hud-event-type')!;
    const assetEl = row.querySelector<HTMLElement>('.hud-event-asset')!;
    const sevEl = row.querySelector<HTMLElement>('.hud-event-sev')!;
    const timeEl = row.querySelector<HTMLElement>('.hud-event-time')!;
    typeEl.textContent = roomEventTypeLabel(ev.type);
    assetEl.textContent = dstLabel(ev.dst, inventory);
    sevEl.textContent = roomSeverityLabel(ev.severity);
    timeEl.textContent = timeLabel(ev.ts, clock ? clock() : Date.now());
    const date = new Date(ev.ts);
    if (!Number.isNaN(date.getTime())) row.title = date.toLocaleString(getLocale());
    row.setAttribute('aria-label', eventRowAria(ev, timeEl.textContent ?? ''));
    paintBadge(row, ev);
    row.addEventListener('click', () => {
      openedEvent = ev;
      markSelected(row);
      if (!ev.dst.asset_id) {
        actions.investigate(ev); // no device card to open for this one
      } else {
        host.dispatchEvent(new CustomEvent('hud:select', { detail: ev.dst.asset_id }));
      }
    });
    row.addEventListener('mouseenter', () => {
      if (ev.dst.asset_id) host.dispatchEvent(new CustomEvent('hud:hover', { detail: ev.dst.asset_id }));
    });
    row.addEventListener('mouseleave', () => {
      host.dispatchEvent(new CustomEvent('hud:hover', { detail: null }));
    });
    return row;
  }

  function paintBadge(row: HTMLElement, ev: SecurityEvent): void {
    row.querySelector('.hud-event-badge')?.remove();
    const badge = eventBadge(ev, exposure);
    if (!badge) return;
    const label = document.createElement('span');
    label.className = `hud-event-badge is-${badge.status}`;
    label.textContent = badge.text;
    row.querySelector('.hud-event-body')!.append(label);
  }

  function eventRowAria(ev: SecurityEvent, time: string): string {
    return `${roomEventTypeLabel(ev.type)} · ${dstLabel(ev.dst, inventory)} · ${roomSeverityLabel(ev.severity)} · ${time}`;
  }

  function detailRow(label: string, value: string | HTMLElement): HTMLElement {
    const row = document.createElement('div');
    row.className = 'hud-detail-row';
    const l = document.createElement('span');
    l.textContent = label;
    const v = document.createElement('span');
    if (typeof value === 'string') v.textContent = value;
    else v.appendChild(value);
    row.append(l, v);
    return row;
  }

  /** Built with textContent only: inventory strings come from data and must never reach innerHTML. */
  function renderDetail(id: string, risk: RiskState | null, bound: boolean | null, label: string | null = null): void {
    const head = document.createElement('div');
    head.className = 'hud-detail-head';
    const asset = inventory.get(id);
    // Unbound placed components and missing bindings use their human kind/name label, never a raw id.
    const heading = label?.trim() || assetTitle(asset, id);
    detail.setAttribute('role', 'region');
    detail.setAttribute('aria-label', roomT('hud.assetDetailsAria', { name: heading }));
    const headingWrap = document.createElement('div');
    headingWrap.className = 'hud-detail-heading';
    const kicker = document.createElement('span');
    kicker.className = 'hud-detail-kicker';
    kicker.textContent = roomT('hud.selectedAsset');
    const title = document.createElement('strong');
    title.textContent = heading;
    headingWrap.append(kicker, title);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'hud-detail-close';
    close.textContent = '×';
    close.setAttribute('aria-label', roomT('hud.closeAssetCard'));
    close.title = roomT('hud.closeAssetCard');
    close.addEventListener('click', () => {
      detail.hidden = true;
      currentId = null;
      shownId = null;
      openedEvent = null;
      markSelected(null);
      const opener = detailOpener;
      detailOpener = null;
      const target = opener && opener.isConnected && opener.getClientRects().length > 0 && !(opener as HTMLButtonElement).disabled
        ? opener
        : document.querySelector<HTMLElement>('#scene');
      target?.focus({ preventScroll: true });
    });
    head.append(headingWrap, close);
    const minimise = attachCardMinimise(detail, head);
    const syncMinimise = (): void => {
      const minimised = detail.classList.contains('is-minimised');
      const label = roomT(minimised ? 'hud.expandAssetCard' : 'hud.minimiseAssetCard');
      minimise.textContent = minimised ? '+' : '–';
      minimise.setAttribute('aria-label', label);
      minimise.title = label;
      minimise.setAttribute('aria-expanded', String(!minimised));
    };
    minimise.addEventListener('click', syncMinimise);
    syncMinimise();

    const body = document.createElement('div');
    body.className = 'hud-detail-body';
    for (const field of assetFields(asset)) {
      if (asset && field.label === 'name') continue; // already the card heading
      const rowLabel = fieldLabel(field.label);
      if (field.tags && field.tags.length) {
        const chips = document.createElement('span');
        chips.className = 'hud-tags';
        for (const tag of field.tags) {
          const chip = document.createElement('span');
          chip.className = 'hud-tag';
          chip.textContent = tag;
          chips.appendChild(chip);
        }
        body.appendChild(detailRow(rowLabel, chips));
      } else {
        body.appendChild(detailRow(rowLabel, field.value));
      }
    }
    const divider = document.createElement('div');
    divider.className = 'hud-detail-divider';
    body.appendChild(divider);
    if (bound === false) {
      // a placed device with no asset binding: say so instead of a misleading "no risk data"
      body.appendChild(detailRow(roomT('hud.row.asset'), roomT('hud.notBound')));
    } else if (risk) {
      if (risk.risk > 0) {
        body.appendChild(detailRow(roomT('hud.row.risk'), `${risk.risk.toFixed(1)} / 100`));
        body.appendChild(detailRow(roomT('hud.row.state'), roomRiskStateLabel(risk.state)));
      } else {
        body.appendChild(detailRow(roomT('hud.row.risk'), roomT('hud.scorePending')));
      }
      body.appendChild(detailRow(roomT('hud.row.events24h'), String(risk.events_24h)));
      body.appendChild(detailRow(roomT('hud.row.topTypes'), roomTopTypesLabel(risk.top_types)));
    } else {
      body.appendChild(detailRow(roomT('hud.noRiskData'), MISSING));
    }
    const event = openedEvent;
    const buttons = document.createElement('div');
    buttons.className = 'hud-detail-actions';
    if (event && event.dst.asset_id === id) {
      buttons.append(button('export-btn', roomT('hud.investigateEvent'), () => actions.investigate(event)));
    }
    if (inventory.has(id)) {
      buttons.append(
        button('export-btn', roomT('hud.detailsCves'), () => actions.openDevice(id)),
        button('export-btn', roomT('hud.showOnMap'), () => actions.showOnMap(id)),
      );
    }
    if (buttons.childElementCount) body.append(buttons);
    detail.replaceChildren(head, body);
  }

  function paintTimes(): void {
    const now = clock ? clock() : Date.now();
    eventsEl.querySelectorAll<HTMLElement>('.hud-event').forEach((row, i) => {
      const ev = events[i];
      const timeEl = row.querySelector<HTMLElement>('.hud-event-time');
      if (!ev || !timeEl) return;
      const label = timeLabel(ev.ts, now);
      if (timeEl.textContent !== label) timeEl.textContent = label;
      row.setAttribute('aria-label', eventRowAria(ev, label));
    });
  }

  function paintConnection(): void {
    const view = roomConnectionCopy(link, connectedBefore);
    chip.className = `hud-conn hud-conn-${link}`;
    chip.setAttribute('aria-label', `${view.label}. ${view.hint}`);
    chipGlyph.textContent = view.glyph;
    chipLabel.textContent = view.label;
    banner.dataset.link = link;
  }

  function paintState(state: AggregateState): void {
    lastState = state;
    hasState = true;
    const countsEl = banner.querySelector<HTMLElement>('.hud-banner-counts')!;
    const killEl = banner.querySelector<HTMLElement>('.hud-banner-kill')!;
    levelEl.textContent = roomT('hud.threat', { level: threatLevelLabel(state.threat_level) });
    levelEl.className = `hud-banner-level hud-level-${state.threat_level}`;
    const c = state.counts;
    countsEl.textContent = roomT('hud.countsLine', {
      info: c.info,
      low: c.low,
      medium: c.medium,
      high: c.high,
      critical: c.critical,
    });
    const kc = state.kill_chain;
    const stages = ['reconnaissance', 'initial_access', 'c2', 'exploitation', 'lateral_movement', 'impact'];
    const progressOf = (raw: number | undefined): number =>
      typeof raw === 'number' && Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
    killEl.replaceChildren(
      ...stages.map((stage) => {
        const progress = progressOf(kc[stage]);
        const percent = Math.round(progress * 100);
        const item = document.createElement('span');
        item.className = 'hud-kill';
        item.setAttribute('role', 'meter');
        item.setAttribute('aria-label', roomStageLabel(stage));
        item.setAttribute('aria-valuemin', '0');
        item.setAttribute('aria-valuemax', '100');
        item.setAttribute('aria-valuenow', String(percent));
        item.setAttribute('aria-valuetext', `${percent}%`);
        const meter = document.createElement('span');
        meter.className = 'hud-kill-meter';
        meter.setAttribute('aria-hidden', 'true');
        const fill = document.createElement('span');
        fill.className = 'hud-kill-fill';
        fill.style.width = `${progress * 100}%`;
        meter.append(fill);
        const label = document.createElement('span');
        label.className = 'hud-kill-label';
        label.textContent = roomStageLabel(stage);
        item.append(meter, label);
        return item;
      }),
    );
  }

  function paintLevelFallback(): void {
    if (hasState) return;
    levelEl.textContent = link === 'offline' ? roomT('hud.noBackendState') : roomT('hud.threatNone');
  }

  function paintStatic(): void {
    titleLabelEl.textContent = roomT('hud.events');
    exportLabel.textContent = roomT('hud.exportEvents');
    for (const { format, item } of exportButtons) {
      item.setAttribute('aria-label', roomT('hud.exportEventsAs', { format }));
    }
    toggle.textContent = roomT('hud.events');
    for (const btn of filterButtons) {
      btn.textContent = roomSeverityLabel(btn.dataset.sev);
    }
  }

  function paintRowLocale(row: HTMLElement, ev: SecurityEvent): void {
    const typeEl = row.querySelector<HTMLElement>('.hud-event-type');
    if (typeEl) typeEl.textContent = roomEventTypeLabel(ev.type);
    const sevEl = row.querySelector<HTMLElement>('.hud-event-sev');
    if (sevEl) sevEl.textContent = roomSeverityLabel(ev.severity);
    const date = new Date(ev.ts);
    if (!Number.isNaN(date.getTime())) row.title = date.toLocaleString(getLocale());
    paintBadge(row, ev);
  }

  function paintLocale(): void {
    paintStatic();
    paintConnection();
    if (lastState && hasState) paintState(lastState);
    else paintLevelFallback();
    eventsEl.querySelectorAll<HTMLElement>('.hud-event').forEach((row, i) => {
      const ev = events[i];
      if (ev) paintRowLocale(row, ev);
    });
    paintEmpty();
    paintCount();
    paintTimes();
    if (currentId && !detail.hidden) renderDetail(currentId, lastRisk, lastBound, lastLabel);
  }

  function applyFilter(): void {
    const rows = eventsEl.querySelectorAll<HTMLElement>('.hud-event');
    rows.forEach((row, i) => {
      const ev = events[i];
      row.hidden = !activeFilters.has(severityBucket(ev.severity));
    });
    paintEmpty();
    paintCount();
  }

  const api: HudApi = {
    addEvent(event: SecurityEvent): void {
      events.unshift(event);
      if (events.length > MAX_ROWS) {
        const dropped = events.pop();
        if (dropped && openedEvent === dropped) {
          openedEvent = null;
          markSelected(null);
        }
        eventsEl.querySelector('.hud-event:last-of-type')?.remove(); // rows and events stay paired
      }
      const row = renderEvent(event);
      if (!activeFilters.has(severityBucket(event.severity))) row.hidden = true;
      eventsEl.insertBefore(row, eventsEl.firstChild);
      paintEmpty();
      paintCount();
    },
    setState(state: AggregateState): void {
      paintState(state);
    },
    selectAsset(id: string | null, risk: RiskState | null = null, bound: boolean | null = null, label: string | null = null): void {
      currentId = id;
      lastRisk = risk;
      lastBound = bound;
      lastLabel = label;
      if (!id) {
        shownId = null;
        detail.hidden = true;
        detail.replaceChildren();
        openedEvent = null;
        detailOpener = null;
        markSelected(null);
        return;
      }
      // remember what opened the card so closing it returns keyboard focus there
      const active = document.activeElement;
      if (detail.hidden || id !== shownId || (active instanceof HTMLElement && active.classList.contains('hud-event'))) {
        detailOpener = active instanceof HTMLElement && active !== document.body && !detail.contains(active) ? active : null;
      }
      // a different asset opens expanded; refreshes of the same one keep the card as the user left it
      if (id !== shownId) detail.classList.remove('is-minimised');
      if (openedEvent && openedEvent.dst.asset_id !== id) {
        openedEvent = null;
        markSelected(null);
      }
      shownId = id;
      detail.hidden = false;
      renderDetail(id, risk, bound, label);
    },
    setInventory(assets: readonly Asset[] | null | undefined): void {
      inventory = indexAssets(assets);
      eventsEl.querySelectorAll<HTMLElement>('.hud-event').forEach((row, i) => {
        const ev = events[i];
        const label = row.querySelector<HTMLElement>('.hud-event-asset');
        if (ev && label) label.textContent = dstLabel(ev.dst, inventory);
      });
      paintTimes();
      if (currentId && !detail.hidden) renderDetail(currentId, lastRisk, lastBound, lastLabel);
    },
    setExposure(next: ExposureIndex): void {
      exposure = next;
      eventsEl.querySelectorAll<HTMLElement>('.hud-event').forEach((row, i) => {
        if (events[i]) paintBadge(row, events[i]);
      });
    },
    shown() {
      return {
        events: events.filter((ev) => activeFilters.has(severityBucket(ev.severity))),
        severities: activeFilters,
      };
    },
    updateRisk(assetId: string, risk: RiskState): void {
      if (currentId !== assetId || detail.hidden) {
        return;
      }
      api.selectAsset(assetId, risk, true, lastLabel);
    },
    selectedId(): string | null {
      return detail.hidden ? null : currentId;
    },
    reset(): void {
      openedEvent = null;
      markSelected(null);
      events.length = 0;
      eventsEl.replaceChildren();
      paintEmpty();
      paintCount();
    },
    setConnection(next: Link, wasConnectedBefore: boolean): void {
      link = next;
      connectedBefore = wasConnectedBefore;
      paintConnection();
      // Without a backend answer there are no counters: say so instead of leaving a bare dash.
      paintLevelFallback();
      paintEmpty();
    },
    setClock(next): void {
      clock = next;
      paintTimes();
    },
    setEmptyHint(next): void {
      emptyHint = next;
      paintEmpty();
    },
    dispose(): void {
      window.clearInterval(timeTimer);
      stopLocale();
      bannerObserver?.disconnect();
      document.documentElement.style.removeProperty('--hud-banner-h');
      banner.remove();
      panel.remove();
      detail.remove();
      toggle.remove();
      stopDock();
      panelControls.dispose();
      stopHideAll();
    },
  };

  // Relative times must not stay frozen at "0s ago" as events age or the replay playhead moves.
  const timeTimer = window.setInterval(paintTimes, 1000);
  const stopLocale = subscribeLocale(paintLocale);
  paintStatic();
  paintConnection();
  paintLevelFallback();
  paintEmpty();
  paintCount();
  return api;
}