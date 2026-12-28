import type { Asset } from '../types/contract';
import { buildAssetIndex, matchEndpoint, type AssetIndex } from './assetMatch';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}\n     got      ${a}\n     expected ${e}`);
  }
}

function asset(partial: Partial<Asset> & Pick<Asset, 'id' | 'name'>): Asset {
  return {
    kind: 'server',
    criticality: 3,
    district: null,
    position: { x: 0, y: 0, z: 0 },
    ip: null,
    tags: [],
    ...partial,
  };
}

const assets: Asset[] = [
  asset({ id: 'asset-egov-portal', name: 'Egov Portal', ip: '192.0.2.21' }),
  asset({
    id: 'asset-municipal-dc',
    name: 'Municipal DC',
    ip: '198.51.100.10',
    interfaces: [{ name: 'eth0', ip: '192.0.2.121', subnet: null, vlan: null }],
  }),
  asset({
    id: 'asset-v6',
    name: 'IPv6 Device',
    ip: null,
    interfaces: [{ name: 'eth0', ip: '2001:db8::1', subnet: null, vlan: null }],
  }),
  asset({ id: 'asset-dup-1', name: 'Shared Name', ip: '203.0.113.200' }),
  asset({ id: 'asset-dup-2', name: 'Shared Name', ip: '203.0.113.200' }),
  asset({ id: 'asset-conflict-a', name: 'Conflict A', ip: '192.0.2.50' }),
  asset({ id: 'asset-conflict-b', name: 'Conflict B', ip: '192.0.2.51' }),
  asset({ id: 'asset-interface', name: 'Interface Owner', ip: null, interfaces: [{ name: 'x', ip: '192.0.2.60', subnet: null, vlan: null }] }),
  asset({ id: 'asset-empty-name', name: '   ', ip: '192.0.2.70' }),
];
const index = buildAssetIndex(assets);

function match(indexToUse: AssetIndex, input: { ip?: string | null; host?: string | null; assetId?: string | null }) {
  return matchEndpoint({ ip: input.ip ?? null, host: input.host ?? null, assetId: input.assetId ?? null }, indexToUse);
}

check('unique ID match', match(index, { assetId: 'asset-egov-portal' }), {
  status: 'matched',
  assetId: 'asset-egov-portal',
  name: 'Egov Portal',
  bases: ['id'],
});
check('asset IP match', match(index, { ip: '192.0.2.21' }), {
  status: 'matched',
  assetId: 'asset-egov-portal',
  name: 'Egov Portal',
  bases: ['ip'],
});
check('interface IP match', match(index, { ip: '192.0.2.121' }), {
  status: 'matched',
  assetId: 'asset-municipal-dc',
  name: 'Municipal DC',
  bases: ['interface'],
});
check('IPv6 interface match normalizes', match(index, { ip: '2001:0db8:0:0:0:0:0:1' }), {
  status: 'matched',
  assetId: 'asset-v6',
  name: 'IPv6 Device',
  bases: ['interface'],
});
check('normalized hostname matches asset name', match(index, { host: 'egov-portal' }), {
  status: 'matched',
  assetId: 'asset-egov-portal',
  name: 'Egov Portal',
  bases: ['name'],
});
check('normalized multi-word name matches', match(index, { host: 'MUNICIPAL DC' }), {
  status: 'matched',
  assetId: 'asset-municipal-dc',
  name: 'Municipal DC',
  bases: ['name'],
});
check('IP passed as host still matches IP index', match(index, { host: '192.0.2.21' }), {
  status: 'matched',
  assetId: 'asset-egov-portal',
  name: 'Egov Portal',
  bases: ['ip'],
});
check('same ID and IP lists both bases', match(index, { assetId: 'asset-egov-portal', ip: '192.0.2.21' }), {
  status: 'matched',
  assetId: 'asset-egov-portal',
  name: 'Egov Portal',
  bases: ['id', 'ip'],
});
check('same name two assets is ambiguous', match(index, { ip: '203.0.113.200' }), {
  status: 'ambiguous',
  candidates: ['Shared Name (asset-dup-1)', 'Shared Name (asset-dup-2)'],
  count: 2,
});
check('conflicting ID and IP is ambiguous, never guessed', match(index, { assetId: 'asset-conflict-a', ip: '192.0.2.51' }), {
  status: 'ambiguous',
  candidates: ['Conflict A', 'Conflict B'],
  count: 2,
});
check('unknown ID with matching IP falls back to IP', match(index, { assetId: 'asset-nope', ip: '192.0.2.21' }), {
  status: 'matched',
  assetId: 'asset-egov-portal',
  name: 'Egov Portal',
  bases: ['ip'],
});
check('no identifiers is not stated', match(index, {}), { status: 'unmapped', reason: 'not-stated' });
check('unmatched IP is unmapped', match(index, { ip: '203.0.113.44' }), { status: 'unmapped', reason: 'no-match' });
check('unmatched ID is unmapped', match(index, { assetId: 'asset-nope' }), { status: 'unmapped', reason: 'no-match' });
check('interface 192.0.2.60 match', match(index, { ip: '192.0.2.60' }), {
  status: 'matched',
  assetId: 'asset-interface',
  name: 'Interface Owner',
  bases: ['interface'],
});
check('empty name falls back to inventory ID', match(index, { ip: '192.0.2.70' }), {
  status: 'matched',
  assetId: 'asset-empty-name',
  name: 'asset-empty-name',
  bases: ['ip'],
});
check('empty inventory leaves everything unmapped', match(buildAssetIndex([]), { assetId: 'asset-egov-portal' }), {
  status: 'unmapped',
  reason: 'no-match',
});
check('undefined inventory does not throw', match(buildAssetIndex(undefined), { ip: '192.0.2.21' }), {
  status: 'unmapped',
  reason: 'no-match',
});

if (failures > 0) throw new Error(`${failures} asset match check(s) failed`);
console.log('all passed');
