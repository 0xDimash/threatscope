/**
 * Tests for the pure network-map device search. Plain script; run from `frontend/`:
 *   npm test -- networkSearch
 */
import type { Asset } from '../types/contract';
import {
  mappedNetworkAssets,
  networkKindLabel,
  normalizeNetworkSearchText,
  searchNetworkDevices,
} from './networkSearch';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

function ok(condition: unknown, label: string): void {
  if (!condition) throw new Error(label);
}

function asset(partial: Partial<Asset> & Pick<Asset, 'id' | 'name' | 'kind'>): Asset {
  return {
    criticality: 3,
    district: null,
    position: { x: 0, y: 0, z: 0 },
    tags: [],
    ...partial,
  };
}

const inventory: Asset[] = [
  asset({ id: 'fw-a', name: 'City Perimeter FW', kind: 'gateway', redundancy_group: 'perimeter-ha' }),
  asset({ id: 'fw-b', name: 'City Perimeter FW (standby)', kind: 'gateway', redundancy_group: 'perimeter-ha' }),
  asset({ id: 'water', name: 'Water SCADA', kind: 'scada' }),
  asset({ id: 'apt', name: 'APT Group', kind: 'external' }),
  asset({ id: 'dist', name: 'Almaly District', kind: 'district' }),
  asset({ id: 'db', name: 'Citizen Registry DB', kind: 'db' }),
  asset({ id: 'cafe', name: 'Café Sensor', kind: 'service' }),
  asset({ id: 'dup-1', name: 'Sensor Node', kind: 'service' }),
  asset({ id: 'dup-2', name: 'Sensor Node', kind: 'gateway' }),
  asset({ id: 'secret', name: 'Quiet Box', kind: 'server', ip: '10.0.0.9', district: 'Alatau', tags: ['core'], interfaces: [{ name: 'eth99', ip: '10.1.1.1', subnet: '10.1.1.0/24', vlan: 4 }] }),
  asset({ id: 'fw-a', name: 'Duplicate Id Should Lose', kind: 'gateway' }),
];

// ---------- normalization and labels ----------

eq(normalizeNetworkSearchText('  City-PERIMETER/fw  '), 'city perimeter fw', 'case, whitespace and punctuation');
eq(normalizeNetworkSearchText('Café – Noël'), 'cafe noel', 'diacritics stripped');
eq(normalizeNetworkSearchText('Офис 3'), 'офис 3', 'non-Latin letters kept');
eq(normalizeNetworkSearchText('  ---  '), '', 'punctuation-only becomes empty');
eq(normalizeNetworkSearchText(null), '', 'non-string is empty');
eq(networkKindLabel('scada'), 'SCADA', 'known kind label');
eq(networkKindLabel('db'), 'Database', 'db label');
eq(networkKindLabel('access-controller'), 'Access Controller', 'unknown kind humanized');
eq(networkKindLabel('  '), 'Device', 'empty kind fallback');

// ---------- mapped filter and dedupe ----------

const mapped = mappedNetworkAssets(inventory);
eq(mapped.map((item) => item.id), ['fw-a', 'fw-b', 'water', 'db', 'cafe', 'dup-1', 'dup-2', 'secret'], 'external, district and duplicate id excluded');
eq(mappedNetworkAssets(null), [], 'null inventory is empty');
eq(mappedNetworkAssets(undefined), [], 'undefined inventory is empty');
eq(mappedNetworkAssets([{ id: 'x', name: 'X' } as Asset, null as unknown as Asset]), [{ id: 'x', name: 'X' } as Asset], 'malformed entries tolerated');

// ---------- empty / invalid / no-match ----------

const empty = searchNetworkDevices(inventory, '   ');
eq(empty, {
  query: '',
  normalized: '',
  results: [],
  total: 0,
  mappedDeviceCount: 8,
  hasInventory: true,
  hasQuery: false,
}, 'blank query returns counts only and no results');
const invalidQuery = searchNetworkDevices(inventory, 42);
eq(invalidQuery.hasQuery, false, 'non-string query is treated as empty');
const noMatch = searchNetworkDevices(inventory, 'zebra');
eq(noMatch.results.map((item) => item.assetId), [], 'no match returns empty results');
eq(noMatch.total, 0, 'no match total is zero');
eq(noMatch.hasQuery, true, 'no match still reports a query');
const punctuation = searchNetworkDevices(inventory, '---');
eq(punctuation.total, 0, 'punctuation-only query matches nothing');
const noInventory = searchNetworkDevices([], 'water');
eq(noInventory.hasInventory, false, 'empty inventory is reported honestly');
eq(noInventory.mappedDeviceCount, 0, 'empty inventory count zero');

// ---------- matching fields ----------

const caseToken = searchNetworkDevices(inventory, '  pErImEtEr  ');
eq(caseToken.results.map((item) => item.assetId), ['fw-a', 'fw-b'], 'case and whitespace normalized, both pair members returned');
const kindMatch = searchNetworkDevices(inventory, 'gateway');
eq(kindMatch.results.map((item) => item.assetId), ['fw-a', 'fw-b', 'dup-2'], 'kind/role matches gateway devices');
const kindLabelMatch = searchNetworkDevices(inventory, 'database');
eq(kindLabelMatch.results.map((item) => item.assetId), ['db'], 'humanized kind label matches');
const scada = searchNetworkDevices(inventory, 'scada');
eq(scada.results.map((item) => item.assetId), ['water'], 'kind and name token match');
const multiToken = searchNetworkDevices(inventory, 'city gate');
eq(multiToken.results.map((item) => item.assetId), ['fw-a', 'fw-b'], 'multiple tokens match across name and kind');
const accent = searchNetworkDevices(inventory, 'cafe');
eq(accent.results.map((item) => item.assetId), ['cafe'], 'accent-insensitive match');

// Private/non-visible fields must not be searchable.
for (const privateQuery of ['10.0.0.9', '10.1.1.1', 'eth99', 'Alatau', 'core', 'secret']) {
  const outcome = searchNetworkDevices(inventory, privateQuery);
  eq(outcome.results.map((item) => item.assetId), [], `private field/tag is not searchable (${privateQuery})`);
}
eq(searchNetworkDevices(inventory, 'Almaly').results.map((item) => item.assetId), [], 'district excluded from search results');

// ---------- grouping and duplicate names ----------

const pair = searchNetworkDevices(inventory, 'standby').results[0];
eq(pair.assetId, 'fw-b', 'result stays the individual asset');
eq(pair.pairSize, 2, 'pair size is exposed');
eq(pair.redundancyGroup, 'perimeter-ha', 'redundancy group is exposed');
ok(pair.detail.includes('redundant pair (2 devices)'), 'pair context is understandable in result detail');
const firstPair = searchNetworkDevices(inventory, 'fw').results;
eq(firstPair.map((item) => item.assetId), ['fw-a', 'fw-b'], 'pair members remain distinct assets in stable order');
eq(firstPair[0].detail, 'Gateway · redundant pair (2 devices)', 'detail names kind and pair');

const dupResults = searchNetworkDevices(inventory, 'sensor node').results;
eq(dupResults.map((item) => item.assetId), ['dup-1', 'dup-2'], 'duplicate names return each asset once');
ok(dupResults.every((item) => item.duplicateNameCount === 2), 'duplicate name count is exposed');
ok(dupResults[0].detail.includes('2 devices share this name'), 'duplicate name context is understandable');
eq(dupResults[0].detail.includes('redundant pair'), false, 'non-paired duplicate stays ungrouped');

// ---------- ranking stays stable ----------

const ranked = searchNetworkDevices(inventory, 'water').results.map((item) => item.assetId);
eq(ranked, ['water'], 'exact/prefix name match ranks first');
const allGateway = searchNetworkDevices(inventory, 'g');
eq(allGateway.results.map((item) => item.assetId), ['fw-a', 'fw-b', 'dup-2', 'db'], 'prefix matches rank before substring matches and keep inventory order');

console.log('all networkSearch checks passed');
