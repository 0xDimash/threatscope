/**
 * Tests for synthetic demo evidence mapping, explicit route chaining, and rejection rules.
 * Run from `frontend/`: npm test
 */
import {
  BUILDING_MODEL,
  buildBuildingModel,
  deviceAnchor,
  type BuildingModel,
  type BuildingPoint,
} from './buildingModel';
import {
  clipPolylineToPieces,
  getDemoEvents,
  polylineLength,
  resolveEvidence,
  samplePolyline,
  traceLinkRoute,
  type BuildingEvidenceEvent,
} from './buildingEvidence';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

const p = (x: number, y: number, z: number): BuildingPoint => ({ x, y, z });
const dist = (a: BuildingPoint, b: BuildingPoint): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

const catalog = getDemoEvents();

// Catalog basics
{
  check('catalog is non-empty and frozen', catalog.length >= 3 && Object.isFrozen(catalog) && catalog.every(Object.isFrozen));
  check('catalog ids are unique and demo-prefixed', new Set(catalog.map((e) => e.id)).size === catalog.length && catalog.every((e) => e.id.startsWith('demo-building-event-')));
  check('all catalog entries are synthetic demo events with explicit routes', catalog.every((e) => e.source === 'demo' && e.route && e.route.linkIds.length > 0 && e.route.hopDeviceIds.length >= 2));
  check('catalog summaries state they are not observed telemetry', catalog.every((e) => /not observed telemetry|synthetic|fictional|illustrat/i.test(`${e.title} ${e.summary}`)));
  check('catalog has no real IP addresses', catalog.every((e) => !/\b\d{1,3}(\.\d{1,3}){3}\b/.test(JSON.stringify(e))));
}

// Every catalog event resolves to a shown route anchored to the devices and cable path
{
  let shownCount = 0;
  let anchorsOk = true;
  let hopsOk = true;
  let linksUsedOk = true;
  let multiFloor = 0;
  for (const event of catalog) {
    const resolved = resolveEvidence(event);
    if (resolved.result.status !== 'shown') continue;
    shownCount += 1;
    const points = resolved.points ?? [];
    const hops = resolved.hopDeviceIds ?? [];
    const sourceAnchor = deviceAnchor(BUILDING_MODEL, event.sourceDeviceId ?? '');
    const targetAnchor = deviceAnchor(BUILDING_MODEL, event.targetDeviceId ?? '');
    if (!sourceAnchor || !targetAnchor || points.length < 2 || dist(points[0], sourceAnchor) > 1e-6 || dist(points[points.length - 1], targetAnchor) > 1e-6) {
      anchorsOk = false;
    }
    if (!event.route || hops.length !== event.route.hopDeviceIds.length || hops.some((h, i) => h !== event.route?.hopDeviceIds[i])) hopsOk = false;
    if (!event.route || resolved.result.routeId !== event.route.routeId) linksUsedOk = false;
    if (hops.some((h) => h === 'demo-building-dev-idf-1')) multiFloor += 1;
  }
  check('every catalog event resolves to shown', shownCount === catalog.length);
  check('shown route geometry starts and ends at device anchors', anchorsOk);
  check('shown hop order matches the catalog declaration', hopsOk && linksUsedOk);
  check('catalog includes a multi-floor route through the riser', multiFloor >= 1);
}

// Multi-floor route passes through the riser column and includes intermediate hops in order
{
  const event = catalog.find((e) => e.targetDeviceId === 'demo-building-dev-file-server');
  check('find cross-floor demo event', Boolean(event));
  const resolved = resolveEvidence(event ?? null);
  check('cross-floor event is shown', resolved.result.status === 'shown' && resolved.result.routeId === 'demo-building-route-studio-to-file-server');
  check('cross-floor hops include idf-1, idf-2, core-switch, file-server in order', JSON.stringify(resolved.hopDeviceIds) === JSON.stringify([
    'demo-building-dev-ws1-2',
    'demo-building-dev-idf-1',
    'demo-building-dev-idf-2',
    'demo-building-dev-core-switch',
    'demo-building-dev-file-server',
  ]));
  const points = resolved.points ?? [];
  const l1 = BUILDING_MODEL.floors[1].elevation;
  const l2 = BUILDING_MODEL.floors[2].elevation;
  const hasRiser = points.some((pt) => Math.abs(pt.x - 12.4) < 1e-6 && pt.y > l1 && pt.y < l2 + 2);
  const maxY = Math.max(...points.map((pt) => pt.y));
  const minY = Math.min(...points.map((pt) => pt.y));
  check('cross-floor route climbs through the vertical riser anchors', hasRiser && maxY > l2 && minY < l1 + 2);
  check('resolved hopPositions match device anchors', (resolved.hopPositions ?? []).every((pos, i) => {
    const a = deviceAnchor(BUILDING_MODEL, resolved.hopDeviceIds?.[i] ?? '');
    return Boolean(a && dist(pos, a) < 1e-6);
  }));
  check('shown message flags illustrative/demo and not observed telemetry', resolved.result.status === 'shown' && /illustrative|synthetic/i.test(resolved.result.message) && /not observed telemetry/i.test(resolved.result.message));
}

// Reverse traversal builds the same corridor route in the opposite direction
{
  const trace = traceLinkRoute(
    BUILDING_MODEL,
    ['demo-building-link-ws0-2-to-idf-0', 'demo-building-link-archive-nas-to-idf-0'],
    'demo-building-dev-ws0-2',
    'demo-building-dev-archive-nas',
  );
  check('reverse link traversal is supported', trace.ok && trace.hopDeviceIds.join('>') === 'demo-building-dev-ws0-2>demo-building-dev-idf-0>demo-building-dev-archive-nas');
  check('route points are contiguous and anchored', trace.ok && dist(trace.points[0], deviceAnchor(BUILDING_MODEL, 'demo-building-dev-ws0-2')!) < 1e-6 && dist(trace.points[trace.points.length - 1], deviceAnchor(BUILDING_MODEL, 'demo-building-dev-archive-nas')!) < 1e-6);
}

// Rejection rules: imported, unmatched, malformed, mismatched endpoints, broken route
{
  const imported: BuildingEvidenceEvent = {
    id: 'imported-event-1',
    title: 'Imported log',
    source: 'imported',
    sourceDeviceId: 'demo-building-dev-ws1-2',
    targetDeviceId: 'demo-building-dev-file-server',
    summary: 'An imported log record.',
    severity: 'high',
    route: catalog[0].route,
  };
  check('imported event returns unmapped and no route', resolveEvidence(imported).result.status === 'unmapped' && resolveEvidence(imported).points === undefined);

  const importedCopy: BuildingEvidenceEvent = { ...catalog[2], source: 'imported' };
  check('imported event copied from catalog still returns unmapped', resolveEvidence(importedCopy).result.status === 'unmapped' && resolveEvidence(importedCopy).points === undefined);

  const unknown: BuildingEvidenceEvent = {
    id: 'demo-building-event-does-not-exist',
    title: 'Unknown demo',
    source: 'demo',
    sourceDeviceId: 'demo-building-dev-ws1-2',
    targetDeviceId: 'demo-building-dev-file-server',
    summary: 'Not in catalog.',
    severity: 'high',
  };
  check('unknown demo id returns unmapped', resolveEvidence(unknown).result.status === 'unmapped' && resolveEvidence(unknown).points === undefined);

  const mismatched: BuildingEvidenceEvent = { ...catalog[2], targetDeviceId: 'demo-building-dev-backup-nas' };
  check('mismatched target returns unmapped', resolveEvidence(mismatched).result.status === 'unmapped' && resolveEvidence(mismatched).points === undefined);

  const mismatchedSource: BuildingEvidenceEvent = { ...catalog[2], sourceDeviceId: null };
  check('null endpoint returns unmapped', resolveEvidence(mismatchedSource).result.status === 'unmapped');

  const missingIds = { ...catalog[2], id: undefined, sourceDeviceId: undefined } as unknown as BuildingEvidenceEvent;
  check('malformed missing fields return unmapped', resolveEvidence(missingIds).result.status === 'unmapped');

  const badSeverity = { ...catalog[2], severity: 'extreme' } as unknown as BuildingEvidenceEvent;
  check('unknown severity returns unmapped', resolveEvidence(badSeverity).result.status === 'unmapped');

  check('null clears with clear status and no route', resolveEvidence(null).result.status === 'clear' && resolveEvidence(null).points === undefined);
  check('undefined clears with clear status', resolveEvidence(undefined).result.status === 'clear');

  // Delete one link from a copy of the model: the explicit route must fail, never be inferred.
  const modelCopy = JSON.parse(JSON.stringify(BUILDING_MODEL)) as BuildingModel;
  (modelCopy.links as unknown[]).splice(0, 1);
  const broken = resolveEvidence(catalog[0], modelCopy);
  check('missing explicit cable link returns unmapped instead of guessing', broken.result.status === 'unmapped' && broken.points === undefined);
  check('unmapped messages explain why and say overlay cleared', /No building cable route drawn/.test(broken.result.message) && /cleared/i.test(broken.result.message));

  // A non-contiguous chain must not resolve.
  const gap = traceLinkRoute(
    BUILDING_MODEL,
    ['demo-building-link-ws1-2-to-idf-1', 'demo-building-link-core-to-file-server'],
    'demo-building-dev-ws1-2',
    'demo-building-dev-file-server',
  );
  check('disconnected link chain is rejected', !gap.ok && gap.points.length === 0);
  check('empty link list is rejected', !traceLinkRoute(BUILDING_MODEL, [], 'demo-building-dev-ws1-2', 'demo-building-dev-file-server').ok);
  check('wrong target is rejected', !traceLinkRoute(BUILDING_MODEL, ['demo-building-link-ws1-2-to-idf-1'], 'demo-building-dev-ws1-2', 'demo-building-dev-file-server').ok);
  const fresh = buildBuildingModel();
  check('custom model instance resolves the same catalog', resolveEvidence(catalog[0], fresh).result.status === 'shown');

  // Integrity hardening: every link in the chain must meet the anchors of the devices it joins.
  const corrupted = JSON.parse(JSON.stringify(BUILDING_MODEL)) as BuildingModel;
  const movedJunction = p(11.8, 1.98, 0.5);
  const linkA = corrupted.links.find((l) => l.id === 'demo-building-link-ws0-2-to-idf-0');
  const linkB = corrupted.links.find((l) => l.id === 'demo-building-link-archive-nas-to-idf-0');
  check('corruption fixture links exist', Boolean(linkA && linkB));
  if (linkA && linkB) {
    (linkA.path as BuildingPoint[])[linkA.path.length - 1] = movedJunction;
    (linkB.path as BuildingPoint[])[linkB.path.length - 1] = movedJunction;
  }
  const corruptedResolve = resolveEvidence(catalog[1], corrupted);
  check('corrupted intermediate link junction is rejected as unmapped with no points', corruptedResolve.result.status === 'unmapped' && corruptedResolve.points === undefined, corruptedResolve.result.message);
  const directCorrupt = traceLinkRoute(
    corrupted,
    ['demo-building-link-ws0-2-to-idf-0', 'demo-building-link-archive-nas-to-idf-0'],
    'demo-building-dev-ws0-2',
    'demo-building-dev-archive-nas',
  );
  check('traceLinkRoute checks each link segment against hop device anchors', !directCorrupt.ok && directCorrupt.points.length === 0);

  // Non-finite anchors, cyclic/repeated hops and duplicate endpoints are rejected.
  const nanModel = JSON.parse(JSON.stringify(BUILDING_MODEL)) as BuildingModel;
  const nanLink = nanModel.links.find((l) => l.id === 'demo-building-link-ws1-2-to-idf-1');
  if (nanLink) (nanLink.path as BuildingPoint[])[2] = p(Number.NaN, 1, 0);
  const nanResolve = resolveEvidence(catalog[2], nanModel);
  check('non-finite route anchor is rejected', nanResolve.result.status === 'unmapped' && nanResolve.points === undefined);
  check('cyclic link chain is rejected', !traceLinkRoute(BUILDING_MODEL, ['demo-building-link-ws0-2-to-idf-0', 'demo-building-link-ws0-2-to-idf-0'], 'demo-building-dev-ws0-2', 'demo-building-dev-ws0-2').ok);
  check('same source and target are rejected', !traceLinkRoute(BUILDING_MODEL, ['demo-building-link-router-to-core'], 'demo-building-dev-core-router', 'demo-building-dev-core-router').ok);
  check('repeated hop device along a chain is rejected', !traceLinkRoute(
    BUILDING_MODEL,
    ['demo-building-link-ws0-2-to-idf-0', 'demo-building-link-archive-nas-to-idf-0', 'demo-building-link-archive-nas-to-idf-0'],
    'demo-building-dev-ws0-2',
    'demo-building-dev-ws0-2',
  ).ok);
}

// Floor-band clipping for cross-floor routes shown in a single floor / room view
{
  const resolved = resolveEvidence(catalog.find((e) => e.targetDeviceId === 'demo-building-dev-file-server') ?? null);
  const points = resolved.points ?? [];
  const l1 = BUILDING_MODEL.floors[1].elevation;
  const l2 = BUILDING_MODEL.floors[2].elevation;
  const pieces1 = clipPolylineToPieces(points, l1 + 0.02, l2 - 0.2);
  check('clipping to floor 1 yields exactly one route piece', pieces1.length === 1);
  const band1 = pieces1[0] ?? [];
  check('floor 1 piece stays inside the floor 1 band', band1.length >= 2 && band1.every((pt) => pt.y >= l1 + 0.02 - 1e-6 && pt.y <= l2 - 0.2 + 1e-6));
  check('floor 1 piece starts on the floor 1 source anchor', band1.length > 0 && dist(band1[0], deviceAnchor(BUILDING_MODEL, 'demo-building-dev-ws1-2')!) < 1e-6);
  check('floor 1 piece ends at the riser before climbing to L2', band1.length > 0 && Math.abs(band1[band1.length - 1].y - (l2 - 0.2)) < 1e-6 && Math.abs(band1[band1.length - 1].x - 12.4) < 1e-6);
  const pieces2 = clipPolylineToPieces(points, l2 + 0.02, l2 + BUILDING_MODEL.bounds.floorSpacing);
  check('clipping to floor 2 yields one piece', pieces2.length === 1);
  const band2 = pieces2[0] ?? [];
  check('floor 2 piece starts below at the riser and ends at the file server anchor', band2.length >= 2 && Math.abs(band2[0].x - 12.4) < 1e-6 && dist(band2[band2.length - 1], deviceAnchor(BUILDING_MODEL, 'demo-building-dev-file-server')!) < 1e-6);
  check('floor 0 has no part of the L1-to-L2 route', clipPolylineToPieces(points, 0.02, l1 - 0.2).length === 0);
  const horizontal = [p(0, 1, 0), p(4, 1, 0)];
  check('horizontal segment inside the band is preserved', (clipPolylineToPieces(horizontal, 0, 2)[0] ?? []).length === 2);
  check('horizontal segment outside the band is dropped', clipPolylineToPieces(horizontal, 5, 7).length === 0);
  const crossing = [p(0, 0, 0), p(0, 10, 0)];
  const crossingPieces = clipPolylineToPieces(crossing, 2, 4);
  const clipped = crossingPieces[0] ?? [];
  check('vertical crossing is clipped to exact band bounds', crossingPieces.length === 1 && clipped.length === 2 && clipped[0].y === 2 && clipped[1].y === 4);
  check('degenerate input yields nothing', clipPolylineToPieces([], 0, 1).length === 0);

  // Detour leaving and re-entering the band must become two pieces, never a fabricated bridge.
  const detour = [p(0, 1, 0), p(1, 1, 0), p(2, 9, 0), p(3, 1, 0), p(4, 1, 0)];
  const split = clipPolylineToPieces(detour, 0, 2);
  check('out-of-band detour splits into two pieces', split.length === 2, JSON.stringify(split));
  check('first detour piece stays before the gap', JSON.stringify(split[0]) === JSON.stringify([p(0, 1, 0), p(1, 1, 0), p(1.125, 2, 0)]));
  check('second detour piece starts after re-entry with no bridge', JSON.stringify(split[1]) === JSON.stringify([p(2.875, 2, 0), p(3, 1, 0), p(4, 1, 0)]));
  const bridgeExists = split.some((piece) => piece.some((pt, i) => i > 0 && pt.x > 1.2 && pt.x < 2.8 && Math.abs(pt.y - 2) < 1e-6 && piece[i - 1].x < 1.2));
  check('no synthetic segment connects the two pieces across the gap', !bridgeExists);
  check('non-finite anchors are dropped rather than producing NaN geometry', clipPolylineToPieces([p(0, 1, 0), p(Number.NaN, 1, 0), p(2, 1, 0)], 0, 2).length === 0);
}

// Polyline helpers
{
  const pts = [p(0, 0, 0), p(3, 0, 0), p(3, 4, 0)];
  check('polyline length sums segments', Math.abs(polylineLength(pts) - 7) < 1e-9);
  const start = samplePolyline(pts, 0);
  const quarter = samplePolyline(pts, 0.5);
  const end = samplePolyline(pts, 1);
  check('samplePolyline returns endpoints at 0 and 1', dist(start, p(0, 0, 0)) < 1e-9 && dist(end, p(3, 4, 0)) < 1e-9);
  check('samplePolyline walks distance proportionally', Math.abs(quarter.x - 3) < 1e-9 && Math.abs(quarter.y - 0.5) < 1e-9);
  const outOfRange = samplePolyline(pts, 4);
  check('samplePolyline clamps out-of-range progress', dist(outOfRange, p(3, 4, 0)) < 1e-9);
  check('samplePolyline handles degenerate input', samplePolyline([], 0.5).x === 0 && dist(samplePolyline([p(1, 2, 3)], 0.5), p(1, 2, 3)) < 1e-9);
}

if (failures > 0) throw new Error(`${failures} building evidence test(s) failed`);
console.log('all building evidence checks passed');
