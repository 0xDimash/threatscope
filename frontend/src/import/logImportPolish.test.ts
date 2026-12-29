export {};

/**
 * Focused checks for the log-review polish: derived summary counts and the privacy contract.
 * Run from `frontend/`: npm test -- logImportPolish
 */
import type { ImportedRecord } from './types';
import { countByLinkStatus, countBySeverity, countByType } from './logImport';
import { logEn } from './logUiMessages';
import { translate } from '../i18n';

type Fs = {
  readFileSync(path: string, encoding: 'utf8'): string;
};
const fs = (await import('node:' + 'fs')) as Fs;
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd();
const read = (rel: string): string => fs.readFileSync(`${cwd}/${rel}`, 'utf8');

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`);
}

function record(overrides: Partial<ImportedRecord> & Pick<ImportedRecord, 'type' | 'severity'>): ImportedRecord {
  return {
    row: 1,
    format: 'normalized',
    ts: '2026-11-10T09:14:22.481Z',
    typeBasis: 'contract',
    severityBasis: 'contract',
    logLevel: null,
    sensor: 'Suricata',
    src: { status: 'unmapped', reason: 'no-match' },
    dst: { status: 'unmapped', reason: 'not-stated' },
    ...overrides,
  };
}

const records: ImportedRecord[] = [
  record({ row: 1, type: 'port_scan', severity: 'low', src: { status: 'matched', assetId: 'a1', name: 'Portal', bases: ['ip'] } }),
  record({ row: 2, type: 'credential_attack', severity: 'high', dst: { status: 'matched', assetId: 'a2', name: 'DC', bases: ['id'] } }),
  record({ row: 3, type: 'c2_beacon', severity: 'medium', src: { status: 'ambiguous', candidates: ['A', 'B'], count: 2 } }),
  record({ row: 4, type: 'port_scan', severity: 'low' }),
  record({ row: 5, type: 'other', severity: 'info' }),
  record({ row: 6, type: 'port_scan', severity: 'low' }),
];

const severity = countBySeverity(records);
check(
  'severity counts sum to unique records and keep critical-first order',
  JSON.stringify(severity) ===
    JSON.stringify([
      { key: 'high', count: 1 },
      { key: 'medium', count: 1 },
      { key: 'low', count: 3 },
      { key: 'info', count: 1 },
    ]),
);
check('type counts are sorted by count then canonical order', JSON.stringify(countByType(records)) === JSON.stringify([
  { key: 'port_scan', count: 3 },
  { key: 'credential_attack', count: 1 },
  { key: 'c2_beacon', count: 1 },
  { key: 'other', count: 1 },
]));
check(
  'link status counts reflect record assets',
  JSON.stringify(countByLinkStatus(records)) ===
    JSON.stringify([
      { key: 'matched', count: 2 },
      { key: 'ambiguous', count: 1 },
      { key: 'unmapped', count: 3 },
    ]),
);
check(
  'empty records yield empty breakdowns',
  countBySeverity([]).length === 0 && countByType([]).length === 0 && countByLinkStatus([]).length === 0,
);

const logTs = read('src/import/logImport.ts');
const logMessagesTs = read('src/import/logUiMessages.ts');
const logCss = read('src/import/logImport.css');

check(
  'header uses one concise local-only sentence',
  logTs.includes("tr('logs.lede')") &&
    translate('en', 'logs.lede') === 'Logs stay in this browser tab — nothing is uploaded, saved, or sent anywhere.',
);
check(
  'review scope keeps ingestion, confirmation and scene warnings',
  logTs.includes("tr('logs.scopeNote')") &&
    translate('en', 'logs.scopeNote').includes(
      'Nothing is ingested, no attack is confirmed, and the scene and risk scores are unchanged.',
    ),
);
check(
  'guide keeps exact limits and detailed egress/privacy constraints',
  logEn['log.guideLimits'].includes(
    'Limits: 2 MiB, 5,000 records and 16,384 characters per line.',
  ) &&
    logEn['log.guideLimits'].includes(
      'Nothing is uploaded, saved, or sent to the live scene, risk scores, or a backend.',
    ) &&
    logEn['log.guideLimits'].includes(
      'Records are kept only in this tab, are not written to storage, and are cleared by Discard or when you leave this page.',
    ),
);
check(
  'duplicate local-only badge removed from source card',
  !logTs.includes("'Local only'") && logTs.includes("tr('logs.reviewTitle')"),
);
check(
  'footer privacy note is preserved',
  logTs.includes("tr('logs.footer')") &&
    translate('en', 'logs.footer').includes(
      'Local evidence review only — not production ingest, not a confirmed detection, and no automatic intrusion or risk scoring. Imported records never enter the live scene or database.',
    ),
);
check(
  'export privacy copy is preserved',
  logEn['log.exportCopy'].includes('Counts cover all unique imported records, regardless of current filters or page.') &&
    logEn['log.exportCopy'].includes('It contains no raw records, hosts, IPs, asset names, filenames, paths or times.'),
);
check(
  'breakdown is derived from unique records, not fabricated',
  logTs.includes('countBySeverity(records)') &&
    logTs.includes('countByType(records)') &&
    logTs.includes('countByLinkStatus(records)'),
);
check(
  'paging, export and synthetic fixture remain wired',
  logTs.includes('pageRecords(filtered, state.page)') &&
    logTs.includes('createRedactedSummaryExport(result, provenance)') &&
    logTs.includes('new TextEncoder().encode(SYNTHETIC_SAMPLE)'),
);
check(
  'log module adds no network or storage calls',
  !/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB/.test(logTs),
);
check(
  'log local dictionaries add no network or storage calls',
  !/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB/.test(logMessagesTs),
);
check('log styles use no gradients', !/gradient\(/.test(logCss));

if (failures > 0) throw new Error(`${failures} log import polish check(s) failed`);
console.log('logImportPolish: ok');
