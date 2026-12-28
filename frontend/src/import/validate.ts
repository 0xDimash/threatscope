/** Strict validators for the only source fields that are kept or matched. */

export type TextCheck = { ok: true; iso: string } | { ok: false; message: string };

const ISO_RE =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|z|([+-])(\d{2}):?(\d{2}))$/;

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/**
 * Parse an ISO-8601 timestamp that carries an explicit zone. A missing zone is rejected rather
 * than assumed to be UTC, and calendar components are checked instead of letting Date roll over.
 */
export function canonicalUtcTimestamp(value: unknown): TextCheck {
  if (typeof value !== 'string') return { ok: false, message: 'Timestamp is missing or not text.' };
  const text = value.trim();
  if (!text) return { ok: false, message: 'Timestamp is missing.' };
  const match = ISO_RE.exec(text);
  if (!match) {
    if (/^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text)) {
      return { ok: false, message: 'Timestamp must include a time zone.' };
    }
    return { ok: false, message: 'Timestamp is not a valid ISO-8601 date and time.' };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fraction = (match[7] ?? '').padEnd(3, '0').slice(0, 3);
  const ms = Number(fraction || '0');

  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    return { ok: false, message: 'Timestamp date components are out of range.' };
  }
  if (hour > 23 || minute > 59 || second > 59) {
    return { ok: false, message: 'Timestamp time components are out of range.' };
  }

  let offsetMinutes = 0;
  if (match[9]) {
    const offHour = Number(match[10]);
    const offMinute = Number(match[11]);
    if (offHour > 14 || offMinute > 59 || (offHour === 14 && offMinute !== 0)) {
      return { ok: false, message: 'Timestamp time zone offset is out of range.' };
    }
    offsetMinutes = (match[9] === '+' ? 1 : -1) * (offHour * 60 + offMinute);
  }

  const moment = new Date(0);
  moment.setUTCFullYear(year, month - 1, day);
  moment.setUTCHours(hour, minute, second, ms);
  const utcMs = moment.getTime() - offsetMinutes * 60_000;
  const utc = new Date(utcMs);
  if (!Number.isFinite(utcMs) || utc.getUTCFullYear() < 1 || utc.getUTCFullYear() > 9999) {
    return { ok: false, message: 'Timestamp is out of range.' };
  }
  return { ok: true, iso: utc.toISOString() };
}

/** Zeek writes seconds since the UNIX epoch; convert without inventing a local timezone. */
export function zeekEpochToUtc(value: unknown): TextCheck {
  if (typeof value !== 'string') return { ok: false, message: 'Zeek timestamp is missing.' };
  const text = value.trim();
  if (!/^\d{1,12}(?:\.\d+)?$/.test(text)) {
    return { ok: false, message: 'Zeek timestamp is not a valid epoch time.' };
  }
  const seconds = Number(text);
  const ms = Math.round(seconds * 1000);
  if (!Number.isFinite(ms) || ms < 0) {
    return { ok: false, message: 'Zeek timestamp is not a valid epoch time.' };
  }
  const date = new Date(ms);
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() > 9999) {
    return { ok: false, message: 'Zeek timestamp is out of range.' };
  }
  return { ok: true, iso: date.toISOString() };
}

function isIpv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
}

function isHexGroup(value: string): boolean {
  return /^[0-9a-fA-F]{1,4}$/.test(value);
}

function normalizeIpv6(input: string): string | null {
  let text = input.toLowerCase();
  if (!text.includes(':')) return null;
  if (text.includes('%')) return null;
  if (/[^0-9a-f:.]/.test(text)) return null;

  if (text.includes('.')) {
    const lastColon = text.lastIndexOf(':');
    if (lastColon < 0) return null;
    const v4 = text.slice(lastColon + 1);
    if (!isIpv4(v4)) return null;
    const octets = v4.split('.').map(Number);
    const high = ((octets[0] << 8) | octets[1]).toString(16).padStart(4, '0');
    const low = ((octets[2] << 8) | octets[3]).toString(16).padStart(4, '0');
    text = `${text.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const doubleColon = text.match(/::/g)?.length ?? 0;
  if (doubleColon > 1) return null;

  let groups: string[];
  if (doubleColon === 1) {
    const [left, right] = text.split('::');
    const leftGroups = left ? left.split(':') : [];
    const rightGroups = right ? right.split(':') : [];
    if (![...leftGroups, ...rightGroups].every(isHexGroup)) return null;
    const missing = 8 - (leftGroups.length + rightGroups.length);
    if (missing < 1) return null;
    groups = [...leftGroups, ...Array<string>(missing).fill('0'), ...rightGroups];
  } else {
    groups = text.split(':');
    if (groups.length !== 8 || !groups.every(isHexGroup)) return null;
  }
  return groups.map((group) => group.padStart(4, '0')).join(':');
}

/** Canonical IPv4 dotted form or fully-expanded IPv6 form, else null. No DNS or URL parsing. */
export function normalizeIp(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  if (isIpv4(text)) return text;
  if (text.includes(':')) return normalizeIpv6(text);
  return null;
}

/**
 * Hostname or agent-name token. This is deliberately conservative: control characters, markup
 * punctuation and URL separators are invalid so an untrusted endpoint never becomes markup or a URL.
 */
export function isValidHostToken(value: string): boolean {
  const text = value.trim();
  if (!text || text.length > 253) return false;
  return /^[\p{L}\p{N}][\p{L}\p{N}._ ()-]{0,252}$/u.test(text);
}

/** Lowercase, punctuation/whitespace-insensitive label used to compare names and hostnames. */
export function normalizeLabel(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
