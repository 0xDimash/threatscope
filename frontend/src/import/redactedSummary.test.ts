import type { Asset } from '../types/contract';
import { SYNTHETIC_SAMPLE } from './fixtures';
import { MAX_RECORDS, parseImportText } from './parse';
import {
  REDACTED_SUMMARY_FILENAME,
  REDACTED_SUMMARY_SCHEMA,
  buildRedactedLogSummary,
  createRedactedSummaryExport,
  serializeRedactedLogSummary,
} from './redactedSummary';
import type { ImportSuccess } from './types';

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
function mustOk(result: ReturnType<typeof parseImportText>): ImportSuccess {
  if (!result.ok) throw new Error(`expected success, got failure: ${JSON.stringify(result)}`);
  return result;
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

// Synthetic sample: accepted unique rows, duplicates and provenance semantics.
{
  const parsed = mustOk(parseImportText(SYNTHETIC_SAMPLE, { assets: [] }));
  const summary = buildRedactedLogSummary(parsed, 'synthetic_sample');
  check('synthetic summary schema', summary?.schema, REDACTED_SUMMARY_SCHEMA);
  check('synthetic provenance', summary?.provenance, 'synthetic_sample');
  check('synthetic counts', summary?.counts, {
    rows_read: 5,
    accepted_unique: 4,
    duplicates: 1,
    skipped: 0,
    invalid: 0,
  });
  check('synthetic severity counts', summary?.severity, {
    info: 1,
    low: 1,
    medium: 1,
    high: 1,
    critical: 0,
    unknown: 0,
  });
  check('synthetic source formats', summary?.source_formats, {
    normalized: 4,
    suricata: 0,
    zeek: 0,
    syslog: 0,
    unknown: 0,
  });
  check('synthetic source asset matches', summary?.asset_matches.source, {
    exact: 0,
    ambiguous: 0,
    unmapped_no_match: 4,
    unmapped_not_stated: 0,
    unknown: 0,
  });
  check('synthetic destination asset matches', summary?.asset_matches.destination, {
    exact: 0,
    ambiguous: 0,
    unmapped_no_match: 4,
    unmapped_not_stated: 0,
    unknown: 0,
  });
  const json = serializeRedactedLogSummary(summary!);
  const parsedJson = JSON.parse(json);
  check('summary top-level keys fixed', Object.keys(parsedJson), [
    'schema',
    'provenance',
    'counts',
    'severity',
    'source_formats',
    'asset_matches',
    'notices',
  ]);
  check('summary has no timestamps or identifiers', /2026|demo-|203\.0\.113|192\.0\.2|198\.51\.100/.test(json), false);
  check('summary fixed filename', REDACTED_SUMMARY_FILENAME, 'threatscope-log-summary.json');
  checkTrue('export filename is fixed and content matches summary', (() => {
    const out = createRedactedSummaryExport(parsed, 'synthetic_sample');
    return out?.filename === 'threatscope-log-summary.json' && out.content === json;
  })());
}

// Local imported semantics, parser count consistency and fixed labels.
{
  const input = JSON.stringify([
    { event_type: 'flow', timestamp: '2026-11-10T09:00:00Z' },
    {
      event_type: 'alert',
      timestamp: '2026-11-10T09:01:00Z',
      alert: { category: 'A Network Scan', severity: 1 },
      src_ip: '203.0.113.1',
      dest_ip: '203.0.113.2',
    },
    {
      event_type: 'alert',
      timestamp: '2026-11-10T09:01:00Z',
      alert: { category: 'A Network Scan', severity: 1 },
      src_ip: '203.0.113.1',
      dest_ip: '203.0.113.2',
    },
    {
      event_type: 'alert',
      timestamp: 'not-a-time',
      alert: { category: 'A Network Scan', severity: 1 },
      src_ip: '203.0.113.1',
      dest_ip: '203.0.113.2',
    },
  ]);
  const parsed = mustOk(parseImportText(input, { assets: [] }));
  check('local parser semantics', [
    parsed.totalRecords,
    parsed.records.length,
    parsed.duplicates,
    parsed.skipped,
    parsed.invalid,
  ], [4, 1, 1, 1, 1]);
  const summary = buildRedactedLogSummary(parsed, 'local_import')!;
  check('local provenance', summary.provenance, 'local_import');
  check('local counts match parser', summary.counts, {
    rows_read: 4,
    accepted_unique: 1,
    duplicates: 1,
    skipped: 1,
    invalid: 1,
  });
  check('local severity counts', summary.severity, {
    info: 0,
    low: 0,
    medium: 0,
    high: 1,
    critical: 0,
    unknown: 0,
  });
  check('local source formats', summary.source_formats, {
    normalized: 0,
    suricata: 1,
    zeek: 0,
    syslog: 0,
    unknown: 0,
  });
  const json = serializeRedactedLogSummary(summary);
  for (const message of [...parsed.skippedReasons.map((reason) => reason.message), ...parsed.issues.map((issue) => issue.message)]) {
    checkTrue(`parser message absent: ${message}`, !json.includes(message));
  }
  checkTrue('invalid timestamp value absent', !json.includes('not-a-time'));
  check('summary notices state no causation or risk', /do not confirm an attack, causation, compromise, or risk/.test(json), true);
  check('summary notices state aggregated counts may be sensitive', /may still be sensitive if shared/.test(json), true);
}

// Exact asset matching counts for matched, ambiguous, unmapped and not-stated endpoints.
{
  const assets: Asset[] = [
    asset({ id: 'asset-one', name: 'Asset One', ip: '203.0.113.10' }),
    asset({ id: 'asset-dup-a', name: 'Shared Node', ip: '203.0.113.20' }),
    asset({ id: 'asset-dup-b', name: 'Shared Node', ip: '203.0.113.20' }),
  ];
  const base = {
    ts: '2026-11-10T09:00:00Z',
    type: 'port_scan',
    severity: 'low',
    description: 'SENTINEL_DESCRIPTION',
    raw_source: 'suricata',
  };
  const input = JSON.stringify([
    {
      ...base,
      src: { ip: '203.0.113.10', host: null, asset_id: null },
      dst: { ip: null, host: 'Asset One', asset_id: null },
    },
    {
      ...base,
      src: { ip: '203.0.113.20', host: null, asset_id: null },
      dst: { ip: '198.51.100.200', host: null, asset_id: null },
    },
    {
      ...base,
      src: { ip: null, host: null, asset_id: null },
      dst: { ip: null, host: null, asset_id: null },
    },
    {
      ...base,
      src: { ip: null, host: null, asset_id: 'asset-one' },
      dst: { ip: null, host: 'Shared Node', asset_id: null },
    },
  ]);
  const parsed = mustOk(parseImportText(input, { assets }));
  const summary = buildRedactedLogSummary(parsed, 'local_import')!;
  check('asset matching source counts', summary.asset_matches.source, {
    exact: 2,
    ambiguous: 1,
    unmapped_no_match: 0,
    unmapped_not_stated: 1,
    unknown: 0,
  });
  check('asset matching destination counts', summary.asset_matches.destination, {
    exact: 1,
    ambiguous: 1,
    unmapped_no_match: 1,
    unmapped_not_stated: 1,
    unknown: 0,
  });
  const sumCounts = (counts: Record<string, number>): number =>
    Object.values(counts).reduce((a: number, b: number) => a + b, 0);
  check('asset matches sum to accepted records', [
    sumCounts(summary.asset_matches.source),
    sumCounts(summary.asset_matches.destination),
    summary.counts.accepted_unique,
  ], [4, 4, 4]);
  const json = serializeRedactedLogSummary(summary);
  for (const sentinel of ['Asset One', 'Shared Node', 'asset-one', 'asset-dup', '203.0.113.10', '203.0.113.20', '198.51.100.200', 'SENTINEL_DESCRIPTION', '2026-11-10']) {
    checkTrue(`asset/record sentinel absent: ${sentinel}`, !json.includes(sentinel));
  }
}

// Malicious/forged input and prototype-key labels cannot leak or pollute output.
{
  const sentinels = [
    'SENTINEL_HOST',
    '203.0.113.99',
    'https://evil.example/leak',
    '<script>alert(1)</script>',
    '2099-12-31T23:59:59.999Z',
    'SENTINEL_DESC',
    'SENTINEL_META',
    'SENTINEL_ASSET_NAME',
    'sentinel-asset-id',
    'sentinel-file-name.json',
    '/Users/secret/path',
    '__proto__',
    'constructor',
    'toString',
    'valueOf',
    'SENTINEL_SENSOR',
  ];
  const assets: Asset[] = [
    asset({ id: 'sentinel-asset-id', name: 'SENTINEL_ASSET_NAME', ip: '192.0.2.5' }),
  ];
  const input = JSON.stringify([
    {
      id: 'SENTINEL_EVENT_ID',
      ts: '2099-12-31T23:59:59.999Z',
      type: 'port_scan',
      severity: 'low',
      src: { ip: '192.0.2.5', host: 'sentinel-host.example', asset_id: null },
      dst: { ip: '203.0.113.99', host: 'sentinel-dst.example', asset_id: null },
      description: 'SENTINEL_DESC <script>alert(1)</script> https://evil.example/leak',
      meta: { secret: 'SENTINEL_META', '__proto__': { polluted: true } },
      raw_source: 'SENTINEL_SENSOR',
    },
  ]);
  const parsed = mustOk(parseImportText(input, { assets }));
  const summary = buildRedactedLogSummary(parsed, 'local_import')!;
  const json = serializeRedactedLogSummary(summary);
  for (const sentinel of sentinels) {
    checkTrue(`parsed sentinel absent: ${sentinel}`, !json.includes(sentinel));
  }

  const forged = {
    ok: true,
    formatHint: 'normalized',
    formats: ['normalized'],
    totalRecords: 2,
    duplicates: 0,
    skipped: 0,
    invalid: 0,
    skippedReasons: [{ message: 'SENTINEL_SKIPPED', count: 1 }],
    issues: [{ row: 99, message: 'SENTINEL_ISSUE' }],
    records: [
      {
        row: 1,
        format: '__proto__',
        ts: '2099-12-31T23:59:59.999Z',
        type: 'constructor',
        typeBasis: 'SENTINEL_TYPE_BASIS',
        severity: 'toString',
        severityBasis: 'SENTINEL_SEVERITY_BASIS',
        logLevel: 'SENTINEL_LEVEL',
        sensor: 'SENTINEL_SENSOR',
        src: { status: 'valueOf', assetId: 'sentinel-asset-id', name: 'SENTINEL_ASSET_NAME' },
        dst: { status: 'unmapped', reason: 'hasOwnProperty' },
      },
      {
        row: 2,
        format: 'normalized',
        ts: '2099-12-31T23:59:59.999Z',
        type: 'port_scan',
        typeBasis: 'SENTINEL_TYPE_BASIS',
        severity: 'low',
        severityBasis: 'SENTINEL_SEVERITY_BASIS',
        logLevel: null,
        sensor: 'SENTINEL_SENSOR',
        src: { status: 'matched', assetId: 'sentinel-asset-id', name: 'SENTINEL_ASSET_NAME', bases: ['id'] },
        dst: { status: 'unmapped', reason: 'not-stated' },
      },
    ],
  } as unknown as ImportSuccess;
  const forgedSummary = buildRedactedLogSummary(forged, 'local_import')!;
  check('unknown categories use fixed buckets', forgedSummary.severity, {
    info: 0,
    low: 1,
    medium: 0,
    high: 0,
    critical: 0,
    unknown: 1,
  });
  check('unknown format uses fixed bucket', forgedSummary.source_formats, {
    normalized: 1,
    suricata: 0,
    zeek: 0,
    syslog: 0,
    unknown: 1,
  });
  check('unknown asset match uses fixed bucket', forgedSummary.asset_matches.source, {
    exact: 1,
    ambiguous: 0,
    unmapped_no_match: 0,
    unmapped_not_stated: 0,
    unknown: 1,
  });
  check('unknown asset reason uses fixed bucket', forgedSummary.asset_matches.destination, {
    exact: 0,
    ambiguous: 0,
    unmapped_no_match: 0,
    unmapped_not_stated: 1,
    unknown: 1,
  });
  const forgedJson = serializeRedactedLogSummary(forgedSummary);
  for (const sentinel of sentinels) {
    checkTrue(`forged sentinel absent: ${sentinel}`, !forgedJson.includes(sentinel));
  }
  const parsedForged = JSON.parse(forgedJson);
  check('forged output has no prototype-named keys', [
    Object.prototype.hasOwnProperty.call(parsedForged, '__proto__'),
    Object.keys(parsedForged.severity),
    Object.keys(parsedForged.source_formats),
    Object.keys(parsedForged.asset_matches.source),
  ], [
    false,
    ['info', 'low', 'medium', 'high', 'critical', 'unknown'],
    ['normalized', 'suricata', 'zeek', 'syslog', 'unknown'],
    ['exact', 'ambiguous', 'unmapped_no_match', 'unmapped_not_stated', 'unknown'],
  ]);
  check('prototype not polluted', (Object.prototype as unknown as { polluted?: unknown }).polluted, undefined);
}

// Bounds, consistency, malformed inputs and provenance allowlist.
{
  const okResult = (over: Partial<ImportSuccess> = {}): ImportSuccess =>
    ({
      ok: true,
      formatHint: 'normalized',
      formats: [],
      records: [],
      totalRecords: 0,
      duplicates: 0,
      skipped: 0,
      invalid: 0,
      skippedReasons: [],
      issues: [],
      ...over,
    }) as ImportSuccess;

  checkTrue('empty valid summary allowed', buildRedactedLogSummary(okResult(), 'local_import') !== null);
  check('all count fields present at zero', buildRedactedLogSummary(okResult(), 'local_import')?.counts, {
    rows_read: 0,
    accepted_unique: 0,
    duplicates: 0,
    skipped: 0,
    invalid: 0,
  });
  check('boundary max rows accepted once', (() => {
    const s = buildRedactedLogSummary(
      okResult({ totalRecords: MAX_RECORDS, duplicates: MAX_RECORDS }),
      'local_import',
    );
    return s?.counts.rows_read === MAX_RECORDS && s.counts.duplicates === MAX_RECORDS;
  })(), true);

  const badCases: Array<[string, ImportSuccess | null | undefined, unknown]> = [
    ['null result', null, 'local_import'],
    ['non-array records', okResult({ records: {} as never }), 'local_import'],
    ['rows above bound', okResult({ totalRecords: MAX_RECORDS + 1, duplicates: MAX_RECORDS + 1 }), 'local_import'],
    ['negative count', okResult({ skipped: -1, totalRecords: 0 }), 'local_import'],
    ['fractional count', okResult({ totalRecords: 1.5, duplicates: 1.5 }), 'local_import'],
    ['NaN count', okResult({ totalRecords: Number.NaN, duplicates: Number.NaN }), 'local_import'],
    ['Infinity count', okResult({ totalRecords: Number.POSITIVE_INFINITY, duplicates: Number.POSITIVE_INFINITY }), 'local_import'],
    ['string count', okResult({ totalRecords: '1' as unknown as number, duplicates: 1 }), 'local_import'],
    ['inconsistent total', okResult({ totalRecords: 2, duplicates: 0 }), 'local_import'],
    ['inconsistent skipped', okResult({ totalRecords: 2, skipped: 1, invalid: 0, duplicates: 0 }), 'local_import'],
    ['too many records', okResult({ records: Array.from({ length: MAX_RECORDS + 1 }, () => ({})) as never }), 'local_import'],
    ['unknown provenance', okResult(), 'synthetic_sample; evil'],
    ['prototype provenance', okResult(), '__proto__'],
    ['missing provenance', okResult(), undefined],
    ['numeric provenance', okResult(), 7],
  ];
  for (const [name, result, provenance] of badCases) {
    const summary = buildRedactedLogSummary(result, provenance);
    check(`rejects ${name}`, summary, null);
    check(`export rejects ${name}`, createRedactedSummaryExport(result, provenance), null);
  }
}

if (failures > 0) throw new Error(`${failures} redacted summary check(s) failed`);
console.log('redactedSummary: ok');
