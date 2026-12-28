import type { Asset } from '../types/contract';
import { SYNTHETIC_SAMPLE } from './fixtures';
import {
  MAX_FILE_BYTES,
  MAX_LINE_CHARS,
  MAX_RECORDS,
  parseImportBytes,
  parseImportText,
} from './parse';
import type { ImportResult, ImportSuccess } from './types';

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
function checkTrue(name: string, value: boolean): void {
  check(name, value, true);
}
function mustOk(result: ImportResult): ImportSuccess {
  if (!result.ok) throw new Error(`expected success, got failure: ${JSON.stringify(result)}`);
  return result;
}
function mustFail(result: ImportResult, code: string): ImportResult & { ok: false } {
  if (result.ok) throw new Error(`expected failure ${code}, got success: ${JSON.stringify(result)}`);
  check(`failure code ${code}`, result.code, code);
  return result;
}
function encoded(text: string): Uint8Array {
  return new TextEncoder().encode(text);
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
  asset({ id: 'asset-municipal-dc', name: 'Municipal DC', ip: '198.51.100.10' }),
  asset({
    id: 'asset-interface-owner',
    name: 'Interface Owner',
    interfaces: [{ name: 'eth0', ip: '192.0.2.60', subnet: null, vlan: null }],
  }),
  asset({ id: 'asset-dup-1', name: 'Shared Device', ip: '203.0.113.200' }),
  asset({ id: 'asset-dup-2', name: 'Shared Device', ip: '203.0.113.200' }),
];

const opts = { assets };

function normalized(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: '01TESTEVENT0000000000000001',
    ts: '2026-11-10T09:14:22.481Z',
    type: 'port_scan',
    severity: 'low',
    src: { ip: '203.0.113.44', host: null, asset_id: null },
    dst: { ip: '192.0.2.21', host: null, asset_id: null },
    description: 'SECRET_DESCRIPTION_DO_NOT_SHOW',
    mitre: null,
    risk_delta: 4,
    raw_source: 'suricata',
    meta: { secret: 'SECRET_META_DO_NOT_SHOW' },
    ...overrides,
  };
}

// ---- normalized contract JSON ----

const arrayText = `\uFEFF${JSON.stringify([
  normalized(),
  normalized({
    ts: '2026-11-10T09:17:40.900+02:00',
    type: 'not_a_contract_type',
    severity: 'severe',
    src: { ip: null, host: 'egov-portal', asset_id: null },
    dst: { ip: null, host: 'demo-only-host', asset_id: null },
    raw_source: 'UNLISTED_SECRET_SENSOR',
  }),
])}\r\n`;
const normalizedResult = mustOk(parseImportBytes(encoded(arrayText), opts));
check('normalized counts', [
  normalizedResult.totalRecords,
  normalizedResult.records.length,
  normalizedResult.duplicates,
  normalizedResult.skipped,
  normalizedResult.invalid,
  normalizedResult.formats,
], [2, 2, 0, 0, 0, ['normalized']]);
check('normalized row numbers', normalizedResult.records.map((r) => r.row), [1, 2]);
check('normalized timestamp UTC', [normalizedResult.records[0].ts, normalizedResult.records[1].ts], [
  '2026-11-10T09:14:22.481Z',
  '2026-11-10T07:17:40.900Z',
]);
check('normalized fields', normalizedResult.records.map((r) => [r.format, r.type, r.severity]), [
  ['normalized', 'port_scan', 'low'],
  ['normalized', 'other', 'info'],
]);
check('unknown type/severity basis', [
  normalizedResult.records[1].typeBasis,
  normalizedResult.records[1].severityBasis,
], ['Unlisted event type — shown as Other', 'Unlisted severity — shown as info']);
check('normalized asset matches', [
  normalizedResult.records[0].src,
  normalizedResult.records[0].dst,
  normalizedResult.records[1].src,
  normalizedResult.records[1].dst,
], [
  { status: 'unmapped', reason: 'no-match' },
  { status: 'matched', assetId: 'asset-egov-portal', name: 'Egov Portal', bases: ['ip'] },
  { status: 'matched', assetId: 'asset-egov-portal', name: 'Egov Portal', bases: ['name'] },
  { status: 'unmapped', reason: 'no-match' },
]);
check('normalized sensor allowlist', [
  normalizedResult.records[0].sensor,
  normalizedResult.records[1].sensor,
], ['Suricata', 'Unlisted sensor']);
const normalizedJson = JSON.stringify(normalizedResult);
checkTrue('normalized result omits descriptions, meta, raw IPs/hosts, raw unknown values',
  !normalizedJson.includes('SECRET_') &&
  !normalizedJson.includes('203.0.113.44') &&
  !normalizedJson.includes('demo-only-host') &&
  !normalizedJson.includes('not_a_contract_type') &&
  !normalizedJson.includes('UNLISTED_SECRET_SENSOR') &&
  !normalizedJson.includes('01TESTEVENT'));

const singleResult = mustOk(parseImportText(JSON.stringify(normalized()), opts));
check('single normalized object', [singleResult.totalRecords, singleResult.records.length, singleResult.records[0].row], [1, 1, 1]);

const ndjsonResult = mustOk(parseImportText([
  JSON.stringify(normalized()),
  '',
  '{bad json',
  JSON.stringify(normalized({ ts: '2026-11-10T09:15:00Z', type: 'credential_attack', severity: 'high' })),
].join('\n'), opts));
check('normalized NDJSON counts and stable rows', [
  ndjsonResult.totalRecords, ndjsonResult.records.map((r) => r.row), ndjsonResult.invalid, ndjsonResult.issues.map((i) => i.row),
], [3, [1, 4], 1, [3]]);
check('malformed NDJSON issue message', ndjsonResult.issues[0].message, 'Malformed JSON line.');

// exact duplicate detection uses JSON document semantics
const reordered = Object.fromEntries(Object.entries(normalized()).reverse());
const dupResult = mustOk(parseImportText(JSON.stringify([normalized(), reordered]), opts));
check('canonical duplicate despite key order', [dupResult.totalRecords, dupResult.records.length, dupResult.duplicates], [2, 1, 1]);
const differentDescription = normalized({ description: 'Synthetic text differs' });
const notDup = mustOk(parseImportText(JSON.stringify([normalized(), differentDescription]), opts));
check('different document is not an exact duplicate', [notDup.records.length, notDup.duplicates], [2, 0]);
const dupNdjson = mustOk(parseImportText(`${JSON.stringify(normalized())}\n${JSON.stringify(reordered)}`, opts));
check('NDJSON exact duplicate', [dupNdjson.records.length, dupNdjson.duplicates, dupNdjson.totalRecords], [1, 1, 2]);

// validation errors and no raw echo
const badRows = [
  normalized({ ts: '2026-11-10T09:14:22' }),
  normalized({ ts: '2026-02-30T09:14:22Z' }),
  normalized({ ts: '2026-11-10T25:14:22Z' }),
  normalized({ src: { ip: '999.1.1.1', host: null, asset_id: null } }),
  normalized({ src: { ip: null, host: '<img onerror=alert(1)>', asset_id: null } }),
  normalized({ src: null }),
  normalized({ dst: { ip: null, host: null, asset_id: null } }),
  normalized({ type: 42 }),
  normalized({ severity: null }),
];
const badResult = mustOk(parseImportText(JSON.stringify(badRows), opts));
check('invalid row counts', [
  badResult.totalRecords, badResult.records.length, badResult.invalid, badResult.issues.length,
], [9, 1, 8, 8]);
check('invalid messages are precise', badResult.issues.map((i) => i.message), [
  'Timestamp must include a time zone.',
  'Timestamp date components are out of range.',
  'Timestamp time components are out of range.',
  'Source IP is not a valid IP address.',
  'Source host is not a valid host name.',
  'Source endpoint is missing or not an object.',
  'Event type must be text.',
  'Severity must be text.',
]);
const badJson = JSON.stringify(badResult);
checkTrue('invalid issues never echo raw payloads', !badJson.includes('999.1.1.1') && !badJson.includes('onerror') && !badJson.includes('<img'));

// ---- limits, binary, encoding, unsupported ----

const emptyFail = mustFail(parseImportText('   \r\n'), 'empty');
checkTrue('empty says nothing imported', emptyFail.message.includes('Nothing was imported'));
mustFail(parseImportBytes(new Uint8Array(), {}), 'empty');
mustFail(parseImportBytes(encoded('hello\u0000world'), {}), 'binary');
mustFail(parseImportBytes(new Uint8Array([0x5b, 0xff, 0x5d]), {}), 'encoding');
mustFail(parseImportBytes(encoded('{"a":1}\u0001'), {}), 'binary');
mustFail(parseImportBytes(new Uint8Array(MAX_FILE_BYTES + 1), {}), 'oversize');
const longLine = mustFail(parseImportText(`${JSON.stringify(normalized())}\n${'x'.repeat(MAX_LINE_CHARS + 1)}`, opts), 'line_too_long');
checkTrue('line limit names line without content', longLine.message.includes('Line 2') && !longLine.message.includes('xxxx'));
const manyRecords = mustFail(parseImportText(new Array(MAX_RECORDS + 1).fill('{}').join('\n'), opts), 'too_many_records');
checkTrue('record limit is explicit', manyRecords.message.includes('5,000'));
const csvFail = mustFail(parseImportText('ts,type,severity\n2026-11-10T09:14:22Z,port_scan,low\n', opts), 'unsupported');
checkTrue('CSV is explicitly unsupported', csvFail.message.includes('CSV is not supported'));
mustFail(parseImportText('hello world\nsecond line', opts), 'unsupported');
mustFail(parseImportText('[{"ts":', opts), 'malformed_json');
const malformedSingle = mustFail(parseImportText('{not json', opts), 'malformed_json');
checkTrue('malformed single object is explicit', malformedSingle.message.includes('Nothing was imported'));
const malformedNdjson = mustOk(parseImportText(`{bad\n${JSON.stringify(normalized())}`, opts));
check('malformed NDJSON line stays row-level', [malformedNdjson.records.length, malformedNdjson.invalid, malformedNdjson.issues[0].row], [1, 1, 1]);

// ---- Suricata eve.json ----

const suricataLines = [
  JSON.stringify({
    timestamp: '2026-11-10T09:14:22.481234+0000',
    flow_id: 1,
    event_type: 'alert',
    src_ip: '203.0.113.44',
    dest_ip: '192.0.2.21',
    proto: 'TCP',
    alert: {
      action: 'allowed',
      gid: 1,
      signature_id: 2000001,
      rev: 1,
      signature: 'SECRET_SURICATA_SIGNATURE',
      category: 'Detection of a Network Scan',
      severity: 1,
      metadata: { mitre_technique_id: ['T1046'], secret: 'SECRET_ALERT_META' },
    },
  }),
  JSON.stringify({ timestamp: '2026-11-10T09:14:23Z', event_type: 'flow', flow: { bytes: 12 } }),
  JSON.stringify({ timestamp: '2026-11-10T09:14:24Z', event_type: 'dns', dns: { type: 'query' } }),
  JSON.stringify({
    timestamp: '2026-11-10T09:14:25+02:00',
    event_type: 'alert',
    src_ip: '198.51.100.88',
    dest_ip: '198.51.100.10',
    alert: { category: 'Web Application Attack', severity: 2 },
  }),
  JSON.stringify({
    timestamp: '2026-11-10T09:14:26Z',
    event_type: 'alert',
    src_ip: '198.51.100.88',
    dest_ip: '203.0.113.9',
    alert: { category: 'unknown custom category', severity: 3 },
  }),
  JSON.stringify({
    timestamp: '2026-11-10T09:14:27Z',
    event_type: 'alert',
    src_ip: '198.51.100.88',
    dest_ip: '203.0.113.9',
    alert: { category: 'Misc Activity', severity: 9 },
  }),
  JSON.stringify({
    timestamp: '2026-11-10T09:14:28Z',
    event_type: 'alert',
    src_ip: '198.51.100.88',
    dest_ip: '203.0.113.9',
    alert: { category: 'Misc Activity' },
  }),
  JSON.stringify({ timestamp: '2026-11-10T09:14:29Z', event_type: 'alert', alert: null }),
  JSON.stringify({ timestamp: '2026-11-10T09:14:30', event_type: 'alert', alert: { category: 'Misc Activity', severity: 1 } }),
  JSON.stringify({ timestamp: '2026-11-10T09:14:31Z', alert: { category: 'Misc Activity', severity: 1 } }),
  JSON.stringify({ timestamp: '2026-11-10T09:14:32Z', event_type: 'stats', stats: { uptime: 5 } }),
];
const suricata = mustOk(parseImportText(suricataLines.join('\n'), opts));
check('Suricata counts skip context', [
  suricata.totalRecords, suricata.records.length, suricata.skipped, suricata.invalid, suricata.duplicates,
], [11, 5, 3, 3, 0]);
check('Suricata skipped reason groups flow/dns/stats', suricata.skippedReasons, [
  { message: 'Non-alert Suricata record (flow/context ignored)', count: 3 },
]);
check('Suricata records rows and levels', suricata.records.map((r) => [r.row, r.type, r.severity]), [
  [1, 'port_scan', 'high'],
  [4, 'web_attack', 'medium'],
  [5, 'other', 'low'],
  [6, 'anomaly', 'info'],
  [7, 'anomaly', 'info'],
]);
check('Suricata timestamp canonical', suricata.records[0].ts, '2026-11-10T09:14:22.481Z');
check('Suricata source attribution', [
  suricata.records[0].severityBasis,
  suricata.records[0].typeBasis,
  suricata.records[0].sensor,
  suricata.records[3].severityBasis,
  suricata.records[4].severityBasis,
], [
  'Suricata alert level 1 · source-reported',
  'Suricata alert category · source-reported',
  'Suricata',
  'Suricata alert level 9 · source-reported, shown as info',
  'No usable source-reported Suricata level — shown as info',
]);
check('Suricata asset links', [suricata.records[0].dst.status, suricata.records[0].src.status], ['matched', 'unmapped']);
check('Suricata issues', suricata.issues.map((i) => [i.row, i.message]), [
  [8, 'Suricata alert object is missing.'],
  [9, 'Timestamp must include a time zone.'],
  [10, 'Suricata record is missing event_type.'],
]);
const suricataJson = JSON.stringify(suricata);
checkTrue('Suricata result omits signature and metadata',
  !suricataJson.includes('SECRET_') && !suricataJson.includes('unknown custom category') && !suricataJson.includes('203.0.113.44'));
const onlySkipped = mustOk(parseImportText(suricataLines[1], opts));
check('Suricata-only context yields zero records and explicit skip', [
  onlySkipped.records.length, onlySkipped.skipped, onlySkipped.skippedReasons.length,
], [0, 1, 1]);

// ---- Zeek notice.log TSV ----

const zeekHeader = [
  '#separator \\x09',
  '#set_separator\t,',
  '#empty_field\t(empty)',
  '#unset_field\t-',
  '#path\tnotice',
  '#fields\tts\tuid\tid.orig_h\tid.orig_p\tid.resp_h\tid.resp_p\tproto\tnote\tmsg\tsub',
  '#types\ttime\tstring\taddr\tport\taddr\tport\tenum\tstring\tstring\tstring',
];
function zeekRow(fields: string[]): string {
  return fields.join('\t');
}
const zeekLines = [
  ...zeekHeader,
  zeekRow(['1700000000.123456', 'C1', '203.0.113.44', '12345', '192.0.2.21', '445', 'tcp', 'Scan::Port_Scan', 'SECRET_ZEEK_MSG', '-']),
  zeekRow(['1700000001.5', 'C2', '198.51.100.88', '12346', '198.51.100.10', '22', 'tcp', 'SSH::Password_Guessing', 'SECRET_ZEEK_MSG2', '-']),
  zeekRow(['1700000002.0', 'C3', '203.0.113.44', '12347', '192.0.2.21', '80', 'tcp', 'Custom::Notice', 'SECRET_ZEEK_MSG3', '-']),
  zeekRow(['1700000003.0', 'C4', '203.0.113.44', '12348', '192.0.2.21', '80', 'tcp', 'Scan::Address_Scan', 'SECRET_ZEEK_MSG4', '-']),
  zeekRow(['1700000000.123456', 'C1', '203.0.113.44', '12345', '192.0.2.21', '445', 'tcp', 'Scan::Port_Scan', 'SECRET_ZEEK_MSG', '-']),
  'too\tfew\tcolumns',
  zeekRow(['not-a-time', 'C5', '203.0.113.44', '1', '192.0.2.21', '1', 'tcp', 'Scan::Port_Scan', '-', '-']),
  zeekRow(['1700000004.0', 'C6', 'not-an-ip', '1', '192.0.2.21', '1', 'tcp', 'Scan::Port_Scan', '-', '-']),
];
const zeek = mustOk(parseImportText(zeekLines.join('\n'), opts));
check('Zeek counts and physical rows', [
  zeek.totalRecords, zeek.records.map((r) => r.row), zeek.duplicates, zeek.invalid, zeek.issues.map((i) => i.row), zeek.formats,
], [8, [8, 9, 10, 11], 1, 3, [13, 14, 15], ['zeek']]);
check('Zeek notice classification', zeek.records.map((r) => [r.type, r.severity]), [
  ['port_scan', 'medium'],
  ['credential_attack', 'high'],
  ['other', 'info'],
  ['recon', 'low'],
]);
check('Zeek timestamp and asset match', [zeek.records[0].ts, zeek.records[0].dst, zeek.records[0].sensor], [
  '2023-11-14T22:13:20.123Z',
  { status: 'matched', assetId: 'asset-egov-portal', name: 'Egov Portal', bases: ['ip'] },
  'Zeek',
]);
check('Zeek basis wording', [zeek.records[0].typeBasis, zeek.records[2].typeBasis, zeek.records[2].severityBasis], [
  'Zeek notice rule · source-reported',
  'Unclassified Zeek notice — shown as Other',
  'No Zeek notice rule — shown as info',
]);
const zeekJson = JSON.stringify(zeek);
checkTrue('Zeek result never echoes notice messages', !zeekJson.includes('SECRET_ZEEK_MSG'));

const zeekWrongPath = [...zeekHeader];
zeekWrongPath[4] = '#path\tconn';
const wrongPathFail = mustFail(parseImportText([...zeekWrongPath, zeekLines[7]].join('\n'), opts), 'unsupported');
checkTrue('Zeek non-notice path rejected', wrongPathFail.message.includes('notice.log'));
const zeekNoNote = ['#separator \\x09', '#fields\tts\tuid\tid.orig_h\tid.resp_h', '1700000000\tC1\t203.0.113.44\t192.0.2.21'];
mustFail(parseImportText(zeekNoNote.join('\n'), opts), 'unsupported');
const zeekNoFields = ['#separator \\x09', '#path\tnotice', '1700000000\tC1'];
mustFail(parseImportText(zeekNoFields.join('\n'), opts), 'unsupported');

// concatenated/rotated Zeek logs must keep one schema/path/separator and no data before #fields
const gateHeader = ['#separator \\x09', '#path\tnotice', '#fields\tts\tnote'];
const gateRowA = '1700000000\tScan::Port_Scan';
const gateRowB = '1700000001\tSSH::Password_Guessing';
const zeekGateOk: Array<{ name: string; text: string; rows: number[] }> = [
  {
    name: 'Zeek repeated identical header accepted',
    text: [...gateHeader, gateRowA, ...gateHeader, gateRowB].join('\n'),
    rows: [4, 8],
  },
  {
    name: 'Zeek repeated identical separator and path accepted',
    text: [
      '#separator \\x09', '#path\tnotice', '#separator \\x09', '#path\tnotice',
      '#fields\tts\tnote', gateRowA,
    ].join('\n'),
    rows: [6],
  },
  {
    name: 'Zeek implicit tab then late identical tab separator accepted',
    text: ['#path\tnotice', '#fields\tts\tnote', gateRowA, '#separator \\x09'].join('\n'),
    rows: [3],
  },
];
for (const testCase of zeekGateOk) {
  const result = mustOk(parseImportText(testCase.text, opts));
  check(testCase.name, [result.records.length, result.records.map((r) => r.row), result.invalid], [
    testCase.rows.length, testCase.rows, 0,
  ]);
  checkTrue(`${testCase.name} keeps privacy-safe evidence`, !JSON.stringify(result).includes('SECRET_GATE'));
}
const zeekGateFail: Array<{ name: string; text: string; message: string; secret?: string }> = [
  {
    name: 'Zeek changed #fields column rejected',
    text: [
      ...gateHeader, gateRowA,
      '#separator \\x09', '#path\tnotice', '#fields\tts\tuid\tnote',
      '1700000001\tSECRET_GATE_UID\tSSH::Password_Guessing',
    ].join('\n'),
    message: '#fields',
    secret: 'SECRET_GATE_UID',
  },
  {
    name: 'Zeek reordered #fields columns rejected',
    text: [
      ...gateHeader, gateRowA,
      '#separator \\x09', '#path\tnotice', '#fields\tnote\tts',
      'SECRET_GATE_NOTE\t1700000001',
    ].join('\n'),
    message: '#fields',
    secret: 'SECRET_GATE_NOTE',
  },
  {
    name: 'Zeek changed separator between logs rejected',
    text: [
      ...gateHeader, gateRowA,
      '#separator ,', '#path\tnotice', '#fields ts,note',
      '1700000001,SECRET_GATE_CSV',
    ].join('\n'),
    message: '#separator',
    secret: 'SECRET_GATE_CSV',
  },
  {
    name: 'Zeek implicit tab then late comma separator rejected',
    text: [
      '#path\tnotice', '#fields\tts\tnote', gateRowA,
      '#separator ,', '#fields ts,note',
      '1700000001,SECRET_GATE_IMPLICIT_CSV',
    ].join('\n'),
    message: '#separator',
    secret: 'SECRET_GATE_IMPLICIT_CSV',
  },
  {
    name: 'Zeek changed path between logs rejected',
    text: [
      ...gateHeader, gateRowA,
      '#separator \\x09', '#path\tconn', '#fields\tts\tnote',
      '1700000001\tSECRET_GATE_PATH',
    ].join('\n'),
    message: '#path',
    secret: 'SECRET_GATE_PATH',
  },
  {
    name: 'Zeek duplicate ts field rejected',
    text: [`#separator \\x09`, '#path\tnotice', '#fields\tts\tnote\tts', '1700000000\tSECRET_GATE_DUP_TS\t1700000001'].join('\n'),
    message: 'duplicate',
    secret: 'SECRET_GATE_DUP_TS',
  },
  {
    name: 'Zeek duplicate note field rejected',
    text: [`#separator \\x09`, '#path\tnotice', '#fields\tts\tnote\tnote', '1700000000\tSECRET_GATE_DUP_NOTE\tSECRET_GATE_DUP_NOTE2'].join('\n'),
    message: 'duplicate',
    secret: 'SECRET_GATE_DUP_NOTE',
  },
  {
    name: 'Zeek row before #fields rejected',
    text: ['1700000000\tSECRET_GATE_EARLY', ...gateHeader, gateRowA].join('\n'),
    message: 'before a valid #fields header',
    secret: 'SECRET_GATE_EARLY',
  },
  {
    name: 'Zeek row between rotated headers before #fields rejected',
    text: ['#separator \\x09', '1700000000\tSECRET_GATE_EARLY2', ...gateHeader, gateRowA].join('\n'),
    message: 'before a valid #fields header',
    secret: 'SECRET_GATE_EARLY2',
  },
];
for (const testCase of zeekGateFail) {
  const result = mustFail(parseImportText(testCase.text, { ...opts, format: 'zeek' }), 'unsupported');
  checkTrue(`${testCase.name} message is precise`, result.message.includes(testCase.message));
  checkTrue(`${testCase.name} message never echoes raw field values`,
    !result.message.includes('SECRET_GATE') && (!testCase.secret || !result.message.includes(testCase.secret)));
  checkTrue(`${testCase.name} says nothing imported`, result.message.includes('Nothing was imported'));
}
const zeekPrefixDirectives = [
  '#separatorExtra\t,',
  '#fieldsExtra\tbogus\tcolumns',
  '#pathExtra\tconn',
  '#separator \\x09',
  '#path\tnotice',
  '#fields\tts\tnote',
  gateRowA,
];
const zeekPrefixResult = mustOk(parseImportText(zeekPrefixDirectives.join('\n'), { ...opts, format: 'zeek' }));
check('Zeek directives match exact names, not prefixes', [
  zeekPrefixResult.records.length, zeekPrefixResult.records[0].row, zeekPrefixResult.records[0].type,
], [1, 7, 'port_scan']);
const zeekPrefixOnly = mustFail(
  parseImportText('#fieldsExtra\tts\tnote\n1700000000\tSECRET_GATE_PREFIX', { ...opts, format: 'zeek' }),
  'unsupported',
);
checkTrue('Zeek prefix-only header is not treated as #fields',
  zeekPrefixOnly.message.includes('#fields') && !zeekPrefixOnly.message.includes('SECRET_GATE'));

// ---- Syslog RFC 5424 ----

const syslogLines = [
  '<34>1 2026-11-10T09:14:22.481Z host1 app 123 ID47 - SECRET_SYSLOG_MESSAGE',
  '<13>1 2026-11-10T09:15:02+02:00 municipal-dc app proc msgid [exampleSDID@32473 iut="3" eventSource="Application"][second] SECRET_SYSLOG_MESSAGE_2',
  '1 2026-11-10T09:16:03Z 192.0.2.21 app 1 msg - SECRET_SYSLOG_MESSAGE_3',
  '<34>1 2026-11-10T09:17:00 host app 1 m - SECRET_BAD_TZ',
  '<34>1 - host app 1 m - SECRET_NO_TIME',
  '<34>1 2026-11-10T09:14:22.481Z host1 app 123 ID47 - SECRET_SYSLOG_MESSAGE',
  'Oct 11 22:14:15 host sshd[123]: Failed password SECRET_RFC3164',
  '<999>1 2026-11-10T09:18:00Z host app 1 m - SECRET_BAD_PRI',
  '<34>2 2026-11-10T09:19:00Z host app 1 m - SECRET_BAD_VER',
  '<34>1 2026-11-10T09:20:00Z host app 1 m [unclosed SECRET_BAD_SD',
];
const syslog = mustOk(parseImportText(syslogLines.join('\n'), opts));
check('Syslog counts and rows', [
  syslog.totalRecords, syslog.records.map((r) => r.row), syslog.duplicates, syslog.invalid, syslog.issues.length, syslog.formats,
], [10, [1, 2, 3], 1, 6, 6, ['syslog']]);
check('Syslog PRI is log level, not attack severity', [
  syslog.records[0].severity, syslog.records[0].type, syslog.records[0].logLevel, syslog.records[0].severityBasis,
], ['info', 'other', 'critical (PRI 34)', 'Syslog log level critical · not an attack severity']);
checkTrue('Syslog severity basis distinguishes log level', syslog.records[0].severityBasis.includes('not an attack severity'));
check('Syslog timestamps with offset converted', [syslog.records[1].ts, syslog.records[1].logLevel], [
  '2026-11-10T07:15:02.000Z',
  'notice (PRI 13)',
]);
check('Syslog missing PRI leaves log level null', [syslog.records[2].logLevel, syslog.records[2].severityBasis], [
  null,
  'Syslog log level not stated — shown as info, not an attack severity',
]);
check('Syslog asset matching', [syslog.records[0].src, syslog.records[0].dst, syslog.records[1].dst, syslog.records[2].dst], [
  { status: 'unmapped', reason: 'not-stated' },
  { status: 'unmapped', reason: 'no-match' },
  { status: 'matched', assetId: 'asset-municipal-dc', name: 'Municipal DC', bases: ['name'] },
  { status: 'matched', assetId: 'asset-egov-portal', name: 'Egov Portal', bases: ['ip'] },
]);
check('Syslog row errors', syslog.issues.map((i) => [i.row, i.message]), [
  [4, 'Timestamp must include a time zone.'],
  [5, 'Syslog timestamp is missing.'],
  [7, 'RFC 3164 syslog has no year or time zone; export RFC 5424 or normalized JSON.'],
  [8, 'Syslog priority must be a number from 0 to 191.'],
  [9, 'Unsupported syslog version; only RFC 5424 version 1 is supported.'],
  [10, 'Syslog structured data is malformed.'],
]);
const syslogJson = JSON.stringify(syslog);
checkTrue('Syslog result omits messages and raw host/app fields',
  !syslogJson.includes('SECRET_') && !syslogJson.includes('host1') && !syslogJson.includes('exampleSDID') && !syslogJson.includes('ID47'));

const rfc3164Text = [
  '<34>Oct 11 22:14:15 mymachine su: Failed password for root',
  '<13>Oct 11 22:15:15 mymachine sshd[123]: Invalid user admin',
].join('\n');
const rfc3164 = mustFail(parseImportText(rfc3164Text, opts), 'rfc3164');
checkTrue('RFC 3164 failure gives explicit guidance', rfc3164.message.includes('no year or time zone') && Boolean(rfc3164.guidance?.includes('RFC 5424')));
const rfcMixed = mustOk(parseImportText(`${syslogLines[0]}\n${syslogLines[6]}`, opts));
check('mixed syslog file keeps valid row and rejects RFC 3164', [rfcMixed.records.length, rfcMixed.invalid, rfcMixed.issues[0].row], [1, 1, 2]);

// ---- synthetic fixture and filters ----

const sample = mustOk(parseImportBytes(new TextEncoder().encode(SYNTHETIC_SAMPLE), { format: 'normalized', assets }));
check('synthetic sample counts', [sample.totalRecords, sample.records.length, sample.duplicates, sample.invalid, sample.skipped], [5, 4, 1, 0, 0]);
check('synthetic sample is derived from RFC 5737 ranges only', /(?:^|[^0-9])(?:192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)/.test(SYNTHETIC_SAMPLE), true);
checkTrue('synthetic sample contains no private ranges', !/\b(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(SYNTHETIC_SAMPLE));
check('synthetic sample never returns demo descriptions', JSON.stringify(sample).includes('Synthetic demo record'), false);

// ---- prototype-key inputs stay allowlisted and never pollute objects ----

const protoInput = [
  normalized({ raw_source: '__proto__', type: 'constructor', severity: 'toString' }),
  normalized({ raw_source: 'constructor', type: '__proto__', severity: 'valueOf' }),
].map((record) => JSON.stringify(record));
const protoText = `[${protoInput.join(',')}]`;
const protoResult = mustOk(parseImportText(protoText, opts));
check('prototype-named source values degrade safely', protoResult.records.map((r) => [r.sensor, r.type, r.severity]), [
  ['Unlisted sensor', 'other', 'info'],
  ['Unlisted sensor', 'other', 'info'],
]);
check('no prototype pollution from input keys', ({} as Record<string, unknown>).polluted, undefined);
const protoSuricata = mustOk(parseImportText(JSON.stringify({
  timestamp: '2026-11-10T09:14:22Z',
  event_type: 'alert',
  src_ip: '203.0.113.44',
  dest_ip: '192.0.2.21',
  alert: { category: '__proto__', severity: 1 },
}), opts));
check('prototype-named Suricata category stays Other', [protoSuricata.records[0].type, protoSuricata.records[0].typeBasis], [
  'other',
  'Unlisted alert category — shown as Other',
]);
const protoKeyJson = `[{"__proto__":{"polluted":true},"constructor":"x","ts":"2026-11-10T09:14:22Z","type":"other","severity":"info","src":{"ip":null,"host":null,"asset_id":null},"dst":{"ip":null,"host":null,"asset_id":null}}]`;
mustOk(parseImportText(protoKeyJson, opts));
check('__proto__ JSON key does not pollute Object.prototype', ({} as Record<string, unknown>).polluted, undefined);

// ---- format override ----

const forcedFail = mustOk(parseImportText(JSON.stringify(normalized()), { ...opts, format: 'suricata' }));
check('wrong forced format reports row invalid', [forcedFail.records.length, forcedFail.invalid], [0, 1]);
const forcedZeek = mustFail(parseImportText('#fields\tts\tnote\n', { ...opts, format: 'zeek' }), 'empty');
checkTrue('empty Zeek data says nothing imported', forcedZeek.message.includes('Nothing was imported'));

if (failures > 0) throw new Error(`${failures} parse check(s) failed`);
console.log('all passed');
