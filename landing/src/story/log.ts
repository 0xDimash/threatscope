/**
 * The opening page of log text, laid out in world units. The same layout is painted flat before the 3D
 * starts, used as the texture on the city's roofs, and gives every word its building.
 */
import { EVENTS } from '../data';

export interface Token {
  text: string;
  /** Left edge and row centre. */
  x: number;
  z: number;
  w: number;
  /** Index of the recorded event, or -1 for an ordinary line. */
  event: number;
}

export const PAGE = { width: 110, depth: 92, char: 0.6, pitch: 2, word: 1.16 };
const COLUMNS = 3;
const ROWS = PAGE.depth / PAGE.pitch;

export function random(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Everyday traffic, written for this page. It is what an attack hides in. */
const ORDINARY = [
  ['dns_query', 'resolver', 'ok'], ['login', 'mail-server', 'accepted'], ['http_get', 'open-data-portal', '200'],
  ['backup', 'storage-02', 'finished'], ['print_job', 'floor-3', 'queued'], ['time_sync', 'ntp-01', 'ok'],
  ['http_get', 'egov-portal', '200'], ['session_end', 'akimat-portal', 'timeout'], ['dhcp_lease', 'wifi-guest', 'renewed'],
  ['update_check', 'workstation-41', 'current'], ['file_open', 'shared-drive', 'read'], ['http_post', 'egov-portal', '201'],
  ['heartbeat', 'transit-onay', 'ok'], ['camera_ping', 'cctv-network', 'ok'], ['login', 'akimat-portal', 'accepted'],
  ['cert_check', 'egov-gateway', 'valid'],
];

const stamp = (t: number): string => `00:${t.toFixed(1).padStart(4, '0')}`;

export function layoutLog(): { tokens: Token[]; lines: number } {
  const rnd = random(4021);
  const lines = ROWS * COLUMNS;
  const entries = EVENTS.map((e, i) => ({
    t: e.t,
    event: i,
    words: [stamp(e.t), e.type, e.srcIp ?? 'internal', e.dstAsset.replace('asset-', '')],
  }));
  while (entries.length < lines) {
    const [verb, target, result] = ORDINARY[Math.floor(rnd() * ORDINARY.length)];
    const t = rnd() * 59.8;
    entries.push({
      t,
      event: -1,
      words: [stamp(t), verb, `10.${10 + Math.floor(rnd() * 3) * 10}.${Math.floor(rnd() * 6)}.${20 + Math.floor(rnd() * 200)}`, target, result],
    });
  }
  entries.sort((a, b) => a.t - b.t);

  const tokens: Token[] = [];
  const column = PAGE.width / COLUMNS;
  entries.forEach((entry, i) => {
    let x = -PAGE.width / 2 + (i % COLUMNS) * column + 0.6;
    const z = -PAGE.depth / 2 + (Math.floor(i / COLUMNS) + 0.5) * PAGE.pitch;
    const end = x + column - 1.2;
    for (const text of entry.words) {
      const w = text.length * PAGE.char;
      if (x + w > end) break;
      tokens.push({ text, x, z, w, event: entry.event });
      x += w + PAGE.char;
    }
  });
  return { tokens, lines };
}

/** Paint the page with the current transform in world units. `mark` colours the attack lines. */
export function paintLog(g: CanvasRenderingContext2D, tokens: Token[], ink: string, mark = ink): void {
  // Size the type once so a character is exactly PAGE.char wide, whatever the font's own advance is.
  g.font = '500 1px "Geist Mono", ui-monospace, Menlo, monospace';
  g.save();
  g.font = '500 100px "Geist Mono", ui-monospace, Menlo, monospace';
  const size = (PAGE.char * 100) / (g.measureText('0000000000').width / 10);
  g.restore();
  g.textBaseline = 'alphabetic';
  for (const t of tokens) {
    g.save();
    g.translate(t.x, t.z + size * 0.34);
    g.scale(size / 100, size / 100);
    g.font = '500 100px "Geist Mono", ui-monospace, Menlo, monospace';
    g.fillStyle = t.event >= 0 ? mark : ink;
    g.fillText(t.text, 0, 0);
    g.restore();
  }
}
