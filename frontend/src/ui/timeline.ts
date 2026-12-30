/**
 * Drill-down timeline: one row per kill-chain stage over the replay window, a playhead that
 * follows the replay, and a detail row for the selected event.
 *
 * Plain DOM + SVG, no dependency. Every string that comes from data goes through `textContent`
 * or an SVG attribute, never `innerHTML`. Severity is encoded without colour (size, fill, outline,
 * dash), the same idea as the arcs in `viz/roomArcs.ts`.
 *
 * It draws what the replay loaded (`setEvents`) and follows its position (`setProgress`). For one
 * asset it asks the API (`fetchEvents` with `asset_id`, from, to), except for the offline demo
 * scenario, which has no API behind it and is filtered locally. An attack (the `meta.scenario` of
 * the events, see `attackOf`) is always filtered locally from what the replay loaded, and it
 * combines with the asset filter.
 */
import { getLocale, subscribeLocale, t } from '../i18n';
import { isCompact } from './compact';
import { addToDock, announceOpen, closeWhenOtherOpens } from './dock';
import './timeline.css';
import type { Asset, SecurityEvent, Severity } from '../types/contract';
import { fetchEvents } from '../data/api';
import { dstLabel, indexAssets, sensorLabel, textOrDash, type AssetIndex } from './assetInfo';
import { collectPages, formatClock } from './replayMath';
import { ROWS, type Row } from '../viz/killChain';
import { isBundledDemoEvents, type SyntheticTimelineSnapshot } from './syntheticTimelineFigure';
import { roomEventTypeLabel, roomSeverityLabel, roomStageLabel, roomT } from './roomUiMessages';
import {
  MAX_TIMELINE_EVENTS, attacksIn, buildItems, capItems, forAsset, forAttack, layoutMarks, offsetAt, pickMark, playedCount,
  severityOf, stepIndex, visibleRows, xOf, type AttackOption, type Mark, type MarkHit, type TimelineItem,
} from '../viz/timelineMath';

export interface TimelineHost {
  /** Jump the replay to a window offset (ms). */
  seek(positionMs: number): void;
  /** While true the playhead does not move (a drag on the timeline). */
  hold(on: boolean): void;
  toggle(): void;
  pause(): void;
  /** Show this event in the scene (its arc and its device); null clears. */
  select(event: SecurityEvent | null): void;
}

export interface LoadedEvents {
  events: readonly SecurityEvent[];
  /** `demo` is the offline scenario: filtered locally. `history` can be asked from the API. */
  source: 'demo' | 'history';
  /** The replay itself stopped at its own cap. */
  truncated: boolean;
}

export interface TimelineProgress {
  position: number;
  duration: number;
  playing: boolean;
}

export interface TimelineApi {
  /** null hides the panel (live mode, nothing loaded). */
  setEvents(loaded: LoadedEvents | null): void;
  setProgress(progress: TimelineProgress): void;
  /** Filter to one asset; null is "All assets". */
  setAssetFilter(assetId: string | null): void;
  /** Filter to one attack (a scenario name); null is "All attacks". A name that is not loaded is ignored. */
  setAttackFilter(attack: string | null): void;
  setInventory(assets: readonly Asset[] | null | undefined): void;
  /**
   * Safe snapshot of the bundled Synthetic Demo timeline and replay position, or null when the
   * panel is absent, disposed, or showing Live/History (or anything not the exact bundled fixture).
   */
  getSyntheticTimelineFigure(): SyntheticTimelineSnapshot | null;
  dispose(): void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const AXIS_H = 24;
const ROW_H = 24;
/** Rows are tall enough on phones that a fingertip lands on one mark, not its neighbour. */
const ROW_H_PHONE = 44;
const PAD_R = 14;
const PAGE_SIZE = 500;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K, attrs: Record<string, string | number> = {}, text?: string,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(className: string, text: string, label: string): HTMLButtonElement {
  const b = el('button', className, text);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  return b;
}

const GLYPH_RADIUS: Record<Severity, number> = { critical: 5.5, high: 4.5, medium: 4, low: 3.2, info: 2.2 };

function clockText(ts: string): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return textOrDash(ts);
  return date.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

type AssetNoteSpec =
  | { kind: 'loading'; asset: string }
  | { kind: 'capped'; count: number }
  | { kind: 'error' };

export function mountTimeline(hudHost: HTMLElement, host: TimelineHost): TimelineApi {
  hudHost.querySelector('.timeline')?.remove();
  hudHost.querySelector('.timeline-toggle')?.remove();

  const root = el('section', 'timeline');
  root.hidden = true;

  const head = el('div', 'tl-head');
  const title = el('span', 'tl-title');
  const scope = el('span', 'tl-scope');
  const scopeName = el('span', 'tl-scope-name');
  const allBtn = button('tl-all', '', '');
  allBtn.hidden = true;
  scope.append(scopeName, allBtn);
  const attackSelect = el('select', 'tl-attack');
  attackSelect.hidden = true;
  const count = el('span', 'tl-count');
  const playBtn = button('tl-play', '▶', '');
  const collapseBtn = button('tl-collapse', '▾', '');
  head.append(title, scope, attackSelect, count, playBtn, collapseBtn);

  const note = el('div', 'tl-note');
  note.setAttribute('role', 'status');
  const plot = el('div', 'tl-plot');
  const detail = el('div', 'tl-detail');
  root.append(head, note, plot, detail);
  hudHost.appendChild(root);

  // Phones: the timeline is a bottom sheet opened from this button, like the Events sheet.
  const toggle = button('timeline-toggle', '', '');
  toggle.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  addToDock(hudHost, toggle, 'timeline');

  let loaded: LoadedEvents | null = null;
  let origin = 0;
  let duration = 0;
  let all: TimelineItem[] = [];
  let allDropped = 0;
  let view: TimelineItem[] = [];
  let assetId: string | null = null;
  let assetNoteSpec: AssetNoteSpec | null = null;
  let attack: string | null = null;
  let attackOptions: AttackOption[] = [];
  let inventory: AssetIndex = indexAssets([]);
  let selected: number | null = null;
  let position = 0;
  let playing = false;
  let played = 0;
  let loadToken = 0;
  let scrubbing = false;
  let disposed = false;
  let width = 0;
  let marks: Mark[] = [];
  let markEls: SVGGElement[] = [];
  let rows: Row[] = [];
  let playhead: SVGGElement | null = null;
  let ring: SVGCircleElement | null = null;
  let labelWidth = 126;

  const phone = (): boolean => isCompact();
  const rowH = (): number => (phone() ? ROW_H_PHONE : ROW_H);
  const rowY = (row: Row): number => AXIS_H + rows.indexOf(row) * rowH() + rowH() / 2;
  const plotWidth = (): number => Math.max(1, width - labelWidth - PAD_R);
  const markX = (offset: number): number => labelWidth + xOf(offset, duration, plotWidth());

  function assetName(id: string): string {
    return inventory.get(id)?.name ?? id;
  }

  /** What the view is narrowed to, e.g. `ransomware-municipal · Gateway`; empty when nothing is. */
  function scopeParts(): string[] {
    const parts: string[] = [];
    if (attack !== null) parts.push(roomT('timeline.scopeAttack', { attack }));
    if (assetId !== null) parts.push(roomT('timeline.scopeAsset', { asset: assetName(assetId) }));
    return parts;
  }

  function assetNoteText(): string {
    if (!assetNoteSpec) return '';
    if (assetNoteSpec.kind === 'loading') return roomT('timeline.loadingAsset', { asset: assetNoteSpec.asset });
    if (assetNoteSpec.kind === 'capped') return roomT('timeline.assetCapped', { count: assetNoteSpec.count });
    return roomT('timeline.apiFailed');
  }

  function paintCollapse(): void {
    const collapsed = root.classList.contains('collapsed');
    collapseBtn.textContent = collapsed ? '▴' : '▾';
    collapseBtn.setAttribute('aria-label', roomT(collapsed ? 'timeline.expand' : 'timeline.collapse'));
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
  }

  function paintToggleLabel(): void {
    toggle.textContent = roomT('timeline.title');
    const open = root.classList.contains('open');
    toggle.setAttribute('aria-label', roomT(open ? 'timeline.close' : 'timeline.open'));
    toggle.setAttribute('aria-expanded', String(open));
  }

  function paintStatic(): void {
    root.setAttribute('aria-label', roomT('timeline.attackTimeline'));
    title.textContent = roomT('timeline.title');
    allBtn.textContent = roomT('timeline.allAssets');
    allBtn.setAttribute('aria-label', roomT('timeline.showAllAssets'));
    attackSelect.setAttribute('aria-label', roomT('timeline.filterByAttack'));
    paintCollapse();
    paintToggleLabel();
  }

  /** The attack filter is a native select (works with a phone keyboard and screen readers). */
  function paintAttackOptions(): void {
    attackSelect.hidden = attackOptions.length === 0;
    const total = attackOptions.reduce((sum, option) => sum + option.count, 0);
    const choices = [{ value: '', text: roomT('timeline.allAttacks', { count: total }) }].concat(
      attackOptions.map((option) => ({
        value: option.name,
        text: roomT('timeline.attackOption', { name: option.name, count: option.count }),
      })),
    );
    attackSelect.replaceChildren(
      ...choices.map((choice) => {
        const option = document.createElement('option');
        option.value = choice.value;
        option.textContent = choice.text;
        return option;
      }),
    );
    attackSelect.value = attack ?? '';
    attackSelect.classList.toggle('is-filtered', attack !== null);
  }

  // ---------- drawing ----------

  function badgeWidth(mark: Mark): number {
    return Math.max(24, String(mark.count).length * 7 + 14);
  }

  function drawMark(mark: Mark, index: number): SVGGElement {
    const lead = view[mark.lead];
    const severity = severityOf(lead.event.severity);
    const y = rowY(mark.row);
    const x = labelWidth + mark.x;
    const group = svg('g', {
      class: `tl-mark tl-sev-${severity}`, 'data-mark': index, 'data-row': mark.row,
      role: 'button', tabindex: 0,
    });
    if (mark.count === 1) {
      const known = typeof lead.event.severity === 'string' && lead.event.severity === severity;
      const severityText = known ? roomSeverityLabel(lead.event.severity) : roomT('timeline.unknownSeverity');
      const label = `${clockText(lead.event.ts)} · ${roomEventTypeLabel(lead.event.type)} · ${severityText} · ${dstLabel(lead.event.dst, inventory)}`;
      group.setAttribute('aria-label', label);
      group.append(
        svg('circle', { class: 'tl-hit', cx: x, cy: y, r: rowH() / 2 }),
        svg('circle', { class: 'tl-glyph', cx: x, cy: y, r: GLYPH_RADIUS[severity] }),
        svg('title', {}, label),
      );
    } else {
      const w = badgeWidth(mark);
      const label = roomT('timeline.clusterAria', { count: mark.count, severity: roomSeverityLabel(severity) });
      group.classList.add('tl-badge-mark');
      group.setAttribute('aria-label', label);
      group.append(
        svg('rect', { class: 'tl-hit', x: x - w / 2 - 3, y: y - rowH() / 2, width: w + 6, height: rowH() }),
        svg('rect', { class: 'tl-badge', x: x - w / 2, y: y - 7, width: w, height: 14, rx: 7 }),
        svg('text', { class: 'tl-badge-text', x, y: y + 3.5, 'text-anchor': 'middle' }, String(mark.count)),
        svg('title', {}, label),
      );
    }
    return group;
  }

  function paintPlayed(): void {
    played = playedCount(view, position);
    markEls.forEach((node, i) => {
      node.classList.toggle('tl-future', marks[i].first >= played);
    });
  }

  function paintPlayhead(): void {
    if (!playhead) return;
    const x = markX(position);
    playhead.setAttribute('transform', `translate(${x} 0)`);
  }

  function paintRing(): void {
    if (!ring) return;
    if (selected === null || !view[selected]) {
      ring.setAttribute('visibility', 'hidden');
      return;
    }
    const item = view[selected];
    ring.setAttribute('cx', String(markX(item.offset)));
    ring.setAttribute('cy', String(rowY(item.row)));
    ring.setAttribute('visibility', 'visible');
  }

  function render(): void {
    width = plot.clientWidth || root.clientWidth;
    if (!(width > 0)) return;
    labelWidth = phone() ? 62 : 126;
    rows = visibleRows(view);
    if (rows.length === 0) rows = ROWS.filter((row) => row !== 'other');
    const height = AXIS_H + rows.length * rowH() + 4;
    const canvas = svg('svg', {
      class: 'tl-svg', width, height, viewBox: `0 0 ${width} ${height}`, role: 'group',
      'aria-label': roomT('timeline.svgAria', { count: view.length }),
    });

    // rows: a label and a hairline each
    rows.forEach((row, i) => {
      const cy = AXIS_H + i * rowH() + rowH() / 2;
      canvas.append(
        svg('line', { class: 'tl-rowline', x1: labelWidth, x2: width - PAD_R, y1: cy, y2: cy }),
        svg('text', { class: 'tl-rowlabel', x: 8, y: cy + 3.5 }, roomStageLabel(row, phone())),
      );
    });

    // axis: five ticks with the offset from the window start
    for (let i = 0; i <= 4; i += 1) {
      const x = labelWidth + (plotWidth() * i) / 4;
      const anchor = i === 0 ? 'start' : i === 4 ? 'end' : 'middle';
      canvas.append(
        svg('line', { class: 'tl-tick', x1: x, x2: x, y1: AXIS_H - 6, y2: AXIS_H }),
        svg('text', { class: 'tl-ticklabel', x, y: 11, 'text-anchor': anchor }, formatClock((duration * i) / 4)),
      );
    }

    marks = layoutMarks(view, duration, plotWidth());
    const markLayer = svg('g', { class: 'tl-marks' });
    markEls = marks.map((mark, i) => {
      const node = drawMark(mark, i);
      markLayer.append(node);
      return node;
    });
    canvas.append(markLayer);

    ring = svg('circle', { class: 'tl-ring', r: 10, visibility: 'hidden', 'pointer-events': 'none' });
    canvas.append(ring);

    playhead = svg('g', { class: 'tl-playhead', 'pointer-events': 'none' });
    playhead.append(
      svg('line', { x1: 0, x2: 0, y1: 2, y2: height - 2 }),
      svg('polygon', { class: 'tl-playhead-handle', points: '-6,1 6,1 0,10' }),
    );
    canvas.append(playhead);

    if (view.length === 0) {
      const parts = scopeParts();
      const text = parts.length > 0
        ? roomT('timeline.emptyFiltered', { scope: parts.join(' · ') })
        : roomT('timeline.empty');
      canvas.append(svg('text', { class: 'tl-empty', x: labelWidth + plotWidth() / 2, y: height / 2 + 4, 'text-anchor': 'middle' }, text));
    }

    plot.replaceChildren(canvas);
    paintPlayed();
    paintPlayhead();
    paintRing();
  }

  function paintHead(): void {
    const filtered = assetId !== null;
    const parts = scopeParts();
    scopeName.textContent = parts.length > 0 ? parts.join(' · ') : roomT('timeline.allAssets');
    scope.classList.toggle('is-filtered', parts.length > 0);
    allBtn.hidden = !filtered;
    count.textContent = roomT('timeline.eventCount', { count: view.length });
    playBtn.textContent = playing ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', t(playing ? 'button.pause' : 'button.play'));
    const lines: string[] = [];
    if (allDropped > 0 && !filtered) {
      lines.push(roomT('timeline.capped', { shown: MAX_TIMELINE_EVENTS, total: allDropped + MAX_TIMELINE_EVENTS }));
    } else if (loaded?.truncated && !filtered) {
      lines.push(roomT('timeline.windowCapped', { count: all.length }));
    }
    const assetNote = assetNoteText();
    if (assetNote) lines.push(assetNote);
    note.textContent = lines.join(' ');
  }

  function paintDetail(): void {
    const item = selected === null ? null : view[selected];
    if (!item) {
      const hint = roomT(phone() ? 'timeline.hintPhone' : 'timeline.hintDesktop');
      detail.replaceChildren(el('span', 'tl-hint', hint));
      return;
    }
    const ev = item.event;
    const mitre = ev.mitre ? `${textOrDash(ev.mitre.technique_id)} ${textOrDash(ev.mitre.technique)}` : '—';
    const pair = (label: string, value: string): HTMLElement => {
      const cell = el('span', 'tl-field');
      cell.append(el('span', 'tl-field-label', label), el('span', 'tl-field-value', value));
      return cell;
    };
    const fields = el('div', 'tl-fields');
    fields.append(
      pair(roomT('timeline.fieldTime'), `${clockText(ev.ts)} (+${formatClock(item.offset)})`),
      pair(roomT('timeline.fieldType'), roomEventTypeLabel(ev.type)),
      pair(roomT('timeline.fieldSeverity'), typeof ev.severity === 'string' ? roomSeverityLabel(ev.severity) : '—'),
      pair(roomT('timeline.fieldPath'), `${dstLabel(ev.src, inventory)} → ${dstLabel(ev.dst, inventory)}`),
      pair(roomT('timeline.fieldMitre'), mitre),
      pair(roomT('timeline.fieldSensor'), sensorLabel(ev.raw_source)),
    );
    if (ev.description) fields.append(pair(roomT('timeline.fieldNote'), ev.description));
    const position = el('span', 'tl-position', `${(selected as number) + 1} / ${view.length}`);
    detail.replaceChildren(fields, position);
  }

  // ---------- state changes ----------

  function setView(items: TimelineItem[]): void {
    view = items;
    selected = null;
    host.select(null);
    paintHead();
    paintDetail();
    render();
  }

  function applyLoaded(next: LoadedEvents | null): void {
    loaded = next;
    loadToken += 1;
    assetNoteSpec = null;
    selected = null;
    host.select(null);
    if (!next || next.events.length === 0) {
      all = [];
      allDropped = 0;
      attackOptions = [];
      attack = null;
      paintAttackOptions();
      view = [];
      origin = 0;
      duration = 0;
      root.hidden = true;
      toggle.hidden = true;
      document.body.classList.remove('has-timeline', 'timeline-sheet-open');
      root.classList.remove('open');
      return;
    }
    const times = next.events.map((e) => Date.parse(e.ts)).filter((t) => Number.isFinite(t));
    origin = times.length ? Math.min(...times) : 0;
    duration = times.length ? Math.max(...times) - origin : 0;
    const capped = capItems(buildItems(next.events, origin));
    all = capped.items;
    allDropped = capped.dropped;
    attackOptions = attacksIn(all);
    if (attack !== null && !attackOptions.some((option) => option.name === attack)) attack = null;
    paintAttackOptions();
    root.hidden = false;
    toggle.hidden = false;
    document.body.classList.add('has-timeline');
    refilter();
  }

  /** Re-derive the view for the current asset. Demo: locally. History: ask the API for the asset. */
  function refilter(): void {
    loadToken += 1;
    const token = loadToken;
    assetNoteSpec = null;
    if (!assetId || !loaded) {
      setView(forAttack(all, attack));
      return;
    }
    const target = assetId;
    const selectedAttack = attack;
    if (loaded.source === 'demo') {
      setView(forAttack(forAsset(all, target), selectedAttack));
      return;
    }
    setView(forAttack(forAsset(all, target), selectedAttack)); // draw the local answer at once, refine from the API below
    assetNoteSpec = { kind: 'loading', asset: assetName(target) };
    paintHead();
    const from = new Date(origin).toISOString();
    const to = new Date(origin + duration + 1000).toISOString();
    collectPages(
      (cursor) => fetchEvents({ assetId: target, from, to, limit: PAGE_SIZE, cursor }),
      MAX_TIMELINE_EVENTS,
    )
      .then((result) => {
        if (token !== loadToken) return;
        setView(forAttack(buildItems(result.events, origin), selectedAttack));
        assetNoteSpec = result.truncated ? { kind: 'capped', count: result.events.length } : null;
        paintHead();
      })
      .catch(() => {
        if (token !== loadToken) return;
        assetNoteSpec = { kind: 'error' };
        paintHead();
      });
  }

  function choose(index: number | null, { jump }: { jump: boolean }): void {
    selected = index;
    const item = index === null ? null : view[index];
    if (item && jump) {
      host.pause();
      host.seek(Math.max(1, item.offset)); // position 0 means "before the first event"
    }
    host.select(item ? item.event : null);
    paintRing();
    paintDetail();
  }

  // ---------- input ----------

  function chooseMark(node: Element): void {
    const mark = marks[Number(node.getAttribute('data-mark'))];
    if (mark) choose(mark.count === 1 ? mark.first : mark.lead, { jump: true });
  }
  function hitOf(mark: Mark): MarkHit {
    const center = { x: labelWidth + mark.x, y: rowY(mark.row) };
    if (mark.count === 1) return { ...center, radius: rowH() / 2 };
    const w = badgeWidth(mark);
    return { ...center, halfWidth: (w + 6) / 2, halfHeight: rowH() / 2 };
  }

  plot.addEventListener('click', (event) => {
    const target = (event.target as Element).closest('[data-mark]');
    if (!target) return;
    // Dense phone rows overlap their 44 px hit halos; pick the visible mark nearest the pointer.
    const svgEl = plot.querySelector<SVGSVGElement>('.tl-svg');
    const box = svgEl?.getBoundingClientRect();
    const viewBox = svgEl?.viewBox.baseVal;
    let node: Element = target;
    if (box && viewBox && box.width > 0 && box.height > 0) {
      const x = ((event.clientX - box.left) / box.width) * viewBox.width;
      const y = ((event.clientY - box.top) / box.height) * viewBox.height;
      const index = pickMark(marks.map(hitOf), x, y);
      if (index !== null && markEls[index]) node = markEls[index];
    }
    chooseMark(node);
  });
  plot.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const node = (event.target as Element).closest('[data-mark]');
    if (!node) return;
    event.preventDefault();
    chooseMark(node);
  });

  function scrubTo(clientX: number): void {
    const box = plot.getBoundingClientRect();
    host.seek(offsetAt(clientX - box.left - labelWidth, duration, plotWidth()));
  }
  plot.addEventListener('pointerdown', (event) => {
    if ((event.target as Element).closest('[data-mark]')) return;
    const box = plot.getBoundingClientRect();
    if (event.clientX - box.left < labelWidth - 8) return;
    scrubbing = true;
    host.hold(true);
    plot.setPointerCapture(event.pointerId);
    scrubTo(event.clientX);
  });
  plot.addEventListener('pointermove', (event) => {
    if (scrubbing) scrubTo(event.clientX);
  });
  const endScrub = (): void => {
    if (!scrubbing) return;
    scrubbing = false;
    host.hold(false);
  };
  plot.addEventListener('pointerup', endScrub);
  plot.addEventListener('pointercancel', endScrub);

  allBtn.addEventListener('click', () => api.setAssetFilter(null));
  attackSelect.addEventListener('change', () => api.setAttackFilter(attackSelect.value === '' ? null : attackSelect.value));
  playBtn.addEventListener('click', () => host.toggle());
  collapseBtn.addEventListener('click', () => {
    const collapsed = root.classList.toggle('collapsed');
    paintCollapse();
    if (!collapsed) render();
  });

  function setSheet(open: boolean): void {
    root.classList.toggle('open', open);
    toggle.classList.toggle('open', open);
    document.body.classList.toggle('timeline-sheet-open', open);
    paintToggleLabel();
    if (open) {
      announceOpen('timeline'); // one panel at a time on a phone: the others close
      window.requestAnimationFrame(render);
    }
  }
  toggle.addEventListener('click', () => setSheet(!root.classList.contains('open')));
  const stopDock = closeWhenOtherOpens('timeline', () => {
    if (root.classList.contains('open')) setSheet(false);
  });

  const onKey = (event: KeyboardEvent): void => {
    if (root.hidden || view.length === 0) return;
    const target = event.target as HTMLElement | null;
    // Never steal keys from a text field, a range input (the replay scrub bar) or a dialog.
    if (target?.closest('input, textarea, select, [contenteditable], [role="dialog"], #modal-root')) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const next = stepIndex(view, selected, position, event.key === 'ArrowRight' ? 1 : -1);
      if (next !== null) choose(next, { jump: true });
      event.preventDefault();
    } else if (event.key === 'Escape' && selected !== null) {
      choose(null, { jump: false });
      event.preventDefault();
    }
  };
  document.addEventListener('keydown', onKey);

  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    document.body.style.setProperty('--timeline-h', `${root.offsetHeight}px`);
    if (!root.hidden && plot.clientWidth > 0 && Math.abs(plot.clientWidth - width) > 1) render();
  });
  observer?.observe(root);

  const stopLocale = subscribeLocale(() => {
    paintStatic();
    paintAttackOptions();
    paintHead();
    paintDetail();
    if (!root.hidden) render();
  });

  paintStatic();
  paintDetail();

  const api: TimelineApi = {
    setEvents: applyLoaded,
    setProgress(progress): void {
      position = progress.position;
      playing = progress.playing;
      playBtn.textContent = playing ? '❚❚' : '▶';
      playBtn.setAttribute('aria-label', t(playing ? 'button.pause' : 'button.play'));
      paintPlayhead();
      if (playedCount(view, position) !== played) paintPlayed();
    },
    setAssetFilter(next): void {
      if (next === assetId) return;
      assetId = next;
      if (loaded) refilter();
      else paintHead();
    },
    setAttackFilter(next): void {
      if (next !== null && loaded && !attackOptions.some((option) => option.name === next)) {
        attackSelect.value = attack ?? ''; // not in this window: keep the current filter, keep the select honest
        return;
      }
      if (next === attack) return;
      attack = next;
      paintAttackOptions();
      if (loaded) refilter();
      else paintHead();
    },
    setInventory(assets): void {
      inventory = indexAssets(assets);
      paintHead();
      paintDetail();
    },
    getSyntheticTimelineFigure(): SyntheticTimelineSnapshot | null {
      if (disposed || !loaded || loaded.source !== 'demo' || !isBundledDemoEvents(loaded.events)) return null;
      return {
        source: 'demo',
        positionMs: Number.isFinite(position) ? Math.min(duration, Math.max(0, position)) : 0,
        durationMs: duration,
        playing,
      };
    },
    dispose(): void {
      disposed = true;
      stopLocale();
      loadToken += 1;
      observer?.disconnect();
      document.removeEventListener('keydown', onKey);
      stopDock();
      document.body.classList.remove('has-timeline', 'timeline-sheet-open');
      document.body.style.removeProperty('--timeline-h');
      host.select(null);
      root.remove();
      toggle.remove();
    },
  };
  return api;
}
