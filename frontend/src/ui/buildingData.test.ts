import {
  buildingFallbackCopy,
  describeEvidence,
  describeEvidenceResult,
  describePick,
  demoEventsFrom,
  floorViewForLevel,
  parseBuildingModel,
  parseBuildingView,
  parsePick,
  viewKey,
  viewLabel,
  type BuildingModel,
} from './buildingData';

function eq(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}: expected ${e}, got ${a}`);
}

// Model normalisation drops malformed entries.
eq(parseBuildingModel(null), { floors: [] }, 'null model');
eq(parseBuildingModel({ floors: 'nope' }), { floors: [] }, 'non-array floors');

const rawModel = {
  floors: [
    {
      id: 'f1',
      name: 'Ground floor',
      devices: [{ id: 'd-outdoor', name: 'Entry camera', kind: 'camera' }],
      rooms: [
        { id: 'r1', name: 'Reception', devices: [{ id: 'd1', name: 'Front desk PC', kind: 'pc' }] },
        { id: 'r2', name: 'Server room', devices: [{ id: 'd2', name: 'Rack', kind: 'rack' }] },
        { name: 'No id, dropped' },
      ],
    },
    { id: 'f2', name: 'First floor', rooms: [{ id: 'r3', name: 'Office' }], devices: [{ id: 'd3', name: 'Printer', kind: 'iot', roomId: 'r3' }] },
    { name: 'no id' },
  ],
};
const model: BuildingModel = parseBuildingModel(rawModel);
eq(model.floors.length, 2, 'two valid floors');
eq(model.floors[0].rooms.length, 2, 'two valid rooms');
eq(model.floors[1].rooms[0].devices.map((d) => d.id), ['d3'], 'floor device assigned to room by roomId');
eq(model.floors[0].devices.map((d) => d.id), ['d-outdoor'], 'floor-level device kept');

// Views
eq(parseBuildingView({ kind: 'building' }), { kind: 'building' }, 'building view');
eq(parseBuildingView({ kind: 'floor', floorId: 'f1' }), { kind: 'floor', floorId: 'f1' }, 'floor view');
eq(parseBuildingView({ kind: 'room', floorId: 'f1', roomId: 'r1' }), { kind: 'room', floorId: 'f1', roomId: 'r1' }, 'room view');
eq(parseBuildingView({ kind: 'room', floorId: 'f1' }), null, 'room view needs roomId');
eq(parseBuildingView(null), null, 'null view');
eq(viewKey({ kind: 'room', floorId: 'f1', roomId: 'r1' }), 'room:f1/r1', 'room key');
eq(viewKey({ kind: 'building' }), 'building', 'building key');
eq(viewLabel({ kind: 'room', floorId: 'f1', roomId: 'r2' }, model), 'Ground floor · Server room', 'room label');
eq(viewLabel({ kind: 'floor', floorId: 'missing' }, model), 'missing', 'unknown floor falls back to id');
eq(floorViewForLevel(model, 'L39'), null, 'non-matching floor level is rejected');
eq(floorViewForLevel({ floors: [{ id: 'f0', name: 'L0 · Reception', rooms: [], devices: [] }] }, 'L0'), { kind: 'floor', floorId: 'f0' }, 'canonical L0 floor name resolves');
eq(floorViewForLevel({ floors: [{ id: 'f0', name: 'L0 · Reception', rooms: [], devices: [] }] }, 'L40'), null, 'out-of-range level is rejected');
eq(floorViewForLevel(null, 'L0'), null, 'missing model is rejected');

// Picks
eq(parsePick({ kind: 'floor', floorId: 'f1' }), { kind: 'floor', floorId: 'f1', roomId: null, deviceId: null }, 'floor pick');
eq(parsePick({ kind: 'device', device_id: 'd1', floor_id: 'f1', room_id: 'r1' }), { kind: 'device', floorId: 'f1', roomId: 'r1', deviceId: 'd1' }, 'device pick snake_case');
eq(parsePick({ kind: 'wall' }), null, 'unknown pick kind');
eq(parsePick(null), null, 'null pick');
eq(describePick({ kind: 'device', floorId: 'f1', roomId: 'r1', deviceId: 'd1' }, model).title, 'Front desk PC', 'device name');
eq(describePick({ kind: 'device', floorId: null, roomId: null, deviceId: 'd1' }, model).context, 'Ground floor · Reception', 'device context');
eq(describePick({ kind: 'device', floorId: null, roomId: null, deviceId: 'ghost' }, model).title, 'ghost', 'unknown device falls back to id');
eq(describePick({ kind: 'floor', floorId: 'f2', roomId: null, deviceId: null }, model).context, '1 room', 'floor room count');

// Evidence descriptions tolerate missing and extra fields.
const ev = describeEvidence(
  { id: 'e1', ts: '2026-12-29T08:15:00Z', severity: 'high', type: 'credential_attack', src: { ip: '10.0.0.5' }, dst: { host: 'pc-01' }, technique: 'T1110', note: 'synthetic' },
  0,
);
eq(ev.label, 'credential_attack', 'evidence label from type');
eq(ev.eventId, 'e1', 'evidence id');
eq(ev.time, '2026-12-29 08:15:00 UTC', 'ISO time normalised to UTC');
eq(ev.severity, 'high', 'severity');
eq(ev.source, '10.0.0.5', 'source endpoint');
eq(ev.target, 'pc-01', 'target endpoint');
eq(ev.meta, [{ label: 'technique', value: 'T1110' }, { label: 'note', value: 'synthetic' }], 'generic metadata');
eq(describeEvidence({}, 2).label, 'Synthetic event 3', 'fallback label');
eq(describeEvidence(null, 0).label, 'Synthetic event 1', 'non-record fallback');
eq(describeEvidence({ title: 'Badge swipe', tag: 'simulated' }).label, 'Badge swipe', 'title preference');
eq(demoEventsFrom([{ id: 'a' }, 'raw', null, 3]), [{ id: 'a' }, 'raw'], 'event list filters junk');

// Result interpretation
eq(describeEvidenceResult(undefined), { ok: true, message: null }, 'no result is fine');
eq(describeEvidenceResult(false), { ok: false, message: null }, 'boolean false');
eq(describeEvidenceResult({ ok: false, reason: 'Event is not in this fixture' }), { ok: false, message: 'Event is not in this fixture' }, 'object failure');
eq(describeEvidenceResult({ shown: true, note: 'Highlighted in room 1' }), { ok: true, message: 'Highlighted in room 1' }, 'object success note');
eq(describeEvidenceResult({ shown: false }), { ok: false, message: null }, 'shown false');

// Fallback copy: "not available in this build" only for a missing module; render failures say so.
eq(/not available in this build/i.test(buildingFallbackCopy('missing').title), true, 'missing keeps build fallback title');
eq(buildingFallbackCopy('render-error').title, '3D rendering could not start', 'render error title');
eq(/not available in this build/i.test(buildingFallbackCopy('render-error').title), false, 'render error is not a missing-module claim');
eq(/WebGL/i.test(buildingFallbackCopy('render-error').body), true, 'render error explains WebGL');
eq(/could not be loaded/i.test(buildingFallbackCopy('load-error').title), true, 'load error is distinct');
eq(/floor plan could not be shown/i.test(buildingFallbackCopy('schematic-error').title), true, 'schematic fallback is distinct from 3D rendering');
eq(/WebGL/i.test(buildingFallbackCopy('schematic-error').body), false, 'schematic fallback does not blame WebGL');
eq(/raw|Error:/i.test(buildingFallbackCopy('schematic-error').body), false, 'schematic fallback exposes no raw error');
eq(/not available in this build/i.test(buildingFallbackCopy('load-error').title), false, 'load error is not a missing-module claim');

console.log('buildingData: ok');
