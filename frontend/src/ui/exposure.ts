/**
 * Does the vulnerability an event uses still work on the device it hit? Pure.
 * Same rules as `exposure()` in `backend/app/services/cves.py`, applied here so every event row
 * can be labelled without a request per row.
 */
import type { AssetExposure, CveStatus } from '../data/api';
import type { SecurityEvent } from '../types/contract';
import { mapT, type MapMessageKey } from './mapUiMessages';

export type ExposureIndex = ReadonlyMap<string, AssetExposure>;

const STATUS_KEYS: Record<CveStatus, MapMessageKey> = {
  vulnerable: 'exposure.status.vulnerable',
  patched: 'exposure.status.patched',
  possible: 'exposure.status.possible',
  not_listed: 'exposure.status.not_listed',
  unknown: 'exposure.status.unknown',
};

/** Localized at read time, so open views repaint statuses with the active locale. */
export const STATUS_TEXT: Record<CveStatus, string> = {
  get vulnerable() { return mapT(STATUS_KEYS.vulnerable); },
  get patched() { return mapT(STATUS_KEYS.patched); },
  get possible() { return mapT(STATUS_KEYS.possible); },
  get not_listed() { return mapT(STATUS_KEYS.not_listed); },
  get unknown() { return mapT(STATUS_KEYS.unknown); },
};

const BADGE_KEYS: Record<CveStatus, MapMessageKey> = {
  vulnerable: 'exposure.badge.vulnerable',
  possible: 'exposure.badge.possible',
  unknown: 'exposure.badge.unknown',
  not_listed: 'exposure.badge.not_listed',
  patched: 'exposure.badge.patched',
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
  return status ? { status, text: mapT(BADGE_KEYS[status]) } : null;
}

/** CVEs known for the device's exact version and not marked as patched. */
export function openCveCount(device: AssetExposure | undefined): number {
  if (device?.match !== 'exact') return 0;
  const patched = new Set(device.patched);
  return device.known.filter((id) => !patched.has(id)).length;
}
