/**
 * Standalone SVG of the bundled synthetic demo timeline.
 *
 * The drawing is built only from the compiled `demoScenario.json` fixture: kill-chain stage and
 * severity allowlists, event count, and relative offsets from the first event. No event fields
 * (ids, timestamps, hosts, addresses, descriptions, CVEs, raw rows) are read for the output, and
 * the replay snapshot contributes only a clamped relative position and a playing flag. The result
 * is deterministic apart from that playhead and contains no scripts, links, images, external
 * references or non-SVG markup. Pure, so it runs in Node tests without a DOM.
 */
import type { SecurityEvent, Severity } from '../types/contract';
import { ROWS, STAGE_LABEL, rowOf, type Row } from '../viz/killChain';
import { severityOf } from '../viz/timelineMath';
import demoScenario from './demoScenario.json';

/** Fixed file name: independent of the user, space, room or export time. */
export const SYNTHETIC_TIMELINE_FILE_NAME = 'threatscope-synthetic-timeline.svg';
export const SYNTHETIC_TIMELINE_LABEL = 'Fictional recorded demo · not observed telemetry';
export const SYNTHETIC_TIMELINE_SUBNOTE = 'Full bundled demo scenario · timeline filters not applied';

export interface SyntheticTimelineSnapshot {
  source: 'demo';
  /** Milliseconds from the scenario start, clamped to the fixture window when drawn. */
  positionMs: number;
  durationMs: number;
  playing: boolean;
}

export interface SyntheticReplayMetadata {
  source: 'demo';
  position_ms: number;
  duration_ms: number;
  playing: boolean;
}

const BUNDLED_EVENTS = demoScenario.events as readonly SecurityEvent[];

/**
 * True only for the exact bundled fixture array (same event objects). The timeline stores what
 * the replay loaded, so Live/History or a changed source can never satisfy this check.
 */
export function isBundledDemoEvents(events: readonly SecurityEvent[] | null | undefined): boolean {
  return (
    Array.isArray(events) &&
    events.length === BUNDLED_EVENTS.length &&
    events.every((event, index) => event === BUNDLED_EVENTS[index])
  );
}

function timestampOf(ts: string): number {
  const ms = Date.parse(ts);
  return Number.isFinite(ms) ? ms : 0;
}

const TIMES = BUNDLED_EVENTS.map((event) => timestampOf(event.ts));
const ORIGIN_MS = TIMES.length > 0 ? Math.min(...TIMES) : 0;
const END_MS = TIMES.length > 0 ? Math.max(...TIMES) : 0;
export const SYNTHETIC_DEMO_DURATION_MS = Math.max(0, END_MS - ORIGIN_MS);
export const SYNTHETIC_DEMO_EVENT_COUNT = BUNDLED_EVENTS.length;

interface DemoMark {
  offsetMs: number;
  row: Row;
  severity: Severity;
}

const MARKS: readonly DemoMark[] = BUNDLED_EVENTS.map((event) => ({
  offsetMs: Math.max(0, timestampOf(event.ts) - ORIGIN_MS),
  row: rowOf(event.type),
  severity: severityOf(event.severity),
})).sort(
  (a, b) =>
    a.offsetMs - b.offsetMs ||
    a.row.localeCompare(b.row) ||
    a.severity.localeCompare(b.severity),
);

const SHOWN_ROWS: readonly Row[] = ROWS.filter((row) => row !== 'other' || MARKS.some((mark) => mark.row === row));

const WIDTH = 1200;
const HEIGHT = 740;
const LEFT = 64;
const PLOT_LEFT = 180;
const PLOT_RIGHT = 1136;
const PLOT_WIDTH = PLOT_RIGHT - PLOT_LEFT;
const AXIS_Y = 176;
const ROW_TOP = 192;
const ROW_H = 58;
const ROW_BOTTOM = ROW_TOP + SHOWN_ROWS.length * ROW_H;
const INK = '#111111';
const MUTED = '#444444';
const RULE = '#cfcfcf';
const PAPER = '#ffffff';
const FONT = 'Helvetica, Arial, sans-serif';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function finiteClamped(value: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(0, value));
}

function relativeSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

function relativeClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const mm = Math.floor(total / 60);
  const ss = total % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function xOf(offsetMs: number, durationMs: number): number {
  if (!(durationMs > 0)) return PLOT_LEFT;
  return PLOT_LEFT + Math.min(1, Math.max(0, offsetMs / durationMs)) * PLOT_WIDTH;
}

function text(
  x: number,
  y: number,
  value: string,
  options: { size?: number; weight?: number; anchor?: 'start' | 'middle' | 'end'; fill?: string } = {},
): string {
  const size = options.size ?? 12;
  const weight = options.weight ?? 400;
  const anchor = options.anchor ?? 'start';
  const fill = options.fill ?? INK;
  return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${fill}">${escapeXml(value)}</text>`;
}

function markShape(cx: number, cy: number, severity: Severity, future: boolean): string {
  const opacity = future ? ' opacity="0.32"' : '';
  switch (severity) {
    case 'critical':
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7" fill="${INK}"${opacity}/>`;
    case 'high':
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5.5" fill="${INK}" fill-opacity="0.82"${opacity}/>`;
    case 'medium':
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" fill="none" stroke="${INK}" stroke-width="2"${opacity}/>`;
    case 'low':
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="none" stroke="${INK}" stroke-width="1.5" stroke-dasharray="3 2"${opacity}/>`;
    case 'info':
      return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="2.8" fill="${MUTED}"${opacity}/>`;
  }
}

function legendShape(cx: number, cy: number, severity: Severity): string {
  return markShape(cx, cy, severity, false).replace(' opacity="0.32"', '');
}

/** Validate the snapshot's provenance and return the drawable, clamped playhead state. */
export function buildSyntheticTimelineSvg(snapshot: SyntheticTimelineSnapshot): string {
  if (!snapshot || snapshot.source !== 'demo') {
    throw new Error('Only the bundled synthetic demo timeline can be exported.');
  }
  const duration = SYNTHETIC_DEMO_DURATION_MS;
  const position = finiteClamped(snapshot.positionMs, duration);
  const playing = snapshot.playing === true;
  const status = playing ? 'playing' : 'paused';

  const parts: string[] = [];
  parts.push('<?xml version="1.0" encoding="UTF-8"?>');
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeXml(SYNTHETIC_TIMELINE_LABEL)}">`,
  );
  parts.push(`<title>${escapeXml(`ThreatScope 3D synthetic demo timeline — ${SYNTHETIC_TIMELINE_LABEL}`)}</title>`);
  parts.push(
    `<desc>${escapeXml(`${SYNTHETIC_TIMELINE_LABEL}. ${SYNTHETIC_TIMELINE_SUBNOTE}. Relative offsets only; no external references.`)}</desc>`,
  );
  parts.push(`<rect x="0" y="0" width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>`);

  parts.push(text(LEFT, 46, 'ThreatScope 3D · Synthetic demo timeline', { size: 26, weight: 700 }));
  parts.push(text(LEFT, 76, SYNTHETIC_TIMELINE_LABEL, { size: 15, weight: 700 }));
  parts.push(
    text(
      LEFT,
      100,
      `Full bundled ${SYNTHETIC_DEMO_EVENT_COUNT}-event scenario · timeline filters not applied · relative offsets only`,
      { size: 12.5, fill: MUTED },
    ),
  );
  parts.push(
    text(
      PLOT_RIGHT,
      76,
      `Replay position ${relativeSeconds(position)} of ${relativeSeconds(duration)} · ${status}`,
      { size: 13, weight: 700, anchor: 'end', fill: MUTED },
    ),
  );

  // Axis: five ticks, labelled as offsets from the start of the scenario.
  parts.push(`<line x1="${PLOT_LEFT}" y1="${AXIS_Y}" x2="${PLOT_RIGHT}" y2="${AXIS_Y}" stroke="${INK}" stroke-width="1"/>`);
  for (let i = 0; i <= 4; i += 1) {
    const x = PLOT_LEFT + (PLOT_WIDTH * i) / 4;
    const anchor = i === 0 ? 'start' : i === 4 ? 'end' : 'middle';
    parts.push(`<line x1="${x.toFixed(1)}" y1="${AXIS_Y - 6}" x2="${x.toFixed(1)}" y2="${AXIS_Y}" stroke="${INK}" stroke-width="1"/>`);
    parts.push(
      `<text x="${x.toFixed(1)}" y="${AXIS_Y - 12}" font-family="${FONT}" font-size="10" text-anchor="${anchor}" fill="${MUTED}">${escapeXml(relativeClock((duration * i) / 4))}</text>`,
    );
  }

  // Rows and marks.
  SHOWN_ROWS.forEach((row, index) => {
    const cy = ROW_TOP + index * ROW_H + ROW_H / 2;
    parts.push(
      `<line x1="${PLOT_LEFT}" y1="${cy.toFixed(1)}" x2="${PLOT_RIGHT}" y2="${cy.toFixed(1)}" stroke="${RULE}" stroke-width="1"/>`,
    );
    parts.push(
      `<text x="${LEFT}" y="${(cy + 4).toFixed(1)}" font-family="${FONT}" font-size="12.5" fill="${INK}">${escapeXml(STAGE_LABEL[row])}</text>`,
    );
  });

  parts.push('<g aria-label="Event marks (relative time)">');
  for (const mark of MARKS) {
    const rowIndex = SHOWN_ROWS.indexOf(mark.row);
    if (rowIndex < 0) continue;
    const cx = xOf(mark.offsetMs, duration);
    const cy = ROW_TOP + rowIndex * ROW_H + ROW_H / 2;
    const future = !(position > 0 && mark.offsetMs <= position);
    parts.push(markShape(cx, cy, mark.severity, future));
  }
  parts.push('</g>');

  // Playhead: clamped to the plot and labelled with its relative offset only.
  const playheadX = xOf(position, duration);
  parts.push(
    `<line x1="${playheadX.toFixed(1)}" y1="${AXIS_Y}" x2="${playheadX.toFixed(1)}" y2="${ROW_BOTTOM}" stroke="${INK}" stroke-width="1.75"/>`,
  );
  parts.push(
    `<polygon points="${(playheadX - 6).toFixed(1)},${AXIS_Y - 8} ${(playheadX + 6).toFixed(1)},${AXIS_Y - 8} ${playheadX.toFixed(1)},${AXIS_Y + 2}" fill="${INK}"/>`,
  );
  const labelX = Math.min(PLOT_RIGHT - 36, Math.max(PLOT_LEFT + 36, playheadX));
  parts.push(
    `<text x="${labelX.toFixed(1)}" y="${ROW_BOTTOM + 18}" font-family="${FONT}" font-size="11" font-weight="700" text-anchor="middle" fill="${INK}">${escapeXml(`+${relativeSeconds(position)}`)}</text>`,
  );

  // Legend: severity through shape, fill and dash, never colour alone.
  parts.push(`<line x1="${LEFT}" y1="${ROW_BOTTOM + 32}" x2="${PLOT_RIGHT}" y2="${ROW_BOTTOM + 32}" stroke="${RULE}" stroke-width="1"/>`);
  parts.push(text(LEFT, ROW_BOTTOM + 60, 'Severity — shape, not colour', { size: 12, weight: 700 }));
  const legend: Severity[] = ['critical', 'high', 'medium', 'low', 'info'];
  legend.forEach((severity, index) => {
    const cx = 280 + index * 140;
    const cy = ROW_BOTTOM + 56;
    parts.push(legendShape(cx, cy, severity));
    parts.push(text(cx + 16, ROW_BOTTOM + 60, severity, { size: 12, fill: MUTED }));
  });

  parts.push(
    text(
      LEFT,
      HEIGHT - 64,
      'Relative milliseconds / seconds only · no absolute timestamps, identifiers, hosts, messages or external references.',
      { size: 11.5, fill: MUTED },
    ),
  );
  parts.push(
    text(
      LEFT,
      HEIGHT - 40,
      'Built deterministically from the bundled synthetic fixture · no live or history telemetry.',
      { size: 11.5, fill: MUTED },
    ),
  );
  parts.push('</svg>');
  return `${parts.join('\n')}\n`;
}

/**
 * Replay metadata for the state JSON: only relative Demo fields, only when the snapshot is a
 * genuine synthetic Demo snapshot. Returns null for Live, History and absent timelines.
 */
export function syntheticReplayMetadata(
  snapshot: SyntheticTimelineSnapshot | null | undefined,
): SyntheticReplayMetadata | null {
  if (!snapshot || snapshot.source !== 'demo') return null;
  const duration = SYNTHETIC_DEMO_DURATION_MS;
  const position = finiteClamped(snapshot.positionMs, duration);
  return {
    source: 'demo',
    position_ms: Math.round(position),
    duration_ms: Math.round(duration),
    playing: snapshot.playing === true,
  };
}
