export {};

/**
 * Focused checks for the log-review polish: derived summary counts and the privacy contract.
 * Run from `frontend/`: npm test -- logImportPolish
 */
import type { ImportedRecord } from './types';
import { countByLinkStatus, countBySeverity, countByType, sharedRowContext } from './logImport';
import { logEn, logKk, logRu } from './logUiMessages';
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

const contractType = 'Contract event type · source-reported';
const contractSeverity = 'Contract severity · source-reported';
const uniform = [
  record({ row: 1, type: 'port_scan', severity: 'low', typeBasis: contractType, severityBasis: contractSeverity, dst: { status: 'unmapped', reason: 'no-match' } }),
  record({ row: 2, type: 'c2_beacon', severity: 'high', typeBasis: contractType, severityBasis: contractSeverity, dst: { status: 'unmapped', reason: 'no-match' } }),
];
const shared = sharedRowContext(uniform, 'en');
check(
  'uniform basis copy is shared once in the same order and wording',
  shared.typeBasis === logEn['log.typeBasisContract'] &&
    shared.severityBasis === logEn['log.sevBasisContract'] &&
    shared.assetDetail === logEn['log.noExactMatch'],
);
const sharedRu = sharedRowContext(uniform, 'ru');
check(
  'shared basis copy localizes in RU with identical semantics',
  sharedRu.typeBasis === logRu['log.typeBasisContract'] &&
    sharedRu.severityBasis === logRu['log.sevBasisContract'] &&
    sharedRu.assetDetail === logRu['log.noExactMatch'],
);
const mixed = [
  record({ row: 1, type: 'port_scan', severity: 'low', typeBasis: contractType, severityBasis: contractSeverity }),
  record({ row: 2, type: 'other', severity: 'low', typeBasis: 'Unlisted event type — shown as Other', severityBasis: contractSeverity }),
  record({ row: 3, type: 'port_scan', severity: 'low', typeBasis: contractType, severityBasis: contractSeverity, dst: { status: 'unmapped', reason: 'not-stated' } }),
];
const mixedShared = sharedRowContext(mixed, 'en');
check(
  'mixed rows keep per-row exceptions instead of sharing copy',
  mixedShared.typeBasis === null && mixedShared.assetDetail === null && mixedShared.severityBasis === logEn['log.sevBasisContract'],
);
const matchedShared = sharedRowContext(
  [record({ row: 1, type: 'port_scan', severity: 'low', typeBasis: contractType, severityBasis: contractSeverity, src: { status: 'matched', assetId: 'a1', name: 'Portal', bases: ['ip'] } })],
  'en',
);
check('matched rows never get an unmapped shared note', matchedShared.assetDetail === null);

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
  'compact step rail and idle status are localized in all three locales',
  [
    'log.idleStatus',
    'log.cancelRead',
    'log.stepSource',
    'log.stepReview',
    'log.stepExport',
  ].every((key) => key in logEn && key in logRu && key in logKk) &&
    logTs.includes("'ts-import-steps'") &&
    logTs.includes('data-stage') &&
    logTs.includes('ts-import-cancel') &&
    !('log.resetHint' in logEn),
);
check(
  'discard lives beside results and is hidden while idle',
  logTs.includes("const resultActions = el('div', 'ts-import-secondary-actions')") &&
    logTs.includes('resultActions.hidden = !hasEvidence') &&
    logTs.includes('foot.hidden = failure !== null || result !== null'),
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
  logEn['log.exportCopy'].includes('all unique records, not just this filter or page.') &&
    logEn['log.exportCopy'].includes('No raw records, hosts, IPs, asset names, filenames, paths or times.') &&
    logEn['log.exportCopy'].includes('can still be sensitive'),
);
check(
  'shared row context is rendered once from the shown records',
  logTs.includes('sharedRowContext(filtered, locale)') &&
    logTs.includes("translateLog(locale, 'log.sharedContext', { items: sharedItems.join(' · ') })") &&
    logTs.includes('recordRow(record, locale, shared)'),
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
