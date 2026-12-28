/**
 * Tests for the HUD formatting helpers. No test framework in the repo yet, so this is a plain
 * script that throws on failure. Run from `frontend/`:
 *   node_modules/.bin/esbuild src/ui/assetInfo.test.ts --bundle --platform=node --format=esm | node --input-type=module
 */
import type { Asset, Endpoint } from '../types/contract';
import { MISSING, assetFields, assetTitle, dstLabel, eventRowLabel, eventTypeLabel, indexAssets, modelLabel, sensorLabel, severityBucket, severityLabel, textOrDash } from './assetInfo';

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

const scada: Asset = {
  id: 'asset-water-scada', name: 'Water SCADA', kind: 'scada', criticality: 5,
  district: 'Almaly', position: { x: 0, y: 0, z: 0 }, ip: '10.20.0.5', tags: ['ics', 'critical'],
};
const bare = { ...scada, id: 'asset-bare', name: '  ', district: null, ip: undefined, tags: [] } as Asset;
const index = indexAssets([scada, bare]);
const dst = (p: Partial<Endpoint>): Endpoint => ({ ip: null, host: null, asset_id: null, ...p });

check('textOrDash null', textOrDash(null), MISSING);
check('textOrDash undefined', textOrDash(undefined), MISSING);
check('textOrDash blank', textOrDash('   '), MISSING);
check('textOrDash value', textOrDash(' Almaly '), 'Almaly');
check('textOrDash zero is a value', textOrDash(0), '0');

check('dst mapped asset uses name', dstLabel(dst({ asset_id: scada.id, host: 'h', ip: '1.1.1.1' }), index), 'Water SCADA');
check('dst unmapped id falls back to host', dstLabel(dst({ asset_id: 'asset-nope', host: 'egov', ip: '1.1.1.1' }), index), 'egov');
check('dst no asset, host missing, uses ip', dstLabel(dst({ ip: '10.0.0.1' }), index), '10.0.0.1');
check('dst nothing at all', dstLabel(dst({}), index), MISSING);
check('dst blank mapped name falls through', dstLabel(dst({ asset_id: 'asset-bare', ip: '10.0.0.2' }), index), '10.0.0.2');
check('dst with empty inventory', dstLabel(dst({ asset_id: scada.id, host: 'h' }), indexAssets([])), 'h');
check('dst with missing inventory', dstLabel(dst({ asset_id: scada.id }), indexAssets(undefined)), MISSING);

check('fields full', assetFields(scada).map((f) => f.value), ['Water SCADA', 'scada', '5 / 5', 'Almaly', '10.20.0.5', 'ics, critical']);
check('fields tags array', assetFields(scada)[5].tags, ['ics', 'critical']);
check('fields sparse', assetFields(bare).map((f) => f.value), [MISSING, 'scada', '5 / 5', MISSING, MISSING, MISSING]);
const firewall: Asset = { ...scada, vendor: 'Fortinet', model: 'FortiGate 100F', firmware: '7.0.11' };
check('fields with a model', assetFields(firewall).slice(5, 7), [
  { label: 'model', value: 'Fortinet FortiGate 100F' },
  { label: 'version', value: '7.0.11' },
]);
check('vendor repeated in the model', modelLabel({ ...scada, vendor: 'PostgreSQL', model: 'PostgreSQL' }), 'PostgreSQL');
check('model without a vendor', modelLabel({ ...scada, model: 'X1' }), 'X1');
check('fields unknown asset', assetFields(undefined).map((f) => f.value), [MISSING, MISSING, MISSING, MISSING, MISSING, MISSING]);

check('asset title prefers the inventory name', assetTitle(scada, scada.id), 'Water SCADA');
check('asset title falls back to the id', assetTitle(bare, bare.id), 'asset-bare');
check('asset title without inventory', assetTitle(undefined, 'asset-x'), 'asset-x');
check('known event type is humanised', eventTypeLabel('credential_attack'), 'Credential attack');
check('all contract event types have a label', ['recon', 'port_scan', 'phishing', 'credential_attack', 'c2_beacon', 'malware', 'lateral_movement', 'ddos', 'web_attack', 'defacement', 'data_exfiltration', 'ransomware', 'scada_intrusion', 'cctv_breach', 'policy_violation', 'anomaly', 'other'].every((type) => eventTypeLabel(type) !== type), true);
check('unknown event type degrades to raw text', eventTypeLabel('zero_day_custom'), 'zero_day_custom');
check('missing event type is a dash', eventTypeLabel(null), MISSING);
check('severity label trims and falls back', [severityLabel(' high '), severityLabel(''), severityLabel(null)], ['high', 'unknown', 'unknown']);
check('known severities keep their bucket', ['critical', 'high', 'medium', 'low', 'info'].every((s) => severityBucket(s) === s), true);
check('unknown severity keeps its text but buckets as info', [severityBucket('custom'), severityLabel('custom'), severityBucket(null)], ['info', 'custom', 'info']);
check(
  'event row label matches visible order: type, destination, severity',
  eventRowLabel({ type: 'phishing', severity: 'critical', dst: dst({ asset_id: scada.id }) }, index),
  'Phishing · Water SCADA · critical',
);
check(
  'event row label handles missing fields',
  eventRowLabel({ type: '', severity: 'custom' as never, dst: dst({}) }, index),
  `— · ${MISSING} · custom`,
);

check('known sensor', sensorLabel('win_evtx'), 'Windows Event Log');
check('unknown sensor is shown unchanged', sensorLabel('demo-feed'), 'demo-feed');
check('missing sensor', sensorLabel(''), MISSING);

if (failures > 0) throw new Error(`${failures} check(s) failed`);
console.log('all checks passed');
