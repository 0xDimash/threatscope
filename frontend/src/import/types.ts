import type { Asset, Severity } from '../types/contract';

export const EVENT_TYPES = [
  'recon',
  'port_scan',
  'phishing',
  'credential_attack',
  'c2_beacon',
  'malware',
  'lateral_movement',
  'ddos',
  'web_attack',
  'defacement',
  'data_exfiltration',
  'ransomware',
  'scada_intrusion',
  'cctv_breach',
  'policy_violation',
  'anomaly',
  'other',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

export const FORMATS = ['normalized', 'suricata', 'zeek', 'syslog'] as const;

export type ImportFormatId = (typeof FORMATS)[number];

export type FormatChoice = 'auto' | ImportFormatId;

export const FORMAT_LABELS: Record<ImportFormatId, string> = {
  normalized: 'Normalized contract JSON',
  suricata: 'Suricata eve.json',
  zeek: 'Zeek notice.log TSV',
  syslog: 'Syslog RFC 5424',
};

export type MatchBasis = 'id' | 'ip' | 'interface' | 'name';

export type AssetMatch =
  | { status: 'matched'; assetId: string; name: string; bases: MatchBasis[] }
  | { status: 'ambiguous'; candidates: string[]; count: number }
  | { status: 'unmapped'; reason: 'not-stated' | 'no-match' };

export interface ImportedRecord {
  /** 1-based source row, array index or physical line number. */
  row: number;
  format: ImportFormatId;
  /** Canonical ISO-8601 UTC timestamp with an explicit Z suffix. */
  ts: string;
  type: EventType;
  typeBasis: string;
  severity: Severity;
  severityBasis: string;
  /** Syslog PRI severity is a log level, not an attack severity. */
  logLevel: string | null;
  sensor: string;
  src: AssetMatch;
  dst: AssetMatch;
}

export type ImportFailureCode =
  | 'empty'
  | 'binary'
  | 'encoding'
  | 'oversize'
  | 'too_many_records'
  | 'line_too_long'
  | 'unsupported'
  | 'malformed_json'
  | 'rfc3164'
  | 'read_failed';

export interface ImportFailure {
  ok: false;
  code: ImportFailureCode;
  message: string;
  guidance?: string;
}

export interface RowIssue {
  row: number;
  message: string;
}

export interface SkippedReason {
  message: string;
  count: number;
}

export interface ImportSuccess {
  ok: true;
  formatHint: ImportFormatId;
  formats: ImportFormatId[];
  records: ImportedRecord[];
  totalRecords: number;
  duplicates: number;
  skipped: number;
  invalid: number;
  skippedReasons: SkippedReason[];
  issues: RowIssue[];
}

export type ImportResult = ImportSuccess | ImportFailure;

export interface ParseOptions {
  format?: FormatChoice;
  assets?: readonly Asset[];
}
