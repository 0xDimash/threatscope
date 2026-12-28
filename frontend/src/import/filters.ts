import type { Severity } from '../types/contract';
import type { ImportedRecord, ImportFormatId } from './types';

export type LinkStatus = 'matched' | 'ambiguous' | 'unmapped';
export type LinkFilter = 'all' | LinkStatus;

export interface RecordFilters {
  severity: 'all' | Severity;
  format: 'all' | ImportFormatId;
  match: LinkFilter;
}

export const ALL_FILTERS: RecordFilters = { severity: 'all', format: 'all', match: 'all' };

export function recordLinkStatus(record: ImportedRecord): LinkStatus {
  if (record.src.status === 'ambiguous' || record.dst.status === 'ambiguous') return 'ambiguous';
  if (record.src.status === 'matched' || record.dst.status === 'matched') return 'matched';
  return 'unmapped';
}

export function filterRecords(
  records: readonly ImportedRecord[],
  filters: RecordFilters,
): ImportedRecord[] {
  return records.filter(
    (record) =>
      (filters.severity === 'all' || record.severity === filters.severity) &&
      (filters.format === 'all' || record.format === filters.format) &&
      (filters.match === 'all' || recordLinkStatus(record) === filters.match),
  );
}
