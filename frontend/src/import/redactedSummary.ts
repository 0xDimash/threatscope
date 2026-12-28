import { MAX_RECORDS } from './parse';
import type { ImportSuccess, ImportedRecord } from './types';

export const REDACTED_SUMMARY_FILENAME = 'threatscope-log-summary.json';
export const REDACTED_SUMMARY_SCHEMA = 'threatscope.log-review-summary.v1';

export type SummaryProvenance = 'synthetic_sample' | 'local_import';

const SEVERITY_BUCKETS = ['info', 'low', 'medium', 'high', 'critical'] as const;
const FORMAT_BUCKETS = ['normalized', 'suricata', 'zeek', 'syslog'] as const;
const MATCH_BUCKETS = ['exact', 'ambiguous', 'unmapped_no_match', 'unmapped_not_stated'] as const;
const PROVENANCES = new Set<SummaryProvenance>(['synthetic_sample', 'local_import']);
const SEVERITY_SET = new Set<string>(SEVERITY_BUCKETS);
const FORMAT_SET = new Set<string>(FORMAT_BUCKETS);

type SeverityBucket = (typeof SEVERITY_BUCKETS)[number] | 'unknown';
type FormatBucket = (typeof FORMAT_BUCKETS)[number] | 'unknown';
type MatchBucket = (typeof MATCH_BUCKETS)[number] | 'unknown';

export type MatchCounts = Record<MatchBucket, number>;

export interface RedactedLogSummary {
  schema: typeof REDACTED_SUMMARY_SCHEMA;
  provenance: SummaryProvenance;
  counts: {
    rows_read: number;
    accepted_unique: number;
    duplicates: number;
    skipped: number;
    invalid: number;
  };
  severity: Record<SeverityBucket, number>;
  source_formats: Record<FormatBucket, number>;
  asset_matches: {
    source: MatchCounts;
    destination: MatchCounts;
  };
  notices: {
    contents: string;
    scope: string;
    sharing: string;
  };
}

const NOTICE_CONTENTS =
  'Fixed-schema aggregate counts only. No raw records, hosts, IP addresses, asset names or IDs, filenames, paths, descriptions, snippets, or timestamps are included.';
const NOTICE_SCOPE =
  'Aggregate counts from a local log review only. They do not confirm an attack, causation, compromise, or risk.';
const NOTICE_SHARING =
  'Aggregated counts may still be sensitive if shared. You choose where to share this file manually.';

function counterKeys(keys: readonly string[]): string[] {
  return [...keys, 'unknown'];
}

function bump(counter: Map<string, number>, bucket: string): void {
  const key = counter.has(bucket) ? bucket : 'unknown';
  counter.set(key, (counter.get(key) ?? 0) + 1);
}

function toRecord<K extends string>(
  keys: readonly string[],
  counter: Map<string, number>,
): Record<K, number> {
  const out = {} as Record<K, number>;
  for (const key of keys) out[key as K] = counter.get(key) ?? 0;
  out['unknown' as K] = counter.get('unknown') ?? 0;
  return out;
}

function validCount(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_RECORDS
  );
}

function matchBucket(match: unknown): string {
  if (!match || typeof match !== 'object') return 'unknown';
  const status = (match as { status?: unknown }).status;
  if (status === 'matched') return 'exact';
  if (status === 'ambiguous') return 'ambiguous';
  if (status === 'unmapped') {
    const reason = (match as { reason?: unknown }).reason;
    if (reason === 'no-match') return 'unmapped_no_match';
    if (reason === 'not-stated') return 'unmapped_not_stated';
  }
  return 'unknown';
}

/**
 * Build a counts-only review summary. Any category outside the fixed allowlists lands in the
 * fixed `unknown` bucket, and any malformed or inconsistent parser result returns null.
 */
export function buildRedactedLogSummary(
  result: ImportSuccess | null | undefined,
  provenance: unknown,
): RedactedLogSummary | null {
  if (!result || typeof result !== 'object') return null;
  if (typeof provenance !== 'string' || !PROVENANCES.has(provenance as SummaryProvenance)) return null;
  const records = Array.isArray(result.records) ? (result.records as readonly ImportedRecord[]) : null;
  if (!records || records.length > MAX_RECORDS) return null;

  const rowsRead = result.totalRecords;
  const duplicates = result.duplicates;
  const skipped = result.skipped;
  const invalid = result.invalid;
  if (
    !validCount(rowsRead) ||
    !validCount(duplicates) ||
    !validCount(skipped) ||
    !validCount(invalid)
  ) {
    return null;
  }
  const accepted = records.length;
  if (rowsRead !== accepted + duplicates + skipped + invalid) return null;

  const severity = new Map<string, number>(
    counterKeys(SEVERITY_BUCKETS).map((key) => [key, 0]),
  );
  const formats = new Map<string, number>(counterKeys(FORMAT_BUCKETS).map((key) => [key, 0]));
  const sourceMatches = new Map<string, number>(
    counterKeys(MATCH_BUCKETS).map((key) => [key, 0]),
  );
  const destinationMatches = new Map<string, number>(
    counterKeys(MATCH_BUCKETS).map((key) => [key, 0]),
  );

  for (const record of records) {
    const entry = record && typeof record === 'object' ? record : ({} as Partial<ImportedRecord>);
    const severityValue = typeof entry.severity === 'string' && SEVERITY_SET.has(entry.severity)
      ? entry.severity
      : 'unknown';
    bump(severity, severityValue);

    const formatValue = typeof entry.format === 'string' && FORMAT_SET.has(entry.format)
      ? entry.format
      : 'unknown';
    bump(formats, formatValue);

    bump(sourceMatches, matchBucket(entry.src));
    bump(destinationMatches, matchBucket(entry.dst));
  }

  return {
    schema: REDACTED_SUMMARY_SCHEMA,
    provenance: provenance as SummaryProvenance,
    counts: {
      rows_read: rowsRead,
      accepted_unique: accepted,
      duplicates,
      skipped,
      invalid,
    },
    severity: toRecord<SeverityBucket>(counterKeys(SEVERITY_BUCKETS), severity),
    source_formats: toRecord<FormatBucket>(counterKeys(FORMAT_BUCKETS), formats),
    asset_matches: {
      source: toRecord<MatchBucket>(counterKeys(MATCH_BUCKETS), sourceMatches),
      destination: toRecord<MatchBucket>(counterKeys(MATCH_BUCKETS), destinationMatches),
    },
    notices: {
      contents: NOTICE_CONTENTS,
      scope: NOTICE_SCOPE,
      sharing: NOTICE_SHARING,
    },
  };
}

export function serializeRedactedLogSummary(summary: RedactedLogSummary): string {
  return `${JSON.stringify(summary, null, 2)}\n`;
}

export interface RedactedSummaryExport {
  filename: typeof REDACTED_SUMMARY_FILENAME;
  content: string;
}

export function createRedactedSummaryExport(
  result: ImportSuccess | null | undefined,
  provenance: unknown,
): RedactedSummaryExport | null {
  const summary = buildRedactedLogSummary(result, provenance);
  if (!summary) return null;
  return {
    filename: REDACTED_SUMMARY_FILENAME,
    content: serializeRedactedLogSummary(summary),
  };
}
