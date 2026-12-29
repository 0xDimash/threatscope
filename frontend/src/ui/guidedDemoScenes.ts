/**
 * Tiny original SVG instruction previews for the guided micro-demos. Pure string builders: every
 * shape is authored here from constants, with no user data, no external references and no links.
 * Each topic has one frame per step so the visible state always matches the caption.
 *
 * UI labels come from the isolated EN/RU/KK `guideMessages` dictionaries (locale defaults to the
 * active shell locale). Raw example record fields (event types, severities, times) stay verbatim.
 */
import { getLocale, type Locale } from '../i18n';
import {
  GUIDED_DEMO_TOPICS,
  stepCount,
  type GuidedDemoTopic,
} from './guidedDemoModel';
import { guideText, type GuideMessageKey, type GuideParams } from './guideMessages';

const VIEW_BOX = '0 0 320 184';

type Translate = (key: GuideMessageKey, params?: GuideParams) => string;

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function clampStep(topic: GuidedDemoTopic, step: number): number {
  const max = stepCount(topic) - 1;
  const requested = Math.trunc(Number(step));
  if (Number.isNaN(requested)) return 0;
  return Math.min(max, Math.max(0, requested));
}

function pointer(x: number, y: number): string {
  return `<g transform="translate(${x} ${y})"><path class="gd-s-cursor gd-anim-pointer" d="M0 0 L0 14 L3.6 10.4 L6.2 16 L8.6 15 L6 9.6 L10.6 9.6 Z"/></g>`;
}

function ring(cx: number, cy: number, r: number): string {
  return `<circle class="gd-s-ring gd-anim-ring" cx="${cx}" cy="${cy}" r="${r}"/>`;
}

// ---------- workspace: open a room row, or add one with New space ----------

function workspaceScene(step: number, t: Translate): string {
  const selectedRow = step >= 1;
  const preview =
    step === 0
      ? `<rect class="gd-s-dash" x="202" y="48" width="94" height="88" rx="6"/>
         <text class="gd-t-3" x="249" y="96" text-anchor="middle">${esc(t('gd.svg.selectRoom'))}</text>`
      : step === 1
        ? `<rect class="gd-s-panel-2" x="202" y="48" width="94" height="88" rx="6"/>
           <rect class="gd-s-ghost" x="216" y="66" width="18" height="14" rx="2"/>
           <rect class="gd-s-accent" x="238" y="76" width="18" height="14" rx="2"/>
           <rect class="gd-s-ghost" x="260" y="64" width="18" height="14" rx="2"/>
           <text class="gd-t-accent" x="249" y="127" text-anchor="middle">${esc(t('gd.svg.roomOpen'))}</text>`
        : `<rect class="gd-s-accent-dash" x="202" y="48" width="94" height="88" rx="6"/>
           <path class="gd-s-accent-line" d="M249 82 v20 M239 92 h20"/>
           <text class="gd-t-accent" x="249" y="127" text-anchor="middle">${esc(t('gd.svg.newRoom'))}</text>`;
  const addedRow =
    step === 2
      ? `<g class="gd-anim-rise">
           <rect class="gd-s-accent-dash" x="20" y="126" width="142" height="30" rx="4"/>
           <path class="gd-s-accent-line" d="M32 136 v10 M27 141 h10"/>
           <text class="gd-t-accent" x="44" y="145">${esc(t('gd.svg.newRoom'))}</text>
         </g>`
      : '';
  const openArrow =
    step === 1
      ? `<path class="gd-s-accent-line gd-anim-draw" d="M164 69 H187 M182 64.5 L187 69 L182 73.5"/>`
      : '';
  const pointerLayer =
    step === 1 ? `${ring(140, 69, 8)}${pointer(133, 62)}` : step === 2 ? `${ring(137, 29, 10)}${pointer(163, 34)}` : '';
  return `
    <rect class="gd-s-panel" x="12" y="12" width="168" height="160" rx="6"/>
    <text class="gd-t" x="24" y="33">${esc(t('gd.svg.workspace'))}</text>
    <rect class="gd-s-btn" x="104" y="19" width="66" height="20" rx="4"/>
    <text class="gd-s-btn-text" x="137" y="32.5" text-anchor="middle">${esc(t('gd.svg.newSpace'))}</text>
    <line class="gd-s-line" x1="22" y1="46" x2="170" y2="46"/>
    <rect class="${selectedRow ? 'gd-s-sel' : 'gd-s-row'}" x="20" y="54" width="142" height="30" rx="4"/>
    <text class="${selectedRow ? 'gd-t' : 'gd-t-2'}" x="30" y="73">${esc(t('gd.svg.builtInRoom'))}</text>
    <rect class="gd-s-row" x="20" y="90" width="142" height="30" rx="4"/>
    <text class="gd-t-2" x="30" y="109">${esc(t('gd.svg.roomB'))}</text>
    ${addedRow}
    <rect class="gd-s-panel" x="190" y="12" width="118" height="160" rx="6"/>
    <text class="gd-mono" x="202" y="30">${esc(t('gd.svg.roomView'))}</text>
    ${preview}
    ${openArrow}
    ${pointerLayer}
  `;
}

// ---------- building: fictional tower, floor bar, room selection ----------

function buildingScene(step: number, t: Translate): string {
  const floors = [
    { key: 'gd.svg.floorTag4' as const, y: 51 },
    { key: 'gd.svg.floorTag3' as const, y: 85 },
    { key: 'gd.svg.floorTag2' as const, y: 119 },
    { key: 'gd.svg.floorTag1' as const, y: 153 },
  ];
  const floorHighlight =
    step >= 1 ? `<rect class="gd-s-sel" x="35" y="100" width="58" height="30" rx="3"/>` : '';
  const floorLabels = floors
    .map((floor) => {
      const active = step >= 1 && floor.key === 'gd.svg.floorTag2';
      return `<text class="${active ? 'gd-t-accent' : 'gd-t-2'}" x="64" y="${floor.y}" text-anchor="middle">${esc(t(floor.key))}</text>`;
    })
    .join('');
  const floorButtons = [148, 188, 228, 268]
    .map((x, index) => {
      const active = step >= 1 && index === 1;
      return `<rect class="${active ? 'gd-s-sel' : 'gd-s-ghost'}" x="${x}" y="26" width="34" height="24" rx="4"/>
        <text class="${active ? 'gd-t-accent' : 'gd-t-2'}" x="${x + 17}" y="41" text-anchor="middle">${index + 1}</text>`;
    })
    .join('');
  const floorView =
    step === 0
      ? `<text class="gd-t-2" x="160" y="78">${esc(t('gd.svg.pickFloor'))}</text>
         <rect class="gd-s-dash" x="160" y="90" width="136" height="58" rx="4"/>
         <text class="gd-t-3" x="228" y="123" text-anchor="middle">${esc(t('gd.svg.floorView'))}</text>`
      : step === 1
        ? `<text class="gd-t" x="160" y="78">${esc(t('gd.svg.floor2'))}</text>
           <rect class="gd-s-ghost" x="160" y="88" width="62" height="36" rx="4"/>
           <text class="gd-t-2" x="191" y="110" text-anchor="middle">2A</text>
           <rect class="gd-s-ghost" x="234" y="88" width="62" height="36" rx="4"/>
           <text class="gd-t-2" x="265" y="110" text-anchor="middle">2B</text>
           <text class="gd-t-accent" x="160" y="148">${esc(t('gd.svg.selectedFloor2'))}</text>`
        : `<text class="gd-t" x="160" y="78">${esc(t('gd.svg.floor2'))}</text>
           <rect class="gd-s-sel" x="160" y="88" width="62" height="36" rx="4"/>
           <text class="gd-t-accent" x="191" y="110" text-anchor="middle">2A</text>
           <rect class="gd-s-ghost" x="234" y="88" width="62" height="36" rx="4"/>
           <text class="gd-t-2" x="265" y="110" text-anchor="middle">2B</text>
           <text class="gd-t-accent" x="160" y="148">${esc(t('gd.svg.selectedFloorRoom'))}</text>`;
  const pointerLayer =
    step === 1 ? `${ring(205, 38, 11)}${pointer(193, 44)}` : step === 2 ? `${ring(191, 106, 12)}${pointer(166, 94)}` : '';
  return `
    <text class="gd-mono" x="16" y="20">${esc(t('gd.svg.fictionalTower'))}</text>
    <rect class="gd-s-panel" x="32" y="30" width="64" height="136" rx="4"/>
    <line class="gd-s-line" x1="32" y1="64" x2="96" y2="64"/>
    <line class="gd-s-line" x1="32" y1="98" x2="96" y2="98"/>
    <line class="gd-s-line" x1="32" y1="132" x2="96" y2="132"/>
    ${floorHighlight}
    ${floorLabels}
    <text class="gd-mono" x="148" y="20">${esc(t('gd.svg.floorBar'))}</text>
    ${floorButtons}
    <rect class="gd-s-panel" x="148" y="58" width="160" height="108" rx="6"/>
    ${floorView}
    ${pointerLayer}
  `;
}

// ---------- city: fictional Northspar campus, logical Signal → Aster link ----------

interface CampusBuilding {
  id: string;
  x: number;
  width: number;
  top: number;
  style?: 'dishes' | 'barrel' | 'stepped' | 'highrise';
}

const CAMPUS_BUILDINGS: readonly CampusBuilding[] = [
  { id: 'relay', x: 16, width: 22, top: 118 },
  { id: 'grid', x: 42, width: 24, top: 112 },
  { id: 'archive', x: 70, width: 20, top: 86 },
  { id: 'clinic', x: 94, width: 24, top: 108 },
  { id: 'transit', x: 122, width: 30, top: 122, style: 'barrel' },
  { id: 'signal', x: 160, width: 22, top: 98, style: 'dishes' },
  { id: 'permit', x: 186, width: 20, top: 114, style: 'stepped' },
  { id: 'aster', x: 214, width: 24, top: 54, style: 'highrise' },
];

function campusBuilding(building: CampusBuilding, highlighted: boolean, t: Translate): string {
  const base = 148;
  const height = base - building.top;
  const body = highlighted ? 'gd-s-sel' : 'gd-s-panel-2';
  const windowClass = highlighted ? 'gd-s-window-on' : 'gd-s-window';
  const rows = Math.max(1, Math.floor(height / 16));
  const rowsMarkup = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: building.width >= 24 ? 2 : 1 }, (__, col) =>
      `<rect class="${windowClass}" x="${building.x + 6 + col * 9}" y="${building.top + 10 + row * 14}" width="5" height="6" rx="1"/>`,
    ).join(''),
  ).join('');
  let detail = '';
  if (building.style === 'dishes') {
    detail = `<path class="gd-s-line" d="M${building.x + 11} ${building.top} v-16"/>
      <ellipse class="gd-s-sel" cx="${building.x + 6}" cy="${building.top - 20}" rx="8" ry="4" transform="rotate(-28 ${building.x + 6} ${building.top - 20})"/>`;
  } else if (building.style === 'barrel') {
    detail = `<path class="gd-s-dash" d="M${building.x} ${building.top} q15 -12 30 0"/>`;
  } else if (building.style === 'stepped') {
    detail = `<path class="gd-s-ghost" d="M${building.x + 4} ${building.top - 6} h12 v6 M${building.x + 8} ${building.top - 12} h4 v6"/>`;
  } else if (building.style === 'highrise') {
    detail = `<path class="gd-s-line" d="M${building.x + 12} ${building.top} v-20"/>
      <circle class="gd-s-accent" cx="${building.x + 12}" cy="${building.top - 22}" r="2.5"/>`;
  }
  const label =
    building.id === 'signal'
      ? `<text class="${highlighted ? 'gd-t-accent' : 'gd-t-2'}" x="${building.x + building.width / 2}" y="170" text-anchor="middle">${esc(t('gd.svg.siteA'))}</text>`
      : building.id === 'aster'
        ? `<text class="${highlighted ? 'gd-t-accent' : 'gd-t-2'}" x="${building.x + building.width / 2}" y="170" text-anchor="middle">${esc(t('gd.svg.siteB'))}</text>`
        : '';
  return `<rect class="${body}" x="${building.x}" y="${building.top}" width="${building.width}" height="${height}" rx="3"/>
    ${detail}${rowsMarkup}${label}`;
}

function cityScene(step: number, t: Translate): string {
  const selected = step >= 1;
  const linked = step >= 2;
  const linkPath = 'M171 98 Q198 74 226 54';
  const link = linked
    ? `<path class="gd-s-accent-line gd-anim-draw" d="${linkPath}"/>
       <polygon class="gd-s-accent" points="226,54 218,55 222,62"/>
       <circle class="gd-s-accent" cx="171" cy="98" r="3"/>`
    : `<path class="gd-s-dash" d="${linkPath}"/>`;
  const banner =
    step === 2
      ? `<rect class="gd-s-panel-2" x="14" y="10" width="292" height="26" rx="4"/>
         <text class="gd-t" x="26" y="27">${esc(t('gd.svg.selectedLink', { siteA: t('gd.svg.siteA'), siteB: t('gd.svg.siteB') }))} · L39</text>`
      : step === 1
        ? `<rect class="gd-s-sel" x="14" y="10" width="52" height="22" rx="4"/>
           <text class="gd-t-accent" x="40" y="24.5" text-anchor="middle">Probe</text>
           <rect class="gd-s-sel" x="72" y="10" width="76" height="22" rx="4"/>
           <text class="gd-t-accent" x="110" y="24.5" text-anchor="middle">02:00–05:30</text>`
        : '';
  const campusLabel = `<text class="gd-mono" x="16" y="180">${esc(t('gd.svg.campus'))}</text>`;
  const pointerLayer =
    step === 1
      ? `${ring(110, 21, 10)}${pointer(136, 20)}`
      : step === 2
        ? `${ring(201, 74, 9)}${pointer(194, 68)}`
        : '';
  return `
    ${banner}
    ${campusLabel}
    ${CAMPUS_BUILDINGS.map((building) =>
      campusBuilding(building, selected && (building.id === 'signal' || building.id === 'aster'), t),
    ).join('')}
    ${link}
    ${pointerLayer}
  `;
}

// ---------- logs: synthetic local sample preview, memory only ----------

function logsRow(y: number, type: string, severity: string, marked: boolean): string {
  return `
    <rect class="gd-s-panel-2" x="148" y="${y}" width="148" height="22" rx="3"/>
    <rect class="${marked ? 'gd-s-marker' : 'gd-s-marker-muted'}" x="156" y="${y + 8}" width="6" height="6"/>
    <text class="gd-mono-2" x="168" y="${y + 15}">${type}</text>
    <text class="gd-t-3" x="288" y="${y + 15}" text-anchor="end">${severity}</text>
  `;
}

function logsScene(step: number, t: Translate): string {
  const localOnly = step === 2;
  const preview =
    step === 0
      ? `<rect class="gd-s-dash" x="148" y="42" width="148" height="88" rx="4"/>
         <text class="gd-t-3" x="222" y="89" text-anchor="middle">${esc(t('gd.svg.previewHere'))}</text>`
      : `${logsRow(42, 'port_scan', 'medium', false)}
         ${logsRow(70, 'phishing', 'high', true)}
         ${logsRow(98, 'anomaly', 'low', false)}
         <rect class="gd-s-ghost" x="148" y="124" width="40" height="20" rx="3"/>
         <text class="gd-t-3" x="168" y="137.5" text-anchor="middle">${esc(t('gd.svg.type'))}</text>
         <rect class="gd-s-sel" x="192" y="124" width="52" height="20" rx="3"/>
         <text class="gd-t-accent" x="218" y="137.5" text-anchor="middle">${esc(t('gd.svg.severity'))}</text>
         <rect class="gd-s-ghost" x="248" y="124" width="48" height="20" rx="3"/>
         <text class="gd-t-3" x="272" y="137.5" text-anchor="middle">${esc(t('gd.svg.match'))}</text>`;
  const memoryChip = localOnly
    ? `<rect class="gd-s-sel" x="22" y="114" width="92" height="22" rx="4"/>
       <text class="gd-t-accent" x="68" y="128.5" text-anchor="middle">${esc(t('gd.svg.localOnly'))}</text>`
    : `<rect class="gd-s-ghost" x="22" y="114" width="92" height="22" rx="4"/>
       <text class="gd-t-2" x="68" y="128.5" text-anchor="middle">${esc(t('gd.svg.browserMemory'))}</text>`;
  const lockBar = localOnly
    ? `<g class="gd-anim-rise">
         <rect class="gd-s-panel-2" x="12" y="160" width="296" height="18" rx="4"/>
         <rect class="gd-s-accent" x="23" y="169" width="8" height="6" rx="1"/>
         <path class="gd-s-accent-line" d="M25 169 v-2 a2 2 0 0 1 4 0 v2"/>
         <text class="gd-t-2 gd-s-lock" x="38" y="172">${esc(t('gd.svg.nothingUploaded'))}</text>
       </g>`
    : '';
  const pointerLayer = step === 0 ? `${ring(68, 56, 14)}${pointer(100, 44)}` : step === 1 ? `${ring(218, 134, 10)}${pointer(240, 126)}` : '';
  return `
    <rect class="gd-s-panel" x="12" y="12" width="112" height="140" rx="6"/>
    <text class="gd-t" x="24" y="32">${esc(t('gd.svg.logs'))}</text>
    <rect class="gd-s-btn" x="22" y="42" width="92" height="28" rx="4"/>
    <text class="gd-s-btn-text" x="68" y="59.5" text-anchor="middle">${esc(t('gd.svg.loadSample'))}</text>
    <text class="gd-t-3" x="22" y="90">${esc(t('gd.svg.orChooseFile'))}</text>
    <line class="gd-s-line" x1="22" y1="102" x2="114" y2="102"/>
    ${memoryChip}
    <rect class="gd-s-panel" x="136" y="12" width="172" height="140" rx="6"/>
    <text class="gd-mono" x="148" y="30">${esc(t('gd.svg.preview'))}</text>
    <text class="gd-mono" x="296" y="30" text-anchor="end">${esc(t('gd.svg.localLabel'))}</text>
    ${preview}
    ${lockBar}
    ${pointerLayer}
  `;
}

// ---------- replay: recorded demo transport and scrub bar ----------

const REPLAY_TICKS = [0.06, 0.14, 0.24, 0.33, 0.42, 32 / 59, 0.64, 0.75, 0.86, 0.94];
const TRACK_START = 20;
const TRACK_WIDTH = 280;

function trackX(fraction: number): number {
  return Math.round((TRACK_START + TRACK_WIDTH * fraction) * 10) / 10;
}

function replayScene(step: number, t: Translate): string {
  const playing = step === 1;
  const scrubbed = step === 2;
  const playIcon = playing
    ? `<rect class="gd-s-accent" x="26" y="56" width="4" height="16" rx="1"/>
       <rect class="gd-s-accent" x="34" y="56" width="4" height="16" rx="1"/>`
    : `<path class="gd-s-accent" d="M27 56 L27 72 L40 64 Z"/>`;
  const ticks = REPLAY_TICKS.map((fraction) => {
    const x = trackX(fraction);
    const at32 = Math.abs(fraction - 32 / 59) < 0.001;
    if (at32 && scrubbed) {
      return `<line class="gd-s-accent-line" x1="${x}" y1="101" x2="${x}" y2="119"/>`;
    }
    return `<line class="gd-s-line" x1="${x}" y1="103" x2="${x}" y2="117"/>`;
  }).join('');
  const progress = scrubbed
    ? `<line class="gd-s-progress gd-anim-draw" x1="${TRACK_START}" y1="110" x2="${trackX(32 / 59)}" y2="110"/>`
    : playing
      ? `<line class="gd-s-progress gd-anim-draw" x1="${TRACK_START}" y1="110" x2="${trackX(12 / 59)}" y2="110"/>`
      : '';
  const handle = scrubbed
    ? `<rect class="gd-s-accent gd-anim-slide" x="168" y="95" width="8" height="30" rx="4"/>`
    : playing
      ? `<rect class="gd-s-accent gd-anim-slide" x="74" y="97" width="6" height="26" rx="3"/>`
      : `<rect class="gd-s-window" x="17" y="99" width="6" height="22" rx="3"/>`;
  const timeText = scrubbed ? '00:32 / 00:59' : playing ? '00:12 / 00:59' : '00:00 / 00:59';
  const timeClass = scrubbed ? 'gd-mono-accent' : 'gd-mono-2';
  const pausedLabel = scrubbed ? `<text class="gd-t-accent" x="306" y="90" text-anchor="end">${esc(t('gd.svg.pausedAt'))}</text>` : '';
  const scrubLabel = scrubbed ? `<text class="gd-t-accent" x="${trackX(32 / 59)}" y="140" text-anchor="middle">${esc(t('gd.svg.seconds32'))}</text>` : '';
  const pointerLayer =
    step === 0
      ? `${ring(90, 24, 10)}${pointer(104, 27)}`
      : playing
        ? `${ring(32, 64, 14)}${pointer(40, 68)}`
        : `${pointer(178, 98)}`;
  return `
    <rect class="gd-s-ghost" x="14" y="12" width="46" height="24" rx="4"/>
    <text class="gd-t-2" x="37" y="27.5" text-anchor="middle">${esc(t('gd.svg.live'))}</text>
    <rect class="gd-s-sel" x="64" y="12" width="52" height="24" rx="4"/>
    <text class="gd-t-accent" x="90" y="27.5" text-anchor="middle">${esc(t('gd.svg.demo'))}</text>
    <rect class="gd-s-ghost" x="120" y="12" width="58" height="24" rx="4"/>
    <text class="gd-t-2" x="149" y="27.5" text-anchor="middle">${esc(t('gd.svg.history'))}</text>
    <rect class="gd-s-ghost" x="230" y="12" width="76" height="24" rx="4"/>
    <text class="gd-mono" x="268" y="27" text-anchor="middle">${esc(t('gd.svg.simulatedDemo'))}</text>
    <rect class="${playing ? 'gd-s-sel' : 'gd-s-ghost'}" x="14" y="48" width="36" height="32" rx="5"/>
    ${playIcon}
    <rect class="gd-s-ghost" x="58" y="54" width="28" height="20" rx="4"/>
    <text class="gd-t-2" x="72" y="67.5" text-anchor="middle">1x</text>
    <text class="${timeClass}" x="306" y="68" text-anchor="end">${timeText}</text>
    ${pausedLabel}
    <line class="gd-s-track" x1="${TRACK_START}" y1="110" x2="${TRACK_START + TRACK_WIDTH}" y2="110"/>
    ${ticks}
    ${progress}
    ${handle}
    <text class="gd-mono" x="${TRACK_START}" y="140">00:00</text>
    <text class="gd-mono" x="${TRACK_START + TRACK_WIDTH}" y="140" text-anchor="end">00:59</text>
    ${scrubLabel}
    ${pointerLayer}
  `;
}

const SCENES: Record<GuidedDemoTopic, (step: number, t: Translate) => string> = {
  workspace: workspaceScene,
  building: buildingScene,
  city: cityScene,
  logs: logsScene,
  replay: replayScene,
};

/** The full `<svg>` markup for one topic/step. Unknown topics and out-of-range steps clamp. */
export function guidedDemoScene(
  topic: GuidedDemoTopic,
  step: number,
  locale: Locale = getLocale(),
): string {
  const resolved = GUIDED_DEMO_TOPICS.includes(topic) ? topic : 'workspace';
  const t: Translate = (key, params) => guideText(key, locale, params);
  const body = SCENES[resolved](clampStep(resolved, step), t);
  return `<svg class="gd-svg" viewBox="${VIEW_BOX}" role="presentation" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
}
