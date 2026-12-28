import type { Asset, Endpoint, SecurityEvent } from '../types/contract';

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

/** Accessible name for an event row, including severity and target (the dot is shape-only). */
export function eventRowLabel(
  event: Pick<SecurityEvent, 'type' | 'severity' | 'dst'>,
  index: AssetIndex,
): string {
  const severity = typeof event.severity === 'string' && event.severity.trim() ? event.severity.trim() : 'unknown severity';
  return `${textOrDash(event.type)} · ${severity} · ${dstLabel(event.dst, index)}`;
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
