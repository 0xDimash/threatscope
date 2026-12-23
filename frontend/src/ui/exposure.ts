/**
 * Does the vulnerability an event uses still work on the device it hit? Pure.
 * Same rules as `exposure()` in `backend/app/services/cves.py`, applied here so every event row
 * can be labelled without a request per row.
 */
import type { AssetExposure, CveStatus } from '../data/api';
import type { SecurityEvent } from '../types/contract';

export type ExposureIndex = ReadonlyMap<string, AssetExposure>;

export const STATUS_TEXT: Record<CveStatus, string> = {
  vulnerable: 'Still open on this device',
  patched: 'Patched on this device',
  possible: 'Possibly open: the version is not confirmed',
  not_listed: 'This version is not listed as affected',
  unknown: 'Not known: check this device for CVEs first',
};

const BADGE_TEXT: Record<CveStatus, string> = {
  vulnerable: 'CVE open',
  possible: 'CVE maybe open',
  unknown: 'CVE unchecked',
  not_listed: 'CVE not affected',
  patched: 'CVE patched',
};
const WORST_FIRST: CveStatus[] = ['vulnerable', 'possible', 'unknown', 'not_listed', 'patched'];

export function cvesOf(event: SecurityEvent): string[] {
  const cves = event.meta?.cves;
  return Array.isArray(cves) ? cves.filter((id): id is string => typeof id === 'string') : [];
}

export function cveStatus(cveId: string, device: AssetExposure | undefined): CveStatus {
  if (device?.patched.includes(cveId)) return 'patched';
  if (device?.match && device.known.includes(cveId)) return device.match === 'exact' ? 'vulnerable' : 'possible';
  return device?.match === 'exact' ? 'not_listed' : 'unknown';
}

/** Label for an event row, or null when the event names no CVE. The worst status wins. */
export function eventBadge(event: SecurityEvent, index: ExposureIndex): { status: CveStatus; text: string } | null {
  const device = event.dst.asset_id ? index.get(event.dst.asset_id) : undefined;
  const statuses = cvesOf(event).map((id) => cveStatus(id, device));
  const status = WORST_FIRST.find((candidate) => statuses.includes(candidate));
  return status ? { status, text: BADGE_TEXT[status] } : null;
}

/** CVEs known for the device's exact version and not marked as patched. */
export function openCveCount(device: AssetExposure | undefined): number {
  if (device?.match !== 'exact') return 0;
  const patched = new Set(device.patched);
  return device.known.filter((id) => !patched.has(id)).length;
}
