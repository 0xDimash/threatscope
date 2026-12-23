/**
 * The recorded scenario and the city inventory, read from the platform's own files so the page
 * cannot drift from what the app replays.
 */
import scenario from '../../frontend/src/ui/demoScenario.json';
import inventory from '../../data/assets.json';

export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export interface Incident {
  /** Seconds since the first event, the same clock the app's replay shows. */
  t: number;
  type: string;
  severity: Severity;
  srcIp: string | null;
  srcAsset: string | null;
  dstAsset: string;
  technique: string | null;
  techniqueName: string | null;
}

export interface CityAsset {
  id: string;
  name: string;
  kind: string;
  criticality: number;
  ip: string | null;
  x: number;
  z: number;
}

const start = Date.parse(scenario.events[0].ts);

export const EVENTS: Incident[] = scenario.events.map((e) => ({
  t: (Date.parse(e.ts) - start) / 1000,
  type: e.type,
  severity: e.severity as Severity,
  srcIp: e.src.ip,
  srcAsset: e.src.asset_id,
  dstAsset: e.dst.asset_id,
  technique: e.mitre?.technique_id ?? null,
  techniqueName: e.mitre?.technique ?? null,
}));

/** Length of the recording in seconds. */
export const DURATION = EVENTS[EVENTS.length - 1].t;

export const ASSETS: CityAsset[] = inventory.assets.map((a) => ({
  id: a.id,
  name: a.name,
  kind: a.kind,
  criticality: a.criticality,
  ip: a.ip ?? null,
  x: a.position.x,
  z: a.position.z,
}));

export const LINKS: Array<{ source: string; target: string }> = inventory.links;

const names = new Map(ASSETS.map((a) => [a.id, a.name]));
export const assetName = (id: string | null): string => (id && names.get(id)) || 'Outside address';

export const typeLabel = (type: string): string =>
  type === 'c2_beacon' ? 'C2 beacon' : (type[0].toUpperCase() + type.slice(1)).replace(/_/g, ' ');

export const clock = (seconds: number): string =>
  `00:${String(Math.floor(Math.max(0, seconds))).padStart(2, '0')}`;
