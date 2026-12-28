import type { Asset, Severity } from '../types/contract';
import { buildAssetIndex, matchEndpoint, type AssetIndex, type EndpointLookup } from './assetMatch';
import {
  EVENT_TYPES,
  FORMATS,
  type EventType,
  type FormatChoice,
  type ImportedRecord,
  type ImportFailure,
  type ImportFormatId,
  type ImportResult,
  type ImportSuccess,
  type ParseOptions,
  type RowIssue,
  type SkippedReason,
} from './types';
import {
  canonicalUtcTimestamp,
  isValidHostToken,
  normalizeIp,
  zeekEpochToUtc,
} from './validate';

export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_RECORDS = 5000;
export const MAX_LINE_CHARS = 16384;

const SEVERITY_SET = new Set<Severity>(['info', 'low', 'medium', 'high', 'critical']);
const EVENT_TYPE_SET = new Set<string>(EVENT_TYPES);

const SENSOR_LABELS = new Map<string, string>([
  ['suricata', 'Suricata'],
  ['zeek', 'Zeek'],
  ['syslog', 'Syslog'],
  ['win_evtx', 'Windows Event Log'],
]);

const SURICATA_CATEGORY_TO_TYPE = new Map<string, EventType>([
  ['attempted information leak', 'data_exfiltration'],
  ['information leak', 'data_exfiltration'],
  ['web application attack', 'web_attack'],
  ['exploit kit activity detected', 'web_attack'],
  ['attempted administrator privilege gain', 'credential_attack'],
  ['successful administrator privilege gain', 'credential_attack'],
  ['attempted user privilege gain', 'credential_attack'],
  ['successful user privilege gain', 'credential_attack'],
  ['attempted credential theft', 'credential_attack'],
  ['credential theft', 'credential_attack'],
  ['detection of a network scan', 'port_scan'],
  ['attempted recon', 'recon'],
  ['attempted denial of service', 'ddos'],
  ['denial of service', 'ddos'],
  ['a network trojan was detected', 'malware'],
  ['targeted malicious activity was detected', 'malware'],
  ['malware command and control activity detected', 'c2_beacon'],
  ['command and control', 'c2_beacon'],
  ['potential corporate privacy violation', 'policy_violation'],
  ['unusual client port', 'anomaly'],
  ['potentially bad traffic', 'anomaly'],
  ['misc activity', 'anomaly'],
  ['generic protocol command decode', 'anomaly'],
  ['unknown traffic', 'anomaly'],
]);

const SURICATA_LEVEL_SEVERITY = new Map<number, Severity>([
  [1, 'high'],
  [2, 'medium'],
  [3, 'low'],
]);

type ZeekRule = readonly [prefix: string, type: EventType, severity: Severity];

// Mirrors backend/app/ingest/zeek.py NOTICE_RULES; longest matching prefix wins.
const ZEEK_NOTICE_RULES: readonly ZeekRule[] = [
  ['Scan::Port_Scan', 'port_scan', 'medium'],
  ['Scan::VulnerabilityScan', 'recon', 'medium'],
  ['Scan::Address_Scan', 'recon', 'low'],
  ['SSH::Password_Guessing', 'credential_attack', 'high'],
  ['SSH::Bruteforce', 'credential_attack', 'high'],
  ['HTTP::SQL_Injection', 'web_attack', 'high'],
  ['HTTP::Directory_Traversal', 'web_attack', 'medium'],
  ['C2::', 'c2_beacon', 'high'],
  ['DNS::Tunnel', 'c2_beacon', 'high'],
  ['Policy::', 'policy_violation', 'low'],
  ['Weird::', 'anomaly', 'low'],
  ['CaptureLoss::', 'anomaly', 'info'],
];
const ZEEK_RULES_BY_PREFIX = [...ZEEK_NOTICE_RULES].sort((a, b) => b[0].length - a[0].length);

const SYSLOG_SEVERITY_NAMES = [
  'emergency',
  'alert',
  'critical',
  'error',
  'warning',
  'notice',
  'informational',
  'debug',
] as const;

const RFC3164_START_RE =
  /^(?:<\d{1,3}>)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{2}:\d{2}:\d{2}\s/;
const RFC5424_START_RE = /^(?:<\d{1,3}>)?1 \S+ \S+ \S+ \S+ \S+ /;

function fail(code: ImportFailure['code'], message: string, guidance?: string): ImportFailure {
  return guidance ? { ok: false, code, message, guidance } : { ok: false, code, message };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** JSON document semantics: object key order and whitespace do not change a duplicate. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(',')}}`;
}

function canonicalPairs(pairs: readonly (readonly [string, string])[]): string {
  return `[${[...pairs]
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`)
    .join(',')}]`;
}

interface ParserContext {
  index: AssetIndex;
  seen: Set<string>;
  records: ImportedRecord[];
  issues: RowIssue[];
  skippedReasons: Map<string, number>;
  formats: Set<ImportFormatId>;
  totalRecords: number;
  duplicates: number;
  skipped: number;
  invalid: number;
}

function issue(ctx: ParserContext, row: number, message: string): void {
  ctx.invalid += 1;
  ctx.issues.push({ row, message });
}

function skip(ctx: ParserContext, message: string): void {
  ctx.skipped += 1;
  ctx.skippedReasons.set(message, (ctx.skippedReasons.get(message) ?? 0) + 1);
}

function readIpField(
  raw: unknown,
  invalidMessage: string,
): { ok: true; ip: string | null } | { ok: false; message: string } {
  if (raw === null || raw === undefined) return { ok: true, ip: null };
  if (typeof raw !== 'string') return { ok: false, message: invalidMessage };
  const text = raw.trim();
  if (!text) return { ok: true, ip: null };
  const normalized = normalizeIp(text);
  if (!normalized) return { ok: false, message: invalidMessage };
  return { ok: true, ip: normalized };
}

function readHostField(
  raw: unknown,
  invalidMessage: string,
): { ok: true; host: string | null } | { ok: false; message: string } {
  if (raw === null || raw === undefined) return { ok: true, host: null };
  if (typeof raw !== 'string') return { ok: false, message: invalidMessage };
  const text = raw.trim();
  if (!text) return { ok: true, host: null };
  if (!normalizeIp(text) && !isValidHostToken(text)) return { ok: false, message: invalidMessage };
  return { ok: true, host: text };
}

function readAssetHint(raw: unknown): { ok: true; assetId: string | null } | { ok: false; message: string } {
  if (raw === null || raw === undefined) return { ok: true, assetId: null };
  if (typeof raw !== 'string') return { ok: false, message: 'Asset reference must be text or null.' };
  const text = raw.trim();
  if (!text) return { ok: true, assetId: null };
  if (text.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(text)) return { ok: true, assetId: null };
  return { ok: true, assetId: text };
}

function readNormalizedEndpoint(
  raw: unknown,
  side: 'source' | 'destination',
): { ok: true; endpoint: EndpointLookup } | { ok: false; message: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, message: `${side === 'source' ? 'Source' : 'Destination'} endpoint is missing or not an object.` };
  }
  const ip = readIpField(
    raw.ip,
    `${side === 'source' ? 'Source' : 'Destination'} IP is not a valid IP address.`,
  );
  if (!ip.ok) return ip;
  const host = readHostField(
    raw.host,
    `${side === 'source' ? 'Source' : 'Destination'} host is not a valid host name.`,
  );
  if (!host.ok) return host;
  const asset = readAssetHint(raw.asset_id);
  if (!asset.ok) return asset;
  return { ok: true, endpoint: { ip: ip.ip, host: host.host, assetId: asset.assetId } };
}

function finishRecord(
  ctx: ParserContext,
  fingerprint: string,
  makeRecord: () => ImportedRecord,
): void {
  if (ctx.seen.has(fingerprint)) {
    ctx.duplicates += 1;
    return;
  }
  ctx.seen.add(fingerprint);
  ctx.records.push(makeRecord());
}

function normalizedSensor(raw: unknown): string {
  if (typeof raw !== 'string') return 'Not stated';
  const key = raw.trim().toLowerCase();
  return SENSOR_LABELS.get(key) ?? 'Unlisted sensor';
}

function processNormalizedRecord(
  obj: Record<string, unknown>,
  row: number,
  ctx: ParserContext,
): void {
  const ts = canonicalUtcTimestamp(obj.ts);
  if (!ts.ok) return issue(ctx, row, ts.message);

  if (typeof obj.type !== 'string' || !obj.type.trim()) {
    return issue(ctx, row, 'Event type must be text.');
  }
  if (typeof obj.severity !== 'string' || !obj.severity.trim()) {
    return issue(ctx, row, 'Severity must be text.');
  }
  const rawType = obj.type.trim();
  const knownType = EVENT_TYPE_SET.has(rawType);
  const type: EventType = knownType ? (rawType as EventType) : 'other';
  const typeBasis = knownType
    ? 'Contract event type · source-reported'
    : 'Unlisted event type — shown as Other';

  const rawSeverity = obj.severity.trim().toLowerCase();
  const knownSeverity = SEVERITY_SET.has(rawSeverity as Severity);
  const severity: Severity = knownSeverity ? (rawSeverity as Severity) : 'info';
  const severityBasis = knownSeverity
    ? 'Contract severity · source-reported'
    : 'Unlisted severity — shown as info';

  const src = readNormalizedEndpoint(obj.src, 'source');
  if (!src.ok) return issue(ctx, row, src.message);
  const dst = readNormalizedEndpoint(obj.dst, 'destination');
  if (!dst.ok) return issue(ctx, row, dst.message);

  const srcMatch = matchEndpoint(src.endpoint, ctx.index);
  const dstMatch = matchEndpoint(dst.endpoint, ctx.index);
  const sensor = normalizedSensor(obj.raw_source);

  let fingerprint: string;
  try {
    fingerprint = canonicalJson(obj);
  } catch {
    return issue(ctx, row, 'Record is too deeply nested to compare.');
  }

  ctx.formats.add('normalized');
  finishRecord(ctx, fingerprint, () => ({
    row,
    format: 'normalized',
    ts: ts.iso,
    type,
    typeBasis,
    severity,
    severityBasis,
    logLevel: null,
    sensor,
    src: srcMatch,
    dst: dstMatch,
  }));
}

function suricataLevel(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isInteger(raw)) {
    return raw >= 1 && raw <= 255 ? raw : null;
  }
  if (typeof raw === 'string' && /^\s*\d{1,3}\s*$/.test(raw)) {
    const value = Number(raw.trim());
    return value >= 1 && value <= 255 ? value : null;
  }
  return null;
}

function processSuricataRecord(
  obj: Record<string, unknown>,
  row: number,
  ctx: ParserContext,
): void {
  const eventType = obj.event_type;
  if (typeof eventType !== 'string' || !eventType.trim()) {
    return issue(ctx, row, 'Suricata record is missing event_type.');
  }
  if (eventType !== 'alert') {
    ctx.formats.add('suricata');
    skip(ctx, 'Non-alert Suricata record (flow/context ignored)');
    return;
  }
  const alert = obj.alert;
  if (!isPlainObject(alert)) {
    return issue(ctx, row, 'Suricata alert object is missing.');
  }

  const ts = canonicalUtcTimestamp(obj.timestamp);
  if (!ts.ok) return issue(ctx, row, ts.message);

  const rawCategory = typeof alert.category === 'string' ? alert.category.trim().toLowerCase() : '';
  const mappedType = rawCategory ? SURICATA_CATEGORY_TO_TYPE.get(rawCategory) : undefined;
  const type: EventType = mappedType ?? 'other';
  const typeBasis = mappedType
    ? 'Suricata alert category · source-reported'
    : rawCategory
      ? 'Unlisted alert category — shown as Other'
      : 'No alert category — shown as Other';

  const level = suricataLevel(alert.severity);
  const severity: Severity = level === null ? 'info' : (SURICATA_LEVEL_SEVERITY.get(level) ?? 'info');
  const severityBasis =
    level === null
      ? 'No usable source-reported Suricata level — shown as info'
      : level >= 1 && level <= 3
        ? `Suricata alert level ${level} · source-reported`
        : `Suricata alert level ${level} · source-reported, shown as info`;

  const src = readIpField(obj.src_ip, 'Suricata source IP is not a valid IP address.');
  if (!src.ok) return issue(ctx, row, src.message);
  const dst = readIpField(obj.dest_ip, 'Suricata destination IP is not a valid IP address.');
  if (!dst.ok) return issue(ctx, row, dst.message);

  const srcMatch = matchEndpoint({ ip: src.ip, host: null, assetId: null }, ctx.index);
  const dstMatch = matchEndpoint({ ip: dst.ip, host: null, assetId: null }, ctx.index);

  let fingerprint: string;
  try {
    fingerprint = canonicalJson(obj);
  } catch {
    return issue(ctx, row, 'Record is too deeply nested to compare.');
  }

  ctx.formats.add('suricata');
  finishRecord(ctx, fingerprint, () => ({
    row,
    format: 'suricata',
    ts: ts.iso,
    type,
    typeBasis,
    severity,
    severityBasis,
    logLevel: null,
    sensor: 'Suricata',
    src: srcMatch,
    dst: dstMatch,
  }));
}

function processJsonRecord(
  obj: Record<string, unknown>,
  row: number,
  forced: 'normalized' | 'suricata' | null,
  ctx: ParserContext,
): void {
  const isSuricata =
    forced === 'suricata' ||
    (forced === null && (Object.prototype.hasOwnProperty.call(obj, 'event_type') || isPlainObject(obj.alert)));
  if (isSuricata) processSuricataRecord(obj, row, ctx);
  else processNormalizedRecord(obj, row, ctx);
}

function parseJsonInput(
  content: string,
  forced: 'normalized' | 'suricata' | null,
  ctx: ParserContext,
): ImportSuccess | ImportFailure {
  const trimmed = content.trim();
  if (!trimmed) return fail('empty', 'The file is empty. Nothing was imported.');
  const first = trimmed[0];
  if (first !== '{' && first !== '[') {
    return fail(
      'malformed_json',
      'The file does not contain a JSON array, object, or JSON lines. Nothing was imported.',
    );
  }

  let parsedWhole: unknown;
  let wholeParsed = false;
  if (first === '[') {
    try {
      parsedWhole = JSON.parse(trimmed);
      wholeParsed = true;
    } catch {
      return fail('malformed_json', 'The JSON array could not be parsed. Nothing was imported.');
    }
  } else {
    try {
      parsedWhole = JSON.parse(trimmed);
      wholeParsed = true;
    } catch {
      wholeParsed = false;
    }
  }

  if (!wholeParsed && first === '{') {
    const nonBlank = content.split('\n').filter((line) => line.trim()).length;
    if (nonBlank === 1 || content.split('\n').find((line) => line.trim())?.trim() === '{') {
      return fail('malformed_json', 'The JSON object could not be parsed. Nothing was imported.');
    }
  }

  if (wholeParsed) {
    if (Array.isArray(parsedWhole)) {
      if (parsedWhole.length === 0) {
        return fail('empty', 'The JSON array contains no records. Nothing was imported.');
      }
      if (parsedWhole.length > MAX_RECORDS) {
        return fail('too_many_records', 'The file has more than 5,000 records. Nothing was imported.');
      }
      parsedWhole.forEach((item, index) => {
        ctx.totalRecords += 1;
        if (!isPlainObject(item)) return issue(ctx, index + 1, 'Record is not a JSON object.');
        processJsonRecord(item, index + 1, forced, ctx);
      });
    } else if (isPlainObject(parsedWhole)) {
      ctx.totalRecords += 1;
      processJsonRecord(parsedWhole, 1, forced, ctx);
    } else {
      return fail('malformed_json', 'The JSON document must be an object or an array of objects.');
    }
    return success(ctx, forced ?? 'normalized');
  }

  // Single-line parse failed: JSON Lines (one object per non-blank physical line).
  const lines = content.split('\n');
  let nonBlank = 0;
  for (const line of lines) {
    if (line.trim()) nonBlank += 1;
  }
  if (nonBlank === 0) return fail('empty', 'The file is empty. Nothing was imported.');
  if (nonBlank > MAX_RECORDS) {
    return fail('too_many_records', 'The file has more than 5,000 records. Nothing was imported.');
  }

  lines.forEach((line, index) => {
    const text = line.trim();
    if (!text) return;
    const row = index + 1;
    ctx.totalRecords += 1;
    if (!text.startsWith('{')) return issue(ctx, row, 'Line is not a JSON object.');
    let item: unknown;
    try {
      item = JSON.parse(text);
    } catch {
      return issue(ctx, row, 'Malformed JSON line.');
    }
    if (!isPlainObject(item)) return issue(ctx, row, 'Record is not a JSON object.');
    processJsonRecord(item, row, forced, ctx);
  });
  return success(ctx, forced ?? 'normalized');
}

function unescapeZeek(value: string): string {
  return value.replace(/\\x([0-9a-fA-F]{2})/g, (_match, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function decodeZeekSeparator(value: string): string | null {
  const text = value.trim();
  if (/^\\x[0-9a-fA-F]{2}$/.test(text)) return String.fromCharCode(parseInt(text.slice(2), 16));
  if (text.length === 1) return text;
  return null;
}

function cleanZeek(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const stripped = raw.trim();
  if (!stripped || stripped === '-' || stripped === '(empty)') return null;
  return unescapeZeek(stripped);
}

function classifyZeekNotice(note: string | null): { type: EventType; severity: Severity } | null {
  if (!note) return null;
  for (const [prefix, type, severity] of ZEEK_RULES_BY_PREFIX) {
    if (note.startsWith(prefix)) return { type, severity };
  }
  return null;
}

function isZeekDirective(body: string, name: string): boolean {
  if (!body.startsWith(name)) return false;
  if (body.length === name.length) return true;
  const next = body[name.length];
  return next === ' ' || next === '\t';
}

function parseZeekInput(content: string, ctx: ParserContext): ImportSuccess | ImportFailure {
  const lines = content.split('\n');
  let separator = '\t';
  let declaredSeparator: string | null = null;
  let fieldNames: string[] | null = null;
  let path: string | null = null;
  const dataLines: Array<{ row: number; line: string }> = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;
    if (line.startsWith('#')) {
      const body = line.slice(1);
      if (isZeekDirective(body, 'separator')) {
        const raw = body.slice('separator'.length);
        const value = raw.replace(/^[ \t]/, '');
        const decoded = decodeZeekSeparator(value);
        if (!decoded || decoded === '\n' || decoded === '\r') {
          return fail('unsupported', 'The Zeek #separator directive is not valid. Nothing was imported.');
        }
        if (
          (declaredSeparator !== null && declaredSeparator !== decoded) ||
          (fieldNames !== null && decoded !== separator)
        ) {
          return fail(
            'unsupported',
            'The Zeek file changes #separator between concatenated logs. Nothing was imported.',
          );
        }
        declaredSeparator = decoded;
        separator = decoded;
      } else if (isZeekDirective(body, 'fields')) {
        let raw = body.slice('fields'.length);
        if (raw.startsWith(' ') || raw.startsWith('\t')) raw = raw.slice(1);
        if (separator !== '\t' && raw.startsWith(separator)) raw = raw.slice(separator.length);
        const names = raw ? raw.split(separator) : [];
        if (new Set(names).size !== names.length) {
          return fail(
            'unsupported',
            'The Zeek #fields header contains duplicate field names. Nothing was imported.',
          );
        }
        if (fieldNames !== null) {
          const previous = fieldNames;
          const changed =
            names.length !== previous.length ||
            names.some((name, position) => name !== previous[position]);
          if (changed) {
            return fail(
              'unsupported',
              'The Zeek file changes #fields between concatenated logs. Nothing was imported.',
            );
          }
        }
        fieldNames = names;
      } else if (isZeekDirective(body, 'path')) {
        const nextPath = body.slice('path'.length).replace(/^[ \t]/, '').trim();
        if (path !== null && path !== nextPath) {
          return fail(
            'unsupported',
            'The Zeek file changes #path between concatenated logs. Nothing was imported.',
          );
        }
        path = nextPath;
      }
      continue;
    }
    if (!fieldNames || fieldNames.length === 0) {
      return fail(
        'unsupported',
        'The Zeek file contains data before a valid #fields header. Nothing was imported.',
      );
    }
    dataLines.push({ row: index + 1, line });
  }

  if (!fieldNames || fieldNames.length === 0) {
    return fail(
      'unsupported',
      'Only Zeek notice.log TSV with a #fields header is supported. Nothing was imported.',
    );
  }
  if (path && path !== 'notice' && path !== 'notice.log') {
    return fail(
      'unsupported',
      'Only Zeek notice.log TSV is supported; other Zeek log paths are not imported.',
    );
  }
  const fieldIndex = new Map<string, number>();
  fieldNames.forEach((name, index) => {
    if (!fieldIndex.has(name)) fieldIndex.set(name, index);
  });
  if (!fieldIndex.has('ts') || !fieldIndex.has('note')) {
    return fail(
      'unsupported',
      'Only Zeek notice.log TSV with ts and note columns is supported. Nothing was imported.',
    );
  }
  if (dataLines.length === 0) {
    return fail('empty', 'The Zeek file contains no notice records. Nothing was imported.');
  }
  if (dataLines.length > MAX_RECORDS) {
    return fail('too_many_records', 'The file has more than 5,000 records. Nothing was imported.');
  }

  for (const { row, line } of dataLines) {
    ctx.totalRecords += 1;
    const parts = line.split(separator);
    if (parts.length !== fieldNames.length) {
      issue(ctx, row, 'Zeek row does not match the #fields column count.');
      continue;
    }
    const valueOf = (name: string): string | undefined => {
      const index = fieldIndex.get(name);
      return index === undefined ? undefined : parts[index];
    };

    const ts = zeekEpochToUtc(cleanZeek(valueOf('ts')) ?? '');
    if (!ts.ok) {
      issue(ctx, row, ts.message);
      continue;
    }

    const srcRaw =
      cleanZeek(valueOf('src')) ?? cleanZeek(valueOf('id.orig_h'));
    const dstRaw =
      cleanZeek(valueOf('dst')) ?? cleanZeek(valueOf('id.resp_h'));
    let srcIp: string | null = null;
    if (srcRaw !== null) {
      srcIp = normalizeIp(srcRaw);
      if (!srcIp) {
        issue(ctx, row, 'Zeek source address is not a valid IP address.');
        continue;
      }
    }
    let dstIp: string | null = null;
    if (dstRaw !== null) {
      dstIp = normalizeIp(dstRaw);
      if (!dstIp) {
        issue(ctx, row, 'Zeek destination address is not a valid IP address.');
        continue;
      }
    }

    const note = cleanZeek(valueOf('note'));
    const classified = classifyZeekNotice(note);
    const type: EventType = classified?.type ?? 'other';
    const severity: Severity = classified?.severity ?? 'info';
    const typeBasis = classified
      ? 'Zeek notice rule · source-reported'
      : 'Unclassified Zeek notice — shown as Other';
    const severityBasis = classified
      ? 'Zeek notice rule · source-reported'
      : 'No Zeek notice rule — shown as info';
    const srcMatch = matchEndpoint({ ip: srcIp, host: null, assetId: null }, ctx.index);
    const dstMatch = matchEndpoint({ ip: dstIp, host: null, assetId: null }, ctx.index);
    const fingerprint = canonicalPairs(fieldNames.map((name, index) => [name, parts[index]]));

    ctx.formats.add('zeek');
    finishRecord(ctx, fingerprint, () => ({
      row,
      format: 'zeek',
      ts: ts.iso,
      type,
      typeBasis,
      severity,
      severityBasis,
      logLevel: null,
      sensor: 'Zeek',
      src: srcMatch,
      dst: dstMatch,
    }));
  }
  return success(ctx, 'zeek');
}

interface SyslogParsed {
  pri: number | null;
  timestamp: unknown;
  hostname: string;
  valid: boolean;
  error?: string;
}

function parseSyslogStructured(rest: string): { ok: true } | { ok: false; message: string } {
  if (rest.startsWith('-')) {
    if (rest.length === 1 || rest[1] === ' ') return { ok: true };
    return { ok: false, message: 'Syslog structured data is malformed.' };
  }
  if (!rest.startsWith('[')) return { ok: false, message: 'Syslog structured data is malformed.' };
  let cursor = 0;
  while (cursor < rest.length && rest[cursor] === '[') {
    cursor += 1;
    let closed = false;
    while (cursor < rest.length) {
      const ch = rest[cursor];
      if (ch === '\\') {
        if (cursor + 1 >= rest.length) return { ok: false, message: 'Syslog structured data is malformed.' };
        cursor += 2;
        continue;
      }
      if (ch === ']') {
        cursor += 1;
        closed = true;
        break;
      }
      cursor += 1;
    }
    if (!closed) return { ok: false, message: 'Syslog structured data is malformed.' };
    if (cursor < rest.length && rest[cursor] !== '[' && rest[cursor] !== ' ') {
      return { ok: false, message: 'Syslog structured data is malformed.' };
    }
  }
  if (cursor < rest.length && rest[cursor] !== ' ') {
    return { ok: false, message: 'Syslog structured data is malformed.' };
  }
  return { ok: true };
}

function parseSyslogLine(line: string): SyslogParsed {
  let rest = line;
  let pri: number | null = null;
  if (rest.startsWith('<')) {
    const priMatch = /^<(\d{1,3})>/.exec(rest);
    if (!priMatch) {
      return { pri: null, timestamp: null, hostname: '-', valid: false, error: 'Syslog priority is malformed.' };
    }
    pri = Number(priMatch[1]);
    if (!Number.isInteger(pri) || pri < 0 || pri > 191) {
      return { pri: null, timestamp: null, hostname: '-', valid: false, error: 'Syslog priority must be a number from 0 to 191.' };
    }
    rest = rest.slice(priMatch[0].length);
  }

  const header = /^(\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (.+)$/.exec(rest);
  if (!header) {
    return { pri, timestamp: null, hostname: '-', valid: false, error: 'Syslog line is not a valid RFC 5424 message.' };
  }
  const [, version, timestamp, hostname, , , , sdAndMsg] = header;
  if (!/^[1-9]\d*$/.test(version)) {
    return { pri, timestamp: null, hostname: '-', valid: false, error: 'Syslog line is not a valid RFC 5424 message.' };
  }
  if (version !== '1') {
    return {
      pri,
      timestamp: null,
      hostname: '-',
      valid: false,
      error: 'Unsupported syslog version; only RFC 5424 version 1 is supported.',
    };
  }
  const structured = parseSyslogStructured(sdAndMsg);
  if (!structured.ok) {
    return { pri, timestamp: timestamp, hostname: hostname, valid: false, error: structured.message };
  }
  return { pri, timestamp: timestamp, hostname, valid: true };
}

function parseSyslogInput(content: string, ctx: ParserContext): ImportSuccess | ImportFailure {
  const lines = content.split('\n');
  const firstLine = lines.find((line) => line.trim());
  if (!firstLine) return fail('empty', 'The file is empty. Nothing was imported.');
  if (RFC3164_START_RE.test(firstLine.trim())) {
    return fail(
      'rfc3164',
      'RFC 3164 syslog is not supported because it has no year or time zone. Nothing was imported.',
      'Export RFC 5424 syslog (which includes a year and an explicit time zone) or use normalized JSON.',
    );
  }
  const nonBlank = lines.filter((line) => line.trim()).length;
  if (nonBlank > MAX_RECORDS) {
    return fail('too_many_records', 'The file has more than 5,000 records. Nothing was imported.');
  }

  lines.forEach((rawLine, index) => {
    if (!rawLine.trim()) return;
    const row = index + 1;
    ctx.totalRecords += 1;
    const line = rawLine.trim();
    if (RFC3164_START_RE.test(line)) {
      issue(
        ctx,
        row,
        'RFC 3164 syslog has no year or time zone; export RFC 5424 or normalized JSON.',
      );
      return;
    }
    const parsed = parseSyslogLine(line);
    if (!parsed.valid) {
      issue(ctx, row, parsed.error ?? 'Syslog line could not be parsed.');
      return;
    }
    if (parsed.timestamp === '-' || parsed.timestamp === null || parsed.timestamp === undefined) {
      issue(ctx, row, 'Syslog timestamp is missing.');
      return;
    }
    const ts = canonicalUtcTimestamp(parsed.timestamp);
    if (!ts.ok) {
      issue(ctx, row, ts.message);
      return;
    }

    let dstIp: string | null = null;
    let dstHost: string | null = null;
    if (parsed.hostname !== '-') {
      const hostText = parsed.hostname.trim();
      const normalizedIp = normalizeIp(hostText);
      if (normalizedIp) dstIp = normalizedIp;
      else if (isValidHostToken(hostText)) dstHost = hostText.toLowerCase();
      else {
        issue(ctx, row, 'Syslog hostname is not valid.');
        return;
      }
    }

    let logLevel: string | null = null;
    let severityBasis = 'Syslog log level not stated — shown as info, not an attack severity';
    if (parsed.pri !== null) {
      const levelName = SYSLOG_SEVERITY_NAMES[parsed.pri % 8];
      logLevel = `${levelName} (PRI ${parsed.pri})`;
      severityBasis = `Syslog log level ${levelName} · not an attack severity`;
    }
    const srcMatch = matchEndpoint({ ip: null, host: null, assetId: null }, ctx.index);
    const dstMatch = matchEndpoint({ ip: dstIp, host: dstHost, assetId: null }, ctx.index);

    ctx.formats.add('syslog');
    finishRecord(ctx, rawLine, () => ({
      row,
      format: 'syslog',
      ts: ts.iso,
      type: 'other',
      typeBasis: 'Unclassified syslog entry — shown as Other',
      severity: 'info',
      severityBasis,
      logLevel,
      sensor: 'Syslog',
      src: srcMatch,
      dst: dstMatch,
    }));
  });
  return success(ctx, 'syslog');
}

function success(ctx: ParserContext, formatHint: ImportFormatId): ImportSuccess {
  const skippedReasons: SkippedReason[] = [...ctx.skippedReasons.entries()]
    .map(([message, count]) => ({ message, count }))
    .sort((a, b) => b.count - a.count || a.message.localeCompare(b.message));
  const formats = FORMATS.filter((format) => ctx.formats.has(format));
  return {
    ok: true,
    formatHint,
    formats,
    records: ctx.records,
    totalRecords: ctx.totalRecords,
    duplicates: ctx.duplicates,
    skipped: ctx.skipped,
    invalid: ctx.invalid,
    skippedReasons,
    issues: ctx.issues,
  };
}

function newContext(assets: readonly Asset[] | undefined): ParserContext {
  return {
    index: buildAssetIndex(assets),
    seen: new Set(),
    records: [],
    issues: [],
    skippedReasons: new Map(),
    formats: new Set(),
    totalRecords: 0,
    duplicates: 0,
    skipped: 0,
    invalid: 0,
  };
}

function resolveAutoFormat(text: string): ImportFormatId | ImportFailure {
  const lines = text.split('\n');
  const firstRaw = lines.find((line) => line.trim());
  if (!firstRaw) return fail('empty', 'The file is empty. Nothing was imported.');
  const first = firstRaw.trim();
  if (first.startsWith('{') || first.startsWith('[')) return 'normalized';
  if (/^#(?:separator|fields|path)\b/.test(first)) return 'zeek';
  if (RFC3164_START_RE.test(first)) return jsonRfc3164Failure();
  if (RFC5424_START_RE.test(first)) return 'syslog';
  if (first.startsWith('#')) {
    return fail(
      'unsupported',
      'Unrecognized text format. Nothing was imported.',
      'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog. CSV is not supported.',
    );
  }
  if (first.includes(',')) {
    return fail(
      'unsupported',
      'CSV is not supported. Nothing was imported.',
      'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog.',
    );
  }
  return fail(
    'unsupported',
    'Unrecognized text format. Nothing was imported.',
    'Use normalized contract JSON, Suricata eve.json, Zeek notice.log TSV, or RFC 5424 syslog.',
  );
}

function jsonRfc3164Failure(): ImportFailure {
  return fail(
    'rfc3164',
    'RFC 3164 syslog is not supported because it has no year or time zone. Nothing was imported.',
    'Export RFC 5424 syslog (which includes a year and an explicit time zone) or use normalized JSON.',
  );
}

export function parseImportBytes(bytes: Uint8Array, options: ParseOptions = {}): ImportResult {
  if (bytes.byteLength > MAX_FILE_BYTES) {
    return fail('oversize', 'The file is larger than the 2 MiB limit. Nothing was imported.');
  }
  if (bytes.byteLength === 0) return fail('empty', 'The file is empty. Nothing was imported.');
  if (bytes.includes(0)) {
    return fail('binary', 'The file contains binary data or NUL bytes and was not imported.');
  }

  let decoded: string;
  try {
    decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return fail('encoding', 'The file is not valid UTF-8 text and was not imported.');
  }
  if (decoded.charCodeAt(0) === 0xfeff) decoded = decoded.slice(1);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(decoded)) {
    return fail('binary', 'The file contains binary data or control characters and was not imported.');
  }
  const text = decoded.replace(/\r\n?/g, '\n');
  if (!text.trim()) return fail('empty', 'The file is empty. Nothing was imported.');

  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].length > MAX_LINE_CHARS) {
      return fail(
        'line_too_long',
        `Line ${index + 1} is longer than the 16,384-character limit. Nothing was imported.`,
      );
    }
  }

  const choice: FormatChoice = options.format ?? 'auto';
  let resolved: ImportFormatId | ImportFailure;
  let forcedJson: 'normalized' | 'suricata' | null = null;
  if (choice === 'auto') {
    resolved = resolveAutoFormat(text);
  } else if ((FORMATS as readonly string[]).includes(choice)) {
    resolved = choice;
    if (choice === 'normalized' || choice === 'suricata') forcedJson = choice;
  } else {
    resolved = fail('unsupported', 'The selected format is not supported. Nothing was imported.');
  }
  if (typeof resolved !== 'string') return resolved;

  const ctx = newContext(options.assets);
  if (resolved === 'normalized' || resolved === 'suricata') {
    return parseJsonInput(text, forcedJson, ctx);
  }
  if (resolved === 'zeek') return parseZeekInput(text, ctx);
  return parseSyslogInput(text, ctx);
}

/** Convenience for callers holding text; invalid UTF-16 lone surrogates become U+FFFD. */
export function parseImportText(text: string, options: ParseOptions = {}): ImportResult {
  return parseImportBytes(new TextEncoder().encode(text), options);
}
