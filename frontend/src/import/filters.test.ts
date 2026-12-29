import type { AssetMatch, ImportedRecord } from './types';
import { ALL_FILTERS, filterRecords, recordLinkStatus } from './filters';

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

const matched: AssetMatch = { status: 'matched', assetId: 'a', name: 'Alpha', bases: ['ip'] };
const ambiguous: AssetMatch = { status: 'ambiguous', candidates: ['A', 'B'], count: 2 };
const unmapped: AssetMatch = { status: 'unmapped', reason: 'no-match' };

function record(partial: Partial<ImportedRecord>): ImportedRecord {
  return {
    row: 1,
    format: 'normalized',
    ts: '2026-11-10T09:14:22.481Z',
    type: 'port_scan',
    typeBasis: 'Contract event type · source-reported',
    severity: 'low',
    severityBasis: 'Contract severity · source-reported',
    logLevel: null,
    sensor: 'Suricata',
    src: unmapped,
    dst: unmapped,
    ...partial,
  };
}

const records = [
  record({ row: 1, severity: 'high', type: 'port_scan', format: 'normalized', src: matched }),
  record({ row: 2, severity: 'low', type: 'credential_attack', format: 'suricata', dst: ambiguous }),
  record({ row: 3, severity: 'info', type: 'malware', format: 'syslog', src: ambiguous, dst: matched }),
  record({ row: 4, severity: 'high', type: 'other', format: 'zeek' }),
];

check('link status priority ambiguous > matched > unmapped', records.map(recordLinkStatus), [
  'matched',
  'ambiguous',
  'ambiguous',
  'unmapped',
]);
check('filter severity high', filterRecords(records, { ...ALL_FILTERS, severity: 'high' }).map((r) => r.row), [1, 4]);
check('filter format suricata', filterRecords(records, { ...ALL_FILTERS, format: 'suricata' }).map((r) => r.row), [2]);
check('filter matched', filterRecords(records, { ...ALL_FILTERS, match: 'matched' }).map((r) => r.row), [1]);
check('filter ambiguous', filterRecords(records, { ...ALL_FILTERS, match: 'ambiguous' }).map((r) => r.row), [2, 3]);
check('filter unmapped', filterRecords(records, { ...ALL_FILTERS, match: 'unmapped' }).map((r) => r.row), [4]);
check('combined filters', filterRecords(records, { ...ALL_FILTERS, severity: 'high', format: 'normalized', match: 'matched' }).map((r) => r.row), [1]);
check('filter type port_scan', filterRecords(records, { ...ALL_FILTERS, type: 'port_scan' }).map((r) => r.row), [1]);
check('filter type credential_attack', filterRecords(records, { ...ALL_FILTERS, type: 'credential_attack' }).map((r) => r.row), [2]);
check('filter type malware', filterRecords(records, { ...ALL_FILTERS, type: 'malware' }).map((r) => r.row), [3]);
check('filter type other', filterRecords(records, { ...ALL_FILTERS, type: 'other' }).map((r) => r.row), [4]);
check('combined type and severity', filterRecords(records, { ...ALL_FILTERS, type: 'port_scan', severity: 'high' }).map((r) => r.row), [1]);
check('combined type no match empty', filterRecords(records, { ...ALL_FILTERS, type: 'phishing', severity: 'high' }).length, 0);
check('no match returns empty', filterRecords(records, { ...ALL_FILTERS, severity: 'critical' }).length, 0);

if (failures > 0) throw new Error(`${failures} filter check(s) failed`);
console.log('all passed');
