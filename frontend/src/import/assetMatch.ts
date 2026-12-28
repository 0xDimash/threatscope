import type { Asset } from '../types/contract';
import type { AssetMatch, MatchBasis } from './types';
import { normalizeIp, normalizeLabel } from './validate';

export interface EndpointLookup {
  ip: string | null;
  host: string | null;
  assetId: string | null;
}

interface IndexedAsset {
  id: string;
  displayName: string;
  label: string;
}

export interface AssetIndex {
  assets: IndexedAsset[];
  byId: Map<string, IndexedAsset[]>;
  byIp: Map<string, IndexedAsset[]>;
  byInterface: Map<string, IndexedAsset[]>;
  byLabel: Map<string, IndexedAsset[]>;
}

function add(map: Map<string, IndexedAsset[]>, key: string, asset: IndexedAsset): void {
  if (!key) return;
  const list = map.get(key);
  if (list) list.push(asset);
  else map.set(key, [asset]);
}

function uniqueDisplayNames(assets: readonly Asset[]): Map<Asset, string> {
  const valid = assets.filter(
    (asset): asset is Asset =>
      typeof asset === 'object' && asset !== null && typeof asset.id === 'string' && asset.id.trim() !== '',
  );
  const baseNames = valid.map((asset) => (typeof asset.name === 'string' && asset.name.trim()) || asset.id);
  const nameCounts = new Map<string, number>();
  for (const name of baseNames) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  const used = new Map<string, number>();
  const result = new Map<Asset, string>();
  valid.forEach((asset, index) => {
    const base = baseNames[index];
    let label = (nameCounts.get(base) ?? 0) > 1 ? `${base} (${asset.id})` : base;
    const seen = used.get(label) ?? 0;
    if (seen > 0) label = `${label} (${seen + 1})`;
    used.set(label, seen + 1);
    result.set(asset, label);
  });
  return result;
}

export function buildAssetIndex(input: readonly Asset[] | undefined): AssetIndex {
  const all = Array.isArray(input) ? input : [];
  const names = uniqueDisplayNames(all);
  const index: AssetIndex = {
    assets: [],
    byId: new Map(),
    byIp: new Map(),
    byInterface: new Map(),
    byLabel: new Map(),
  };

  for (const [asset, displayName] of names) {
    const id = asset.id.trim();
    const entry: IndexedAsset = { id, displayName, label: normalizeLabel(displayName) };
    index.assets.push(entry);
    add(index.byId, id, entry);

    if (typeof asset.ip === 'string') {
      const normalized = normalizeIp(asset.ip);
      if (normalized) add(index.byIp, normalized, entry);
    }
    if (Array.isArray(asset.interfaces)) {
      for (const iface of asset.interfaces) {
        if (iface && typeof iface.ip === 'string') {
          const normalized = normalizeIp(iface.ip);
          if (normalized) add(index.byInterface, normalized, entry);
        }
      }
    }
    if (typeof asset.name === 'string' && asset.name.trim()) {
      add(index.byLabel, normalizeLabel(asset.name), entry);
    }
  }
  return index;
}

const BASIS_ORDER: readonly MatchBasis[] = ['id', 'ip', 'interface', 'name'];

/** Exact matching only: id hint, IP/interface IP, or normalized asset name/hostname. */
export function matchEndpoint(input: EndpointLookup, index: AssetIndex): AssetMatch {
  const hits = new Map<IndexedAsset, Set<MatchBasis>>();
  const addHits = (list: IndexedAsset[] | undefined, basis: MatchBasis): void => {
    if (!list) return;
    for (const entry of list) {
      const set = hits.get(entry);
      if (set) set.add(basis);
      else hits.set(entry, new Set([basis]));
    }
  };

  if (input.assetId) addHits(index.byId.get(input.assetId), 'id');
  const normalizedIp = input.ip ? normalizeIp(input.ip) : null;
  if (normalizedIp) {
    addHits(index.byIp.get(normalizedIp), 'ip');
    addHits(index.byInterface.get(normalizedIp), 'interface');
  }
  if (input.host) {
    const asIp = normalizeIp(input.host);
    if (asIp) {
      addHits(index.byIp.get(asIp), 'ip');
      addHits(index.byInterface.get(asIp), 'interface');
    }
    const label = normalizeLabel(input.host);
    if (label) addHits(index.byLabel.get(label), 'name');
  }

  if (hits.size === 0) {
    const stated = Boolean(input.assetId || input.ip || input.host);
    return { status: 'unmapped', reason: stated ? 'no-match' : 'not-stated' };
  }
  if (hits.size === 1) {
    const [entry, bases] = [...hits.entries()][0];
    return {
      status: 'matched',
      assetId: entry.id,
      name: entry.displayName,
      bases: BASIS_ORDER.filter((basis) => bases.has(basis)),
    };
  }
  const candidates = [...hits.keys()].map((entry) => entry.displayName);
  return { status: 'ambiguous', candidates, count: candidates.length };
}
