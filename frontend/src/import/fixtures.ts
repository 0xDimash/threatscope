/**
 * Sanitized synthetic demo fixture. All addresses are RFC 5737 documentation ranges and every
 * record is fictional; it exists only so the review flow can be exercised without a real log.
 */
const events = [
  {
    id: 'demo-import-0001',
    ts: '2026-11-10T09:14:22.481Z',
    type: 'port_scan',
    severity: 'low',
    src: { ip: '203.0.113.44', host: null, asset_id: null },
    dst: { ip: '192.0.2.21', host: 'Egov Portal', asset_id: null },
    description: 'Synthetic demo record; not real evidence',
    mitre: null,
    risk_delta: 0,
    raw_source: 'suricata',
    meta: {},
  },
  {
    id: 'demo-import-0002',
    ts: '2026-11-10T09:15:02.115Z',
    type: 'credential_attack',
    severity: 'high',
    src: { ip: '198.51.100.88', host: null, asset_id: null },
    dst: { ip: null, host: 'Municipal DC', asset_id: null },
    description: 'Synthetic demo record; not real evidence',
    mitre: null,
    risk_delta: 0,
    raw_source: 'zeek',
    meta: {},
  },
  {
    id: 'demo-import-0003',
    ts: '2026-11-10T09:17:40.900+00:00',
    type: 'c2_beacon',
    severity: 'medium',
    src: { ip: null, host: 'Egov Portal', asset_id: null },
    dst: { ip: '203.0.113.7', host: null, asset_id: null },
    description: 'Synthetic demo record; not real evidence',
    mitre: null,
    risk_delta: 0,
    raw_source: 'suricata',
    meta: {},
  },
  {
    id: 'demo-import-0004',
    ts: '2026-11-10T09:19:08.003Z',
    type: 'other',
    severity: 'info',
    src: { ip: '198.51.100.23', host: null, asset_id: null },
    dst: { ip: null, host: 'demo-unlisted-host', asset_id: null },
    description: 'Synthetic demo record; not real evidence',
    mitre: null,
    risk_delta: 0,
    raw_source: 'syslog',
    meta: {},
  },
];

export const SYNTHETIC_SAMPLE = `${JSON.stringify([...events, events[0]], null, 2)}\n`;
