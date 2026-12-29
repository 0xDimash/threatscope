/**
 * Pure in-memory search for the network map. No DOM, no API calls.
 *
 * Only already-loaded assets that the map can actually draw as selectable nodes are searchable:
 * `external` and `district` synthetic nodes are excluded because they are not devices in the room.
 * Matching uses the public map labels only (device name and kind/type); IPs, interfaces, districts,
 * IDs and tags are intentionally left out.
 */
import type { Asset } from '../types/contract';

export interface NetworkSearchResult {
  assetId: string;
  name: string;
  kind: string;
  kindLabel: string;
  /** Short plain-text context under the name, e.g. "Gateway · redundant pair (2 devices)". */
  detail: string;
  redundancyGroup: string | null;
  /** Number of assets in this device's redundancy group (1 when not grouped). */
  pairSize: number;
  /** How many mapped devices share this display name. */
  duplicateNameCount: number;
  /** Stable inventory-order ordinal among rows with the same name and kind/type. */
  duplicateRowOrdinal: number;
  /** Number of mapped devices with this same name and kind/type. */
  duplicateRowCount: number;
}

export interface NetworkSearchOutcome {
  /** Trimmed raw query as typed. */
  query: string;
  normalized: string;
  results: NetworkSearchResult[];
  total: number;
  mappedDeviceCount: number;
  hasInventory: boolean;
  hasQuery: boolean;
}

export const UNNAMED_DEVICE_LABEL = 'Unnamed device';

const KIND_LABELS = new Map<string, string>([
  ['scada', 'SCADA'],
  ['server', 'Server'],
  ['gateway', 'Gateway'],
  ['db', 'Database'],
  ['service', 'Service'],
  ['cctv', 'CCTV'],
  ['external', 'External'],
  ['district', 'District'],
]);

export function normalizeNetworkSearchText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function networkKindLabel(kind: unknown): string {
  const raw = typeof kind === 'string' ? kind.trim() : '';
  if (!raw) return 'Device';
  const known = KIND_LABELS.get(raw.toLowerCase());
  if (known) return known;
  const words = raw.replace(/[_-]+/g, ' ').trim();
  if (!words) return 'Device';
  return words.replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());
}

interface IndexedDevice {
  asset: Asset;
  name: string;
  kind: string;
  kindLabel: string;
  nameNorm: string;
  nameCompact: string;
  nameTokens: string[];
  allTokens: string[];
  allCompact: string;
  redundancyGroup: string | null;
  pairSize: number;
  duplicateNameCount: number;
  duplicateRowOrdinal: number;
  duplicateRowCount: number;
  order: number;
}

function splitTokens(normalized: string): string[] {
  if (!normalized) return [];
  return [...new Set(normalized.split(' ').filter(Boolean))];
}

function cleanString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Mapped, selectable devices in stable inventory order, with duplicate ids dropped (first wins). */
export function mappedNetworkAssets(assets: readonly Asset[] | null | undefined): Asset[] {
  if (!Array.isArray(assets)) return [];
  const seen = new Set<string>();
  const mapped: Asset[] = [];
  for (const asset of assets) {
    if (!asset || typeof asset !== 'object') continue;
    const id = cleanString(asset.id);
    if (!id || seen.has(id)) continue;
    const kind = cleanString(asset.kind).toLowerCase();
    if (kind === 'external' || kind === 'district') continue;
    seen.add(id);
    mapped.push(asset);
  }
  return mapped;
}

function rowKeyOf(nameNorm: string, kindNorm: string): string {
  return `${nameNorm}\u0000${kindNorm}`;
}

function deviceName(asset: Asset): string {
  return cleanString(asset.name) || UNNAMED_DEVICE_LABEL;
}

function buildIndex(assets: readonly Asset[] | null | undefined): IndexedDevice[] {
  const mapped = mappedNetworkAssets(assets);
  const groupSizes = new Map<string, number>();
  const nameCounts = new Map<string, number>();
  const rowCounts = new Map<string, number>();
  for (const asset of mapped) {
    const group = cleanString(asset.redundancy_group);
    if (group) groupSizes.set(group, (groupSizes.get(group) ?? 0) + 1);
    const nameNorm = normalizeNetworkSearchText(deviceName(asset));
    const kindNorm = normalizeNetworkSearchText(cleanString(asset.kind).toLowerCase());
    nameCounts.set(nameNorm, (nameCounts.get(nameNorm) ?? 0) + 1);
    const rowKey = rowKeyOf(nameNorm, kindNorm);
    rowCounts.set(rowKey, (rowCounts.get(rowKey) ?? 0) + 1);
  }
  const rowOrdinals = new Map<string, number>();
  return mapped.map((asset, order) => {
    const name = deviceName(asset);
    const kind = cleanString(asset.kind).toLowerCase();
    const kindLabel = networkKindLabel(kind);
    const nameNorm = normalizeNetworkSearchText(name);
    const kindNorm = normalizeNetworkSearchText(kind);
    const rowKey = rowKeyOf(nameNorm, kindNorm);
    const duplicateRowOrdinal = (rowOrdinals.get(rowKey) ?? 0) + 1;
    rowOrdinals.set(rowKey, duplicateRowOrdinal);
    const labelNorm = normalizeNetworkSearchText(kindLabel);
    const allNorm = [nameNorm, kindNorm, labelNorm].filter(Boolean).join(' ');
    const group = cleanString(asset.redundancy_group) || null;
    return {
      asset,
      name,
      kind,
      kindLabel,
      nameNorm,
      nameCompact: nameNorm.replace(/ /g, ''),
      nameTokens: splitTokens(nameNorm),
      allTokens: splitTokens(allNorm),
      allCompact: allNorm.replace(/ /g, ''),
      redundancyGroup: group,
      pairSize: group ? (groupSizes.get(group) ?? 1) : 1,
      duplicateNameCount: nameCounts.get(nameNorm) ?? 1,
      duplicateRowOrdinal,
      duplicateRowCount: rowCounts.get(rowKey) ?? 1,
      order,
    };
  });
}

function tokensEvery(queryTokens: readonly string[], tokens: readonly string[], mode: 'prefix' | 'substring'): boolean {
  if (queryTokens.length === 0 || tokens.length === 0) return false;
  return queryTokens.every((queryToken) =>
    tokens.some((token) => (mode === 'prefix' ? token.startsWith(queryToken) : token.includes(queryToken))),
  );
}

function scoreDevice(
  device: IndexedDevice,
  queryNorm: string,
  queryCompact: string,
  queryTokens: readonly string[],
): number | null {
  if (device.nameNorm === queryNorm) return 0;
  if (device.nameNorm.startsWith(queryNorm)) return 1;
  if (tokensEvery(queryTokens, device.nameTokens, 'prefix')) return 2;
  if (tokensEvery(queryTokens, device.allTokens, 'prefix')) return 3;
  if (tokensEvery(queryTokens, device.allTokens, 'substring')) return 4;
  if (queryCompact && device.nameCompact.includes(queryCompact)) return 5;
  if (queryCompact && device.allCompact.includes(queryCompact)) return 6;
  return null;
}

function detailFor(device: IndexedDevice): string {
  const parts = [device.kindLabel];
  if (device.pairSize > 1) parts.push(`redundant pair (${device.pairSize} devices)`);
  if (device.duplicateRowCount > 1) {
    parts.push(`device ${device.duplicateRowOrdinal} of ${device.duplicateRowCount} with this name/type`);
  } else if (device.duplicateNameCount > 1) {
    parts.push(`${device.duplicateNameCount} devices share this name`);
  }
  return parts.join(' · ');
}

/**
 * Search the already-loaded inventory. The result is always per asset, even when a redundant pair
 * collapses into one logical map node; `detail` explains the pair and duplicate-name context.
 */
export function searchNetworkDevices(
  assets: readonly Asset[] | null | undefined,
  query: unknown,
): NetworkSearchOutcome {
  const index = buildIndex(assets);
  const rawQuery = typeof query === 'string' ? query.trim() : '';
  const normalized = normalizeNetworkSearchText(rawQuery);
  const hasInventory = index.length > 0;
  const hasQuery = rawQuery.length > 0;
  if (!hasQuery) {
    return {
      query: '',
      normalized: '',
      results: [],
      total: 0,
      mappedDeviceCount: index.length,
      hasInventory,
      hasQuery: false,
    };
  }
  const queryTokens = splitTokens(normalized);
  if (queryTokens.length === 0) {
    return {
      query: rawQuery,
      normalized,
      results: [],
      total: 0,
      mappedDeviceCount: index.length,
      hasInventory,
      hasQuery: true,
    };
  }
  const queryCompact = normalized.replace(/ /g, '');
  const scored: Array<{ device: IndexedDevice; score: number }> = [];
  for (const device of index) {
    const score = scoreDevice(device, normalized, queryCompact, queryTokens);
    if (score !== null) scored.push({ device, score });
  }
  scored.sort((a, b) => a.score - b.score || a.device.order - b.device.order);
  const results = scored.map(({ device }) => ({
    assetId: device.asset.id,
    name: device.name,
    kind: device.kind,
    kindLabel: device.kindLabel,
    detail: detailFor(device),
    redundancyGroup: device.redundancyGroup,
    pairSize: device.pairSize,
    duplicateNameCount: device.duplicateNameCount,
    duplicateRowOrdinal: device.duplicateRowOrdinal,
    duplicateRowCount: device.duplicateRowCount,
  }));
  return {
    query: rawQuery,
    normalized,
    results,
    total: results.length,
    mappedDeviceCount: index.length,
    hasInventory,
    hasQuery: true,
  };
}
