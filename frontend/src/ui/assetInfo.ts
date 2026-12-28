import type { Asset, Endpoint, SecurityEvent, Severity } from '../types/contract';

/** What the HUD shows for a missing or empty value. */
export const MISSING = '—';

export type AssetIndex = ReadonlyMap<string, Asset>;

/** Text for a possibly missing value: null, undefined and blank strings become `—`. */
export function textOrDash(value: unknown): string {
  if (value === null || value === undefined) return MISSING;
  const text = String(value).trim();
  return text === '' ? MISSING : text;
}

/** Id → asset lookup. Tolerates a missing inventory (mock / offline path). */
export function indexAssets(assets: readonly Asset[] | null | undefined): AssetIndex {
  const index = new Map<string, Asset>();
  for (const asset of assets ?? []) {
    if (asset && typeof asset.id === 'string') index.set(asset.id, asset);
  }
  return index;
}

/** Human-readable asset heading: the inventory name when present, else the raw id. */
export function assetTitle(asset: Asset | null | undefined, fallbackId: string): string {
  const name = asset?.name?.trim();
  return name ? name : fallbackId;
}

/** Contract event types as readable labels; unknown values are shown unchanged. */
const EVENT_TYPE_LABELS: Record<string, string> = {
  recon: 'Reconnaissance',
  port_scan: 'Port scan',
  phishing: 'Phishing',
  credential_attack: 'Credential attack',
  c2_beacon: 'C2 beacon',
  malware: 'Malware',
  lateral_movement: 'Lateral movement',
  ddos: 'DDoS',
  web_attack: 'Web attack',
  defacement: 'Defacement',
  data_exfiltration: 'Data exfiltration',
  ransomware: 'Ransomware',
  scada_intrusion: 'SCADA intrusion',
  cctv_breach: 'CCTV breach',
  policy_violation: 'Policy violation',
  anomaly: 'Anomaly',
  other: 'Other',
};

/** Readable event type, e.g. "Credential attack"; unknown types degrade to their raw value. */
export function eventTypeLabel(type: unknown): string {
  const raw = textOrDash(type);
  return EVENT_TYPE_LABELS[raw] ?? raw;
}

/** Severity as text (never colour alone), with a neutral fallback for missing values. */
export function severityLabel(severity: unknown): string {
  const raw = typeof severity === 'string' ? severity.trim() : '';
  return raw || 'unknown';
}

const SEVERITY_BUCKETS: readonly Severity[] = ['critical', 'high', 'medium', 'low', 'info'];

/** Unknown or missing severities keep their label but filter/style as `info`, never disappear. */
export function severityBucket(severity: unknown): Severity {
  const raw = typeof severity === 'string' ? severity.trim() : '';
  return (SEVERITY_BUCKETS as readonly string[]).includes(raw) ? (raw as Severity) : 'info';
}

/** Accessible name for an event row, including severity and target (the dot is shape-only). */
export function eventRowLabel(
  event: Pick<SecurityEvent, 'type' | 'severity' | 'dst'>,
  index: AssetIndex,
): string {
  // Same order as the visible row: type, destination, severity (hud.ts appends the time).
  return `${eventTypeLabel(event.type)} · ${dstLabel(event.dst, index)} · ${severityLabel(event.severity)}`;
}

/** Event-row target label: mapped asset name, else host, else ip, else `—`. */
export function dstLabel(dst: Endpoint, index: AssetIndex): string {
  const mapped = dst.asset_id ? index.get(dst.asset_id)?.name : null;
  for (const candidate of [mapped, dst.host, dst.ip]) {
    if (candidate && candidate.trim() !== '') return candidate;
  }
  return MISSING;
}

/** Contract `raw_source` ids that read badly as they are. Others are shown unchanged. */
const SENSOR_NAMES = new Map([
  ['zeek', 'Zeek'], ['suricata', 'Suricata'], ['syslog', 'Syslog'], ['win_evtx', 'Windows Event Log'],
]);

/** Which sensor or log an event came from, e.g. "Windows Event Log"; `—` when missing. */
export function sensorLabel(rawSource: string | null | undefined): string {
  const id = rawSource?.trim() ?? '';
  return SENSOR_NAMES.get(id) ?? (id || MISSING);
}

export interface DetailField {
  label: string;
  /** Plain text, already `—` when missing. Unused for `tags`. */
  value: string;
  /** Present only for the tags field; empty means "render —". */
  tags?: string[];
}

/** "Fortinet FortiGate 100F"; a vendor repeated in the model ("PostgreSQL PostgreSQL") is said once. */
export function modelLabel(asset: Asset | null | undefined): string {
  const vendor = asset?.vendor?.trim() ?? '';
  const model = asset?.model?.trim() ?? '';
  return model.toLowerCase().startsWith(vendor.toLowerCase()) ? model || vendor : `${vendor} ${model}`.trim();
}

/** Shown only when recorded: most devices start without them and a wall of dashes helps nobody. */
function deviceFields(asset: Asset | null | undefined): DetailField[] {
  const model = modelLabel(asset);
  const firmware = asset?.firmware?.trim();
  return [
    ...(model ? [{ label: 'model', value: model }] : []),
    ...(firmware ? [{ label: 'version', value: firmware }] : []),
  ];
}

/** Inventory fields for the detail card, in display order. Asset may be unknown. */
export function assetFields(asset: Asset | null | undefined): DetailField[] {
  const tags = (asset?.tags ?? []).filter((t) => typeof t === 'string' && t.trim() !== '');
  const criticality = asset?.criticality;
  return [
    { label: 'name', value: textOrDash(asset?.name) },
    { label: 'kind', value: textOrDash(asset?.kind) },
    {
      label: 'criticality',
      value: typeof criticality === 'number' && Number.isFinite(criticality) ? `${criticality} / 5` : MISSING,
    },
    { label: 'district', value: textOrDash(asset?.district) },
    { label: 'ip', value: textOrDash(asset?.ip) },
    ...deviceFields(asset),
    { label: 'tags', value: tags.length ? tags.join(', ') : MISSING, tags },
  ];
}
