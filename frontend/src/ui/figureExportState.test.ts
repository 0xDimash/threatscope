/**
 * Pure checks for figure export identity guards, State JSON payload/provenance and error text.
 * Run from `frontend/`: npm test
 */
import type { AggregateState, RiskState } from '../data/api';
import {
  FIGURE_EXPORT_NOTICE, FIGURE_STATE_CONFIRM_TEXT, FIGURE_STATE_PROVENANCE_NOTICE,
  FIGURE_STATE_SCHEMA, SYNTHETIC_TIMELINE_EXPORT_NOTE,
  FigureExportCancelledError, assertFigureIdentity, buildFigureStatePayload,
  collectFigureState, identityChange, safeErrorMessage, snapshotValue,
  type FigureIdentity, type FigureStateSnapshot,
} from './figureExportState';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) console.log(`ok   ${name}`);
  else {
    failures += 1;
    console.log(`FAIL ${name}${detail ? `\n     ${detail}` : ''}`);
  }
}

function eq(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  check(name, a === b, `${a} !== ${b}`);
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (error: unknown) => void } {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const sceneA = { id: 'scene-a' };
const sceneB = { id: 'scene-b' };
const baseIdentity = (): FigureIdentity => ({
  route: 'room',
  scene: sceneA,
  spaceId: 'room',
  selectedAssetId: 'asset-a',
  figureMode: false,
  figureModeRevision: 0,
  replayMode: 'demo',
  syntheticSource: 'demo',
});

// ----- identity guard -----
check('identical identity has no change', identityChange(baseIdentity(), baseIdentity()) === null);
eq('route change returns route', identityChange(baseIdentity(), { ...baseIdentity(), route: 'workspace' }), 'route');
eq('scene change returns scene', identityChange(baseIdentity(), { ...baseIdentity(), scene: sceneB }), 'scene');
eq('space change returns space', identityChange(baseIdentity(), { ...baseIdentity(), spaceId: 'other-room' }), 'space');
eq('selection change returns selection', identityChange(baseIdentity(), { ...baseIdentity(), selectedAssetId: 'asset-b' }), 'selection');
eq('figure mode toggle returns figure mode', identityChange(baseIdentity(), { ...baseIdentity(), figureMode: true }), 'figure mode');
eq('figure mode revision returns figure mode', identityChange(baseIdentity(), { ...baseIdentity(), figureModeRevision: 2 }), 'figure mode');
eq('replay mode change returns replay mode', identityChange(baseIdentity(), { ...baseIdentity(), replayMode: 'history' }), 'replay mode');
eq('demo source change returns demo timeline', identityChange(baseIdentity(), { ...baseIdentity(), syntheticSource: null }), 'demo timeline');

let cancelled: unknown = null;
try {
  assertFigureIdentity(baseIdentity(), { ...baseIdentity(), selectedAssetId: 'asset-b' });
} catch (error) {
  cancelled = error;
}
check('stale identity throws FigureExportCancelledError', cancelled instanceof FigureExportCancelledError);
check('cancel message names change and no download', cancelled instanceof Error && cancelled.message.includes('selected asset') && cancelled.message.includes('Nothing was downloaded'));

// ----- safe error text: structural status or generic network failure only -----
eq('raw exception message is never exported', safeErrorMessage(new Error('GET /api/state failed with HTTP 503: SENTINEL_SECRET')), 'network failure');
eq('HTTP-looking message without numeric status stays generic', safeErrorMessage(new Error('GET /api/assets/x/risk failed with HTTP 404')), 'network failure');
eq('string error is never exported', safeErrorMessage('offline SENTINEL_SECRET'), 'network failure');
eq('valid numeric status is exported without message', safeErrorMessage(Object.assign(new Error('SENTINEL_SERVER_DETAIL'), { status: 503 })), 'HTTP 503');
eq('valid lower status boundary accepted', safeErrorMessage({ status: 100, message: 'SENTINEL_SERVER_DETAIL' }), 'HTTP 100');
eq('valid upper status boundary accepted', safeErrorMessage({ status: 599, message: 'SENTINEL_SERVER_DETAIL' }), 'HTTP 599');
for (const [name, status] of [
  ['string status', '503'],
  ['non-integer status', 503.5],
  ['NaN status', Number.NaN],
  ['infinite status', Number.POSITIVE_INFINITY],
  ['too low status', 99],
  ['too high status', 600],
  ['null status', null],
] as const) {
  eq(`${name} is generic network failure`, safeErrorMessage({ status, message: 'SENTINEL_SERVER_DETAIL' }), 'network failure');
}
eq('extra properties and secrets are never serialized', safeErrorMessage(Object.assign(new Error('boom SENTINEL_SECRET'), { token: 'SENTINEL_TOKEN', secret: 'SENTINEL_SECRET' })), 'network failure');
eq('plain object message is ignored', safeErrorMessage({ message: 'SENTINEL_SECRET', token: 'SENTINEL_TOKEN' }), 'network failure');
eq('number is generic network failure', safeErrorMessage(42), 'network failure');
check('safe error output contains no sentinel/exception text', !safeErrorMessage(Object.assign(new Error('SENTINEL_SECRET'), { status: 500, detail: 'SENTINEL_DETAIL' })).includes('SENTINEL'));

// ----- snapshotValue -----
const mutable = { position: [1, 2, 3], nested: { fov: 50 } };
const frozen = snapshotValue(mutable);
mutable.position[0] = 99;
mutable.nested.fov = 10;
eq('snapshotValue isolates nested objects', frozen, { position: [1, 2, 3], nested: { fov: 50 } });
eq('snapshotValue keeps primitives', snapshotValue('x'), 'x');
eq('snapshotValue keeps null', snapshotValue(null), null);
const cyclic: { self?: unknown } = {};
cyclic.self = cyclic;
check('snapshotValue falls back safely on cyclic data', snapshotValue(cyclic) === cyclic);

// ----- copy is explicit and unambiguous -----
for (const [name, text] of [
  ['non-redacted notice', FIGURE_EXPORT_NOTICE],
  ['state confirmation', FIGURE_STATE_CONFIRM_TEXT],
  ['state provenance notice', FIGURE_STATE_PROVENANCE_NOTICE],
] as const) {
  check(`${name} says local download only`, /local/i.test(text) && /download|nothing is uploaded|saved/i.test(text));
}
check('synthetic note says standalone safe fixture and no backend request', /Safe standalone SVG/i.test(SYNTHETIC_TIMELINE_EXPORT_NOTE) && /bundled demo fixture/i.test(SYNTHETIC_TIMELINE_EXPORT_NOTE) && /no backend request/i.test(SYNTHETIC_TIMELINE_EXPORT_NOTE));
check('non-redacted notice names current room/backend/visible events', /not redacted/i.test(FIGURE_EXPORT_NOTICE) && /current room/i.test(FIGURE_EXPORT_NOTICE) && /backend state/i.test(FIGURE_EXPORT_NOTICE) && /visible events/i.test(FIGURE_EXPORT_NOTICE));
check('non-redacted notice says nothing is uploaded and only synthetic is standalone', /nothing is uploaded/i.test(FIGURE_EXPORT_NOTICE) && /Synthetic timeline SVG/i.test(FIGURE_EXPORT_NOTICE) && /bundled-demo fixture/i.test(FIGURE_EXPORT_NOTICE));
check('state confirmation says not redacted, not synthetic-only, backend state and risk', /not redacted/i.test(FIGURE_STATE_CONFIRM_TEXT) && /not synthetic-only/i.test(FIGURE_STATE_CONFIRM_TEXT) && !/not synthetic(?!-only)/i.test(FIGURE_STATE_CONFIRM_TEXT) && /GET \/api\/state/.test(FIGURE_STATE_CONFIRM_TEXT) && /GET \/api\/assets\/<id>\/risk/.test(FIGURE_STATE_CONFIRM_TEXT));
check('provenance notice says not redacted and not synthetic-only', /not redacted/i.test(FIGURE_STATE_PROVENANCE_NOTICE) && /not synthetic-only/i.test(FIGURE_STATE_PROVENANCE_NOTICE) && !/not synthetic(?!-only)/i.test(FIGURE_STATE_PROVENANCE_NOTICE));
check('synthetic note keeps exact disclaimer and fixed/relative/safe promises', SYNTHETIC_TIMELINE_EXPORT_NOTE.includes('Fictional recorded demo · not observed telemetry') && /fixed file name/i.test(SYNTHETIC_TIMELINE_EXPORT_NOTE) && /relative time only/i.test(SYNTHETIC_TIMELINE_EXPORT_NOTE) && /no event IDs, hosts, addresses or messages/i.test(SYNTHETIC_TIMELINE_EXPORT_NOTE));

// ----- payload compatibility + provenance -----
const apiState: AggregateState = {
  threat_level: 'elevated',
  counts: { info: 1, low: 2, medium: 3, high: 4, critical: 5 },
  compromised_assets: 2,
  kill_chain: { recon: 1 },
  top_types: [{ type: 'scan', count: 2 }],
};
const risk: RiskState = {
  asset_id: 'asset-a',
  risk: 55,
  state: 'elevated',
  events_24h: 4,
  last_event_ts: null,
  top_types: ['scan'],
};
const snapshot: FigureStateSnapshot = {
  exportedAt: '2026-12-29T10:00:00.000Z',
  space: 'room',
  figureMode: true,
  viewport: { width: 1440, height: 900, device_pixel_ratio: 1 },
  settings: { bloom: true, labels: false },
  camera: { position: [1, 2, 3], target: [0, 0, 0], fov: 50 },
  replay: { source: 'demo', position_ms: 32500, duration_ms: 59000, playing: false },
  selectedAssetId: 'asset-a',
};
const payload = buildFigureStatePayload(snapshot, apiState, risk, ['GET /api/state: offline'], {
  state: 'error',
  selectedAssetRisk: 'ok',
});
eq('schema stays compat threatscope.figure-state/1', payload.schema, FIGURE_STATE_SCHEMA);
eq('legacy fields preserved', {
  exported_at: payload.exported_at,
  space: payload.space,
  figure_mode: payload.figure_mode,
  viewport: payload.viewport,
  settings: payload.settings,
  camera: payload.camera,
  api_state: payload.api_state,
  selected_asset: payload.selected_asset,
  replay: payload.replay,
  errors: payload.errors,
}, {
  exported_at: snapshot.exportedAt,
  space: 'room',
  figure_mode: true,
  viewport: snapshot.viewport,
  settings: snapshot.settings,
  camera: snapshot.camera,
  api_state: apiState,
  selected_asset: { asset_id: 'asset-a', risk },
  replay: snapshot.replay,
  errors: ['GET /api/state: offline'],
});
eq('provenance records current room, not synthetic, not redacted, local only', {
  source: payload.provenance.source,
  synthetic: payload.provenance.synthetic,
  redacted: payload.provenance.redacted,
  local_only: payload.provenance.local_only,
  notice: payload.provenance.notice,
  api_state_request: payload.provenance.api_state_request,
  selected_asset_risk_request: payload.provenance.selected_asset_risk_request,
}, {
  source: 'current_room',
  synthetic: false,
  redacted: false,
  local_only: true,
  notice: FIGURE_STATE_PROVENANCE_NOTICE,
  api_state_request: 'error',
  selected_asset_risk_request: 'ok',
});
const noAsset = buildFigureStatePayload({ ...snapshot, selectedAssetId: null }, null, null, [], {
  state: 'ok',
  selectedAssetRisk: 'not_requested',
});
eq('no selected asset keeps selected_asset null', noAsset.selected_asset, null);
eq('provenance records not_requested risk', noAsset.provenance.selected_asset_risk_request, 'not_requested');
const emptyAsset = buildFigureStatePayload({ ...snapshot, selectedAssetId: '' }, apiState, null, [], {
  state: 'ok',
  selectedAssetRisk: 'not_requested',
});
eq('empty asset id treated as no selection', emptyAsset.selected_asset, null);
eq('payload does not add extra top-level keys', Object.keys(payload).sort(), [
  'api_state', 'camera', 'errors', 'exported_at', 'figure_mode', 'provenance', 'replay',
  'schema', 'selected_asset', 'settings', 'space', 'viewport',
]);

// ----- collectFigureState: async boundaries and stale guards -----
async function expectCancelled(name: string, promise: Promise<unknown>, change: string): Promise<void> {
  try {
    await promise;
    check(name, false, 'resolved instead of cancelling');
  } catch (error) {
    check(name, error instanceof FigureExportCancelledError && error.change === change, String(error));
  }
}

{
  const state = deferred<AggregateState>();
  const riskDeferred = deferred<RiskState>();
  let riskCalls = 0;
  let identity = baseIdentity();
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => { riskCalls += 1; return riskDeferred.promise; },
  });
  // selection changes while state is delayed: risk must never be requested, no payload
  identity = { ...identity, selectedAssetId: 'asset-b' };
  state.resolve(apiState);
  await expectCancelled('state stale selection rejects before risk fetch', run, 'selection');
  check('risk not requested after stale state selection', riskCalls === 0, String(riskCalls));
}

{
  const state = deferred<AggregateState>();
  let identity = baseIdentity();
  let riskCalls = 0;
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => { riskCalls += 1; return Promise.resolve(risk); },
  });
  identity = { ...identity, route: 'workspace' };
  state.resolve(apiState);
  await expectCancelled('state stale route rejects without risk fetch', run, 'route');
  check('risk not requested after route change', riskCalls === 0, String(riskCalls));
}

{
  const state = deferred<AggregateState>();
  let identity = baseIdentity();
  let riskCalls = 0;
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => { riskCalls += 1; return Promise.resolve(risk); },
  });
  identity = { ...identity, figureMode: true, figureModeRevision: 1 };
  state.resolve(apiState);
  await expectCancelled('state stale figure mode rejects without risk fetch', run, 'figure mode');
  check('risk not requested after figure mode change', riskCalls === 0, String(riskCalls));
}

{
  const state = deferred<AggregateState>();
  let identity = baseIdentity();
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => Promise.resolve(risk),
  });
  identity = { ...identity, scene: sceneB };
  state.resolve(apiState);
  await expectCancelled('state stale scene (ownership) rejects', run, 'scene');
}

{
  const state = deferred<AggregateState>();
  let identity = baseIdentity();
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => Promise.resolve(risk),
  });
  identity = { ...identity, spaceId: 'other-room' };
  state.resolve(apiState);
  await expectCancelled('state stale space rejects', run, 'space');
}

{
  const state = deferred<AggregateState>();
  let identity = baseIdentity();
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => Promise.resolve(risk),
  });
  identity = { ...identity, replayMode: 'history', syntheticSource: null };
  state.resolve(apiState);
  await expectCancelled('state stale replay mode rejects', run, 'replay mode');
}

{
  const state = deferred<AggregateState>();
  const riskDeferred = deferred<RiskState>();
  let identity = baseIdentity();
  let riskCalls = 0;
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => { riskCalls += 1; return riskDeferred.promise; },
  });
  state.resolve(apiState);
  await Promise.resolve();
  await Promise.resolve();
  check('risk starts for captured asset', riskCalls === 1, String(riskCalls));
  // selection changes while the captured asset's risk is delayed: stale result is discarded
  identity = { ...identity, selectedAssetId: 'asset-b' };
  riskDeferred.resolve(risk);
  await expectCancelled('risk stale selection rejects payload/download', run, 'selection');
}

{
  const state = deferred<AggregateState>();
  let identity = baseIdentity();
  const run = collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => state.promise,
    fetchAssetRisk: () => Promise.resolve(risk),
  });
  identity = { ...identity, scene: sceneB };
  state.reject(new Error('network down'));
  await expectCancelled('stale state fetch error still cancels instead of exporting', run, 'scene');
}

{
  let identity = baseIdentity();
  const result = await collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => Promise.resolve(apiState),
    fetchAssetRisk: () => Promise.resolve(risk),
  });
  eq('consistent snapshot payload contains captured state and risk', result.api_state, apiState);
  eq('consistent snapshot selected asset risk', result.selected_asset, { asset_id: 'asset-a', risk });
  eq('consistent snapshot provenance both ok', {
    state: result.provenance.api_state_request,
    risk: result.provenance.selected_asset_risk_request,
  }, { state: 'ok', risk: 'ok' });
  eq('consistent snapshot no errors', result.errors, []);
}

{
  let identity = baseIdentity();
  const result = await collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => Promise.reject(Object.assign(new Error('SENTINEL_SERVER_DETAIL_STATE'), { status: 503, detail: 'SENTINEL_BODY' })),
    fetchAssetRisk: () => Promise.resolve(risk),
  });
  eq('state error records fixed category and numeric status only', result.errors, ['GET /api/state: HTTP 503']);
  check('state error omits raw message/backend detail/URL/stack', !JSON.stringify(result).includes('SENTINEL') && !result.errors.join(' ').includes('http'));
  eq('state error provenance error', result.provenance.api_state_request, 'error');
  eq('state error keeps api_state null', result.api_state, null);
  eq('state error still fetches selected risk', result.selected_asset, { asset_id: 'asset-a', risk });
}

{
  let identity = baseIdentity();
  const result = await collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => Promise.resolve(apiState),
    fetchAssetRisk: () => Promise.reject(new Error('GET /api/assets/asset-a/risk failed with HTTP 500: SENTINEL_SERVER_DETAIL_RISK')),
  });
  eq('risk error without numeric status records fixed category and generic network failure', result.errors, ['GET /api/assets/{asset_id}/risk: network failure']);
  check('risk error does not repeat selected asset id or raw message', !result.errors.join(' ').includes('asset-a') && !JSON.stringify(result).includes('SENTINEL'));
  eq('risk error keeps the intended selected asset id in selected_asset', result.selected_asset, { asset_id: 'asset-a', risk: null });
  eq('risk error provenance error', result.provenance.selected_asset_risk_request, 'error');
  eq('risk error keeps risk null', result.selected_asset?.risk, null);
}

{
  let identity = baseIdentity();
  const result = await collectFigureState({
    identity,
    snapshot,
    currentIdentity: () => identity,
    fetchState: () => Promise.resolve(apiState),
    fetchAssetRisk: () => Promise.reject(Object.assign(new Error('SENTINEL_SERVER_DETAIL_RISK'), { status: 500, token: 'SENTINEL_TOKEN' })),
  });
  eq('risk error with numeric status records fixed category and status only', result.errors, ['GET /api/assets/{asset_id}/risk: HTTP 500']);
  check('risk errors omit raw message, detail, token and repeated asset id', !result.errors.join(' ').includes('SENTINEL') && !result.errors.join(' ').includes('asset-a') && !JSON.stringify(result.errors).includes('SENTINEL_TOKEN'));
  eq('risk status error keeps intended selected asset id and null risk', result.selected_asset, { asset_id: 'asset-a', risk: null });
  eq('risk status error provenance error', result.provenance.selected_asset_risk_request, 'error');
}

{
  let identity = baseIdentity();
  const noSelection = { ...snapshot, selectedAssetId: null };
  let riskCalls = 0;
  const result = await collectFigureState({
    identity,
    snapshot: noSelection,
    currentIdentity: () => identity,
    fetchState: () => Promise.resolve(apiState),
    fetchAssetRisk: () => { riskCalls += 1; return Promise.resolve(risk); },
  });
  check('no selection makes no risk request', riskCalls === 0, String(riskCalls));
  eq('no selection provenance not_requested', result.provenance.selected_asset_risk_request, 'not_requested');
  eq('no selection payload has null selected_asset', result.selected_asset, null);
}

if (failures > 0) throw new Error(`${failures} figure export state check(s) failed`);
console.log('all figure export state checks passed');
