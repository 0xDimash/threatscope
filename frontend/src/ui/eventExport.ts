/** Event list as CSV or JSON, and one investigated event as a Markdown report. Pure. */
import type { Analysis, AttackPath, Investigation } from '../data/api';
import type { SecurityEvent } from '../types/contract';
import { sensorLabel, type AssetIndex } from './assetInfo';
import { STATUS_TEXT, cveStatus, cvesOf, type ExposureIndex } from './exposure';

const COLUMNS = [
  'time', 'severity', 'type', 'description', 'source_ip', 'source_device', 'target_ip', 'target_device',
  'mitre_technique', 'cves', 'cve_status', 'sensor', 'event_id',
] as const;

/**
 * One CSV cell. Attackers control parts of an event, and a spreadsheet runs a cell that starts with
 * `=`, `+`, `-` or `@` as a formula, so those get a leading apostrophe.
 */
export function csvCell(value: string | null | undefined): string {
  const text = value ?? '';
  const safe = /^[\s]*[=+\-@]/.test(text) || /^[\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function nameOf(id: string | null, assets: AssetIndex): string | null {
  return id ? (assets.get(id)?.name ?? id) : null;
}

export function eventsToCsv(events: readonly SecurityEvent[], assets: AssetIndex, exposure: ExposureIndex): string {
  const rows = events.map((event) => {
    const cves = cvesOf(event);
    const device = event.dst.asset_id ? exposure.get(event.dst.asset_id) : undefined;
    return [
      event.ts, event.severity, event.type, event.description,
      event.src.ip, nameOf(event.src.asset_id, assets) ?? event.src.host,
      event.dst.ip, nameOf(event.dst.asset_id, assets) ?? event.dst.host,
      event.mitre ? `${event.mitre.technique_id} ${event.mitre.technique}` : null,
      cves.join(' '), cves.map((id) => cveStatus(id, device)).join(' '),
      event.raw_source, event.id,
    ].map(csvCell).join(',');
  });
  // The byte order mark makes Excel read Cyrillic and Kazakh text correctly.
  return `\uFEFF${[COLUMNS.join(','), ...rows].join('\r\n')}\r\n`;
}

/** Keeps outside text on one line and stops it from adding links, headings or HTML to the report. */
function plain(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().replace(/[\\`*_[\]<>#|]/g, '\\$&') || '—';
}

export const PATH_PROBLEM: Record<Exclude<AttackPath['status'], 'routed'>, string> = {
  no_route: 'No recorded link leads from the source to the target.',
  source_unknown: 'The source is an internal address that belongs to no known device.',
  target_unknown: 'The event names no known device as its target.',
};

export function investigationReport(
  event: SecurityEvent, found: Investigation, analysis: Analysis | null, assets: AssetIndex, now = new Date(),
): string {
  const name = (id: string): string => plain(nameOf(id, assets));
  const route = (path: AttackPath): string => {
    if (path.status !== 'routed') return PATH_PROBLEM[path.status];
    const start = path.from_outside ? [`Internet (${plain(event.src.ip)})`] : [];
    return [...start, ...path.hops.map(name)].join(' → ');
  };
  const list = (items: string[], empty: string): string[] => (items.length ? items.map((item) => `- ${item}`) : [empty]);
  const lines = [
    `# Security event: ${plain(event.type)}`, '',
    `- Time: ${plain(event.ts)}`,
    `- Severity: ${plain(event.severity)}`,
    `- Source: ${plain(nameOf(event.src.asset_id, assets) ?? event.src.host ?? event.src.ip)} (${plain(event.src.ip)})`,
    `- Target: ${plain(nameOf(event.dst.asset_id, assets) ?? event.dst.host ?? event.dst.ip)} (${plain(event.dst.ip)})`,
    `- Description: ${plain(event.description)}`,
    `- MITRE ATT&CK: ${event.mitre ? plain(`${event.mitre.technique_id} ${event.mitre.technique}`) : '—'}`,
    `- Reported by: ${plain(sensorLabel(event.raw_source))}`,
    `- Event id: ${plain(event.id)}`, '',
    '## Likely path', '',
    'Calculated from the recorded network links, not observed.', '',
    `- Logical: ${route(found.logical)}`,
    `- Physical: ${route(found.physical)}`, '',
    '## Could also be affected', '',
    ...list(
      found.logical.exposed.map((item) => `${name(item.asset_id)}, next to ${name(item.via)}`),
      'No other device is linked to the path.',
    ), '',
    '## Vulnerabilities used', '',
    ...list(found.cves.map((cve) => `${cve.id}: ${STATUS_TEXT[cve.status]}`), 'The event names no CVE.'), '',
  ];
  if (analysis) {
    const by = analysis.source === 'ai' ? `Written by AI (${plain(analysis.model)}). Check before acting.` : 'From built-in rules, not AI.';
    lines.push(
      '## Assessment', '', by, '',
      `Danger: **${analysis.danger}**`, '', plain(analysis.summary), '',
      '### First actions', '', ...analysis.actions.map((action, index) => `${index + 1}. ${plain(action)}`), '',
    );
  }
  lines.push(`Created by ThreatScope on ${now.toISOString()}.`);
  return `${lines.join('\n')}\n`;
}
