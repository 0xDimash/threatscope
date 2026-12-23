export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export type AssetKind =
  | 'scada' | 'server' | 'gateway' | 'district' | 'db' | 'service' | 'cctv' | 'external';

export interface Endpoint {
  ip: string | null;
  host: string | null;
  asset_id: string | null;
}

export interface SecurityEvent {
  id: string;
  ts: string;
  type: string;
  severity: Severity;
  src: Endpoint;
  dst: Endpoint;
  description: string | null;
  mitre: { tactic: string; technique_id: string; technique: string } | null;
  risk_delta: number | null;
  raw_source: string;
  meta: Record<string, unknown>;
}

/** One address on one port. A port carrying two VLANs is two entries with the same name. */
export interface Interface {
  name: string;
  ip: string | null;
  subnet: string | null;
  vlan: number | null;
}

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  criticality: number;
  district: string | null;
  position: { x: number; y: number; z: number };
  ip?: string | null;
  tags: string[];
  vendor?: string | null;
  model?: string | null;
  firmware?: string | null;
  /** NVD product id including the version; makes CVE matches exact. */
  cpe?: string | null;
  interfaces?: Interface[];
  /** Assets sharing a value act as one device (a high-availability pair). */
  redundancy_group?: string | null;
}

export type LinkLayer = 'physical' | 'logical';

export interface Link {
  source: string;
  target: string;
  kind: 'network' | 'dependency' | 'dataflow';
  layer?: LinkLayer;
  source_interface?: string | null;
  target_interface?: string | null;
}

export interface RiskState {
  asset_id: string;
  risk: number;
  state: 'ok' | 'elevated' | 'critical' | 'compromised';
  events_24h: number;
  last_event_ts: string | null;
  top_types: string[];
}

export type WsFrame =
  | { kind: 'event'; data: SecurityEvent }
  | { kind: 'risk'; data: RiskState }
  | { kind: 'state'; data: unknown };
