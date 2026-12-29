/**
 * Pure helpers for figure exports: identity guards across async boundaries, the State JSON
 * payload and provenance, and safe error text. No DOM, network or storage here.
 */
import type { AggregateState, RiskState } from '../data/api';

export const FIGURE_STATE_SCHEMA = 'threatscope.figure-state/1';

export const FIGURE_EXPORT_NOTICE =
  'Scene, Scene + HUD, on-screen Timeline SVG and State JSON are not redacted: they export the current room and may contain room identifiers, device names, backend state and visible events. Files are created locally only when you press a download button; nothing is uploaded. Only Synthetic timeline SVG (when shown) is standalone bundled-demo fixture data.';

export const FIGURE_STATE_CONFIRM_TEXT =
  'State JSON is not redacted and not synthetic-only: in Demo it mixes relative Demo replay metadata with current backend state. The local file will include the current room id, camera, settings and viewport, backend state from GET /api/state, and the selected asset risk from GET /api/assets/<id>/risk when a device is selected. It can contain live identifiers, hosts and events. Confirming makes only those existing read-only requests; cancelling makes no request and downloads nothing.';

export const FIGURE_STATE_PROVENANCE_NOTICE =
  'Not redacted and not synthetic-only. Exported from the current room on explicit request; may contain current room identifiers, backend state and visible events, plus relative Demo replay metadata when the bundled Demo is active. Saved locally by the browser only.';

export const SYNTHETIC_TIMELINE_EXPORT_NOTE =
  'Fictional recorded demo · not observed telemetry. Safe standalone SVG built only from the bundled demo fixture: full demo scenario, timeline filters not applied, fixed file name, relative time only, no event IDs, hosts, addresses or messages, and no backend request.';

export type FigureIdentityChange =
  | 'route'
  | 'scene'
  | 'space'
  | 'selection'
  | 'figure mode'
  | 'replay mode'
  | 'demo timeline';

/** Everything that must stay the same from click time until a file is downloaded. */
export interface FigureIdentity {
  route: string | null;
  scene: object | null;
  spaceId: string | null;
  selectedAssetId: string | null;
  figureMode: boolean;
  figureModeRevision: number;
  replayMode: string | null;
  syntheticSource: 'demo' | null;
}

const CHANGE_LABEL: Record<FigureIdentityChange, string> = {
  route: 'the room route',
  scene: 'the 3D scene',
  space: 'the open room',
  selection: 'the selected asset',
  'figure mode': 'figure mode',
  'replay mode': 'the replay mode',
  'demo timeline': 'the demo timeline',
};

export function identityChange(before: FigureIdentity, after: FigureIdentity): FigureIdentityChange | null {
  if (before.route !== after.route) return 'route';
  if (before.scene !== after.scene) return 'scene';
  if (before.spaceId !== after.spaceId) return 'space';
  if (before.selectedAssetId !== after.selectedAssetId) return 'selection';
  if (before.figureMode !== after.figureMode || before.figureModeRevision !== after.figureModeRevision) return 'figure mode';
  if (before.replayMode !== after.replayMode) return 'replay mode';
  if (before.syntheticSource !== after.syntheticSource) return 'demo timeline';
  return null;
}

export class FigureExportCancelledError extends Error {
  constructor(readonly change: FigureIdentityChange) {
    super(`Export cancelled — ${CHANGE_LABEL[change]} changed before the file was saved. Nothing was downloaded.`);
    this.name = 'FigureExportCancelledError';
  }
}

export function assertFigureIdentity(expected: FigureIdentity, current: FigureIdentity): void {
  const change = identityChange(expected, current);
  if (change) throw new FigureExportCancelledError(change);
}

/**
 * A safe failure summary: only a validated numeric HTTP status when the thrown error carries
 * one, otherwise a generic network failure. Raw exception messages, backend detail bodies,
 * stacks, URLs and extra properties are never serialized.
 */
export function safeErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599) {
      return `HTTP ${status}`;
    }
  }
  return 'network failure';
}

/** Freeze plain snapshot data so later mutations cannot change the exported moment. */
export function snapshotValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  try {
    const serialized = JSON.stringify(value);
    return serialized === undefined ? value : (JSON.parse(serialized) as T);
  } catch {
    return value;
  }
}

export interface FigureStateSnapshot {
  exportedAt: string;
  space: string;
  figureMode: boolean;
  viewport: { width: number; height: number; device_pixel_ratio: number };
  settings: { bloom: boolean; labels: boolean };
  camera: unknown;
  replay: unknown;
  selectedAssetId: string | null;
}

export interface FigureStateRequests {
  state: 'ok' | 'error';
  selectedAssetRisk: 'ok' | 'error' | 'not_requested';
}

export interface FigureStatePayload {
  schema: typeof FIGURE_STATE_SCHEMA;
  exported_at: string;
  space: string;
  figure_mode: boolean;
  viewport: FigureStateSnapshot['viewport'];
  settings: FigureStateSnapshot['settings'];
  camera: unknown;
  api_state: AggregateState | null;
  selected_asset: { asset_id: string; risk: RiskState | null } | null;
  replay: unknown;
  errors: string[];
  provenance: {
    source: 'current_room';
    synthetic: false;
    redacted: false;
    local_only: true;
    notice: string;
    api_state_request: FigureStateRequests['state'];
    selected_asset_risk_request: FigureStateRequests['selectedAssetRisk'];
  };
}

export function buildFigureStatePayload(
  snapshot: FigureStateSnapshot,
  apiState: AggregateState | null,
  risk: RiskState | null,
  errors: readonly string[],
  requests: FigureStateRequests,
): FigureStatePayload {
  const assetId = snapshot.selectedAssetId && snapshot.selectedAssetId.length > 0 ? snapshot.selectedAssetId : null;
  return {
    schema: FIGURE_STATE_SCHEMA,
    exported_at: snapshot.exportedAt,
    space: snapshot.space,
    figure_mode: snapshot.figureMode,
    viewport: snapshot.viewport,
    settings: snapshot.settings,
    camera: snapshot.camera,
    api_state: apiState,
    selected_asset: assetId ? { asset_id: assetId, risk } : null,
    replay: snapshot.replay,
    errors: [...errors],
    provenance: {
      source: 'current_room',
      synthetic: false,
      redacted: false,
      local_only: true,
      notice: FIGURE_STATE_PROVENANCE_NOTICE,
      api_state_request: requests.state,
      selected_asset_risk_request: requests.selectedAssetRisk,
    },
  };
}

export interface CollectFigureStateOptions {
  identity: FigureIdentity;
  snapshot: FigureStateSnapshot;
  currentIdentity(): FigureIdentity;
  fetchState(): Promise<AggregateState>;
  fetchAssetRisk(assetId: string): Promise<RiskState>;
}

/**
 * Fetch the read-only backend state for a State JSON snapshot. Every await is followed by an
 * identity check; a stale route, scene, room, selection, mode or timeline fails before any
 * further read or risk request and before the caller can download.
 */
export async function collectFigureState(options: CollectFigureStateOptions): Promise<FigureStatePayload> {
  const { identity, snapshot, currentIdentity, fetchState, fetchAssetRisk } = options;
  const errors: string[] = [];
  assertFigureIdentity(identity, currentIdentity());

  let state: AggregateState | null = null;
  let stateOk = false;
  let stateError: unknown = null;
  try {
    state = await fetchState();
    stateOk = true;
  } catch (error) {
    stateError = error;
  }
  assertFigureIdentity(identity, currentIdentity());
  if (!stateOk) errors.push(`GET /api/state: ${safeErrorMessage(stateError)}`);

  const assetId = snapshot.selectedAssetId && snapshot.selectedAssetId.length > 0 ? snapshot.selectedAssetId : null;
  let risk: RiskState | null = null;
  let riskOk = false;
  let riskError: unknown = null;
  if (assetId) {
    assertFigureIdentity(identity, currentIdentity());
    try {
      risk = await fetchAssetRisk(assetId);
      riskOk = true;
    } catch (error) {
      riskError = error;
    }
    assertFigureIdentity(identity, currentIdentity());
    if (!riskOk) errors.push(`GET /api/assets/{asset_id}/risk: ${safeErrorMessage(riskError)}`);
  }

  assertFigureIdentity(identity, currentIdentity());
  return buildFigureStatePayload(snapshot, state, risk, errors, {
    state: stateOk ? 'ok' : 'error',
    selectedAssetRisk: assetId ? (riskOk ? 'ok' : 'error') : 'not_requested',
  });
}
