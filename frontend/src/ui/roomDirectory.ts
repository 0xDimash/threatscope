/**
 * Pure model and search for the Room placed-device directory. No DOM, no API calls.
 *
 * Rows come only from the components already loaded for the current Room layout. A bound asset
 * contributes its already-loaded human-readable inventory name when there is one; missing
 * inventory or a blank name shows "Binding unavailable" instead of falling back to an asset id.
 * Raw component ids stay internal (`componentId`) for exact scene selection and are never part of
 * visible labels or `searchText`.
 */
import { COMPONENT_KINDS, type ComponentKind, type RoomComponent } from '../scene/componentKinds';
import type { Asset } from '../types/contract';
import { componentKindLabel } from './editorUiMessages';
import { getLocale, type Locale } from '../i18n';

export const ROOM_DIRECTORY_LIMIT = 64;
export const BOUND_LABEL = 'Bound';
export const BOUND_NAME_UNAVAILABLE_LABEL = 'Bound · name unavailable';
export const UNBOUND_LABEL = 'Unbound';
export const BINDING_UNAVAILABLE_LABEL = 'Binding unavailable';

export type RoomDirectoryBinding = 'bound' | 'unbound' | 'unavailable';

export interface RoomDirectoryEntry {
  /** Stable component id, used only to select the exact placed component. */
  componentId: string;
  kind: ComponentKind;
  kindLabel: string;
  /** Loaded human-readable asset name, or null when unbound/unavailable/blank. */
  name: string | null;
  /** Visible heading: human asset name, else human kind label (+ stable duplicate ordinal). */
  label: string;
  /** Visible secondary line: kind/ordinal when a name is present, plus binding state. */
  detail: string;
  binding: RoomDirectoryBinding;
  bindingLabel: string;
  /** 1-based layout-order ordinal among rows with the same kind and visible base name. */
  ordinal: number;
  duplicateCount: number;
  /** Normalized human-visible kind/name text only; never contains raw ids or binding words. */
  searchText: string;
}

export interface RoomDirectoryResult {
  entries: RoomDirectoryEntry[];
  total: number;
  matches: number;
  shown: number;
  truncated: boolean;
  query: string;
  hasQuery: boolean;
}

function clean(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function normalizeRoomSearchText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function kindLabelOf(kind: unknown, locale: Locale): string {
  if (typeof kind === 'string' && Object.prototype.hasOwnProperty.call(COMPONENT_KINDS, kind)) {
    return componentKindLabel(kind, locale);
  }
  return 'Device';
}

function assetIndex(assets: readonly Asset[] | null | undefined): Map<string, Asset> {
  const index = new Map<string, Asset>();
  if (!Array.isArray(assets)) return index;
  for (const asset of assets) {
    if (!asset || typeof asset !== 'object') continue;
    const id = clean(asset.id);
    if (id && !index.has(id)) index.set(id, asset);
  }
  return index;
}

function isIPv4Literal(value: string): boolean {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value)) return false;
  return value.split('.').every((part) => Number(part) <= 255);
}

function isIPv6Literal(value: string): boolean {
  if (!value.includes(':')) return false;
  try {
    new URL(`http://[${value}]/`);
    return true;
  } catch {
    return false;
  }
}

/**
 * Legacy data sometimes stores a raw identifier or IP in `name`. That is not a human-readable
 * name: treat it as unavailable so the directory falls back to the kind label without exposing
 * the raw value in visible text or search.
 */
function isRawIdentifierName(
  name: string,
  asset: Asset | undefined,
  assetId: string,
  componentId: string,
): boolean {
  if (isIPv4Literal(name) || isIPv6Literal(name)) return true;
  const lower = name.toLowerCase();
  const raw = [clean(asset?.id), assetId, clean(asset?.ip), componentId]
    .filter(Boolean)
    .map((value) => value.toLowerCase());
  return raw.includes(lower);
}

interface RawEntry {
  componentId: string;
  kind: ComponentKind;
  kindLabel: string;
  englishKindLabel: string;
  name: string | null;
  binding: RoomDirectoryBinding;
  bindingLabel: string;
  baseName: string;
  groupKey: string;
}

/**
 * Builds the directory rows in layout order. Malformed entries are skipped; duplicate component
 * ids keep their first valid occurrence so selection stays unambiguous.
 */
export function roomDirectoryEntries(
  components: readonly RoomComponent[] | null | undefined,
  assets: readonly Asset[] | null | undefined,
  locale: Locale = getLocale(),
): RoomDirectoryEntry[] {
  if (!Array.isArray(components)) return [];
  const index = assetIndex(assets);
  const raw: RawEntry[] = [];
  const seenIds = new Set<string>();
  for (const candidate of components) {
    if (!candidate || typeof candidate !== 'object') continue;
    const componentId = clean((candidate as { id?: unknown }).id);
    if (!componentId || seenIds.has(componentId)) continue;
    seenIds.add(componentId);
    const kind = (candidate as { kind?: unknown }).kind as ComponentKind;
    const kindLabel = kindLabelOf(kind, locale);
    const englishKindLabel = kindLabelOf(kind, 'en');
    const rawAssetId = (candidate as { asset_id?: unknown }).asset_id;
    const assetId = typeof rawAssetId === 'string' ? rawAssetId.trim() : '';
    let binding: RoomDirectoryBinding;
    let bindingLabel: string;
    let name: string | null = null;
    if (!assetId) {
      binding = 'unbound';
      bindingLabel = UNBOUND_LABEL;
    } else {
      const asset = index.get(assetId);
      if (asset) {
        const assetName = clean(asset.name);
        binding = 'bound';
        if (assetName && !isRawIdentifierName(assetName, asset, assetId, componentId)) {
          bindingLabel = BOUND_LABEL;
          name = assetName;
        } else {
          bindingLabel = BOUND_NAME_UNAVAILABLE_LABEL;
        }
      } else {
        binding = 'unavailable';
        bindingLabel = BINDING_UNAVAILABLE_LABEL;
      }
    }
    const baseName = name ?? kindLabel;
    raw.push({
      componentId,
      kind,
      kindLabel,
      englishKindLabel,
      name,
      binding,
      bindingLabel,
      baseName,
      groupKey: `${String(kind)}\u0000${baseName}`,
    });
  }

  const totals = new Map<string, number>();
  for (const entry of raw) totals.set(entry.groupKey, (totals.get(entry.groupKey) ?? 0) + 1);
  const ordinals = new Map<string, number>();
  return raw.map((entry) => {
    const duplicateCount = totals.get(entry.groupKey) ?? 1;
    const ordinal = (ordinals.get(entry.groupKey) ?? 0) + 1;
    ordinals.set(entry.groupKey, ordinal);
    const duplicateText = duplicateCount > 1 ? `${ordinal} of ${duplicateCount}` : '';
    const label = entry.name ?? (duplicateText ? `${entry.kindLabel} ${duplicateText}` : entry.kindLabel);
    const kindDetail = entry.name
      ? [entry.kindLabel, duplicateText].filter(Boolean).join(' ')
      : '';
    const detail = [kindDetail, entry.bindingLabel].filter(Boolean).join(' · ');
    const searchParts = [entry.kindLabel];
    if (entry.englishKindLabel !== entry.kindLabel) searchParts.push(entry.englishKindLabel);
    if (entry.name) searchParts.push(entry.name);
    const searchText = normalizeRoomSearchText(searchParts.join(' '));
    return {
      componentId: entry.componentId,
      kind: entry.kind,
      kindLabel: entry.kindLabel,
      name: entry.name,
      label,
      detail,
      binding: entry.binding,
      bindingLabel: entry.bindingLabel,
      ordinal,
      duplicateCount,
      searchText,
    };
  });
}

/** Filters the already-built rows by human-visible kind/name/ordinal text and applies a row cap. */
export function queryRoomDirectory(
  entries: readonly RoomDirectoryEntry[] | null | undefined,
  query: unknown,
  limit = ROOM_DIRECTORY_LIMIT,
): RoomDirectoryResult {
  const rows = Array.isArray(entries) ? entries : [];
  const rawQuery = typeof query === 'string' ? query.trim() : '';
  const normalized = normalizeRoomSearchText(rawQuery);
  const tokens = normalized ? [...new Set(normalized.split(' ').filter(Boolean))] : [];
  const hasQuery = rawQuery.length > 0;
  const matching = !hasQuery
    ? rows
    : tokens.length === 0
      ? []
      : rows.filter((entry) => tokens.every((token) => entry.searchText.includes(token)));
  const max = Number.isFinite(limit) && limit >= 0 ? Math.floor(limit) : ROOM_DIRECTORY_LIMIT;
  const shown = matching.slice(0, max);
  return {
    entries: shown,
    total: rows.length,
    matches: matching.length,
    shown: shown.length,
    truncated: matching.length > shown.length,
    query: rawQuery,
    hasQuery,
  };
}
