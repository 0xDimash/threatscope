/**
 * Kill-chain rows for the timeline.
 *
 * MUST STAY IN SYNC with `backend/app/services/kill_chain.py` (`STAGE_BY_TYPE`) and the stage list
 * in `backend/app/schemas/contract.py` (`KILL_CHAIN_STAGES`). The backend owns the meaning; this is
 * a one-way mirror so the timeline can place an event without a round trip. A type the table does
 * not know goes to the neutral `other` row, exactly like the backend leaves it unmapped.
 */
export const STAGES = [
  'reconnaissance',
  'initial_access',
  'c2',
  'exploitation',
  'lateral_movement',
  'impact',
] as const;

export type Stage = (typeof STAGES)[number];
/** A timeline row: a kill-chain stage, or `other` for types the table does not map. */
export type Row = Stage | 'other';
export const ROWS: readonly Row[] = [...STAGES, 'other'];

export const STAGE_LABEL: Record<Row, string> = {
  reconnaissance: 'reconnaissance',
  initial_access: 'initial access',
  c2: 'c2',
  exploitation: 'exploitation',
  lateral_movement: 'lateral movement',
  impact: 'impact',
  other: 'other',
};

/** Shorter labels for phones. */
export const STAGE_SHORT: Record<Row, string> = {
  reconnaissance: 'recon',
  initial_access: 'access',
  c2: 'c2',
  exploitation: 'exploit',
  lateral_movement: 'lateral',
  impact: 'impact',
  other: 'other',
};

/** Contract event type -> kill-chain stage. Mirrors `STAGE_BY_TYPE` in the backend. */
const STAGE_BY_TYPE: Readonly<Record<string, Stage>> = {
  recon: 'reconnaissance',
  port_scan: 'reconnaissance',
  phishing: 'initial_access',
  credential_attack: 'initial_access',
  web_attack: 'initial_access',
  malware: 'c2',
  c2_beacon: 'c2',
  lateral_movement: 'lateral_movement',
  exploitation: 'exploitation',
  ransomware: 'exploitation',
  ddos: 'impact',
  defacement: 'impact',
  data_exfiltration: 'impact',
  scada_intrusion: 'impact',
};

/** Row for an event type. Never throws; null, empty and unknown types are `other`. */
export function rowOf(type: unknown): Row {
  if (typeof type !== 'string') return 'other';
  return Object.prototype.hasOwnProperty.call(STAGE_BY_TYPE, type.trim().toLowerCase())
    ? STAGE_BY_TYPE[type.trim().toLowerCase()]
    : 'other';
}
