/**
 * Tests for the predefined Aster Tower synthetic demo evidence catalog and explicit route chains.
 * Run from `frontend/`: npm test -- towerEvidence
 */
import {
  deviceAnchor,
  deviceAnchorFor,
  findDevice,
  type BuildingModel,
  type BuildingPoint,
} from './buildingModel';
import { traceLinkRoute, type BuildingEvidenceEvent } from './buildingEvidence';
import { TOWER_ID_PREFIX, TOWER_MODEL } from './towerModel';
import { TOWER_DEMO_EVENTS } from './towerEvidence';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function dist(a: BuildingPoint, b: BuildingPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function deepFrozen(value: unknown): boolean {
  if (value && typeof value === 'object') {
    if (!Object.isFrozen(value)) return false;
    return Object.values(value as Record<string, unknown>).every(deepFrozen);
  }
  return true;
}

const model = TOWER_MODEL;
const events = TOWER_DEMO_EVENTS;

// Catalog identity, freeze and disclaimers
{
  check('tower catalog has six deeply frozen demo events', events.length === 6 && deepFrozen(events));
  const eventIds = events.map((e) => e.id);
  const routeIds = events.map((e) => e.route?.routeId ?? '');
  check(
    'catalog event and route ids are distinct and tower-prefixed',
    new Set(eventIds).size === events.length &&
      eventIds.every((value) => value.startsWith(`${TOWER_ID_PREFIX}event-`)) &&
      new Set(routeIds).size === events.length &&
      routeIds.every((value) => value.startsWith(`${TOWER_ID_PREFIX}route-`)) &&
      eventIds.every((value) => !routeIds.includes(value)),
  );
  check(
    'all events are demo source with explicit route metadata',
    events.every((e) => e.source === 'demo' && e.route && e.route.linkIds.length > 0 && e.route.hopDeviceIds.length === e.route.linkIds.length + 1),
  );
  check(
    'all events use valid severities',
    events.every((e) => ['critical', 'high', 'medium', 'low', 'info'].includes(e.severity)),
  );
  check(
    'catalog is fictional fixture data with no real IP addresses or CVE ids',
    events.every((e) => {
      const text = JSON.stringify(e);
      return !/\b\d{1,3}(\.\d{1,3}){3}\b/.test(text) && !/CVE-\d{4}-\d+/i.test(text);
    }),
  );
  check(
    'every event states simulated fixture, illustrative path, not observed telemetry, no causation proof',
    events.every((e) =>
      /simulated fixture/i.test(e.summary) &&
      /illustrat/i.test(e.summary) &&
      /not observed telemetry/i.test(e.summary) &&
      /not proof of causation/i.test(e.summary) &&
      /synthetic demo/i.test(e.title),
    ),
  );
}

// Explicit model matches: links exist, forward direction, anchors per hop, traceLinkRoute success
{
  const linksById = new Map(model.links.map((link) => [link.id, link]));
  let endpointsOk = true;
  let linksFoundOk = true;
  let directionOk = true;
  let hopOrderOk = true;
  let anchorsOk = true;
  let finiteOk = true;
  let continuityOk = true;
  let traceOk = true;
  let traceHopOk = true;
  let tracePointsOk = true;
  const routeSummaries: string[] = [];

  for (const event of events) {
    const route = event.route;
    const source = event.sourceDeviceId ?? '';
    const target = event.targetDeviceId ?? '';
    if (!route || !source || !target || source === target) {
      endpointsOk = false;
      continue;
    }
    const sourceEntry = findDevice(model, source);
    const targetEntry = findDevice(model, target);
    if (!sourceEntry || !targetEntry) endpointsOk = false;
    if (route.hopDeviceIds[0] !== source || route.hopDeviceIds[route.hopDeviceIds.length - 1] !== target) hopOrderOk = false;
    if (!route.hopDeviceIds.every((deviceId) => Boolean(findDevice(model, deviceId)))) hopOrderOk = false;

    let current = source;
    for (let i = 0; i < route.linkIds.length; i += 1) {
      const link = linksById.get(route.linkIds[i]);
      if (!link) {
        linksFoundOk = false;
        break;
      }
      if (link.fromDeviceId !== current) directionOk = false;
      const next = link.toDeviceId;
      if (route.hopDeviceIds[i + 1] !== next) hopOrderOk = false;
      const fromEntry = findDevice(model, link.fromDeviceId);
      const toEntry = findDevice(model, link.toDeviceId);
      if (!fromEntry || !toEntry) {
        anchorsOk = false;
      } else {
        const fromAnchor = deviceAnchorFor(fromEntry.floor, fromEntry.device);
        const toAnchor = deviceAnchorFor(toEntry.floor, toEntry.device);
        const fromModelAnchor = deviceAnchor(model, link.fromDeviceId);
        const toModelAnchor = deviceAnchor(model, link.toDeviceId);
        if (
          !fromModelAnchor || !toModelAnchor ||
          link.path.length < 2 ||
          dist(link.path[0], fromAnchor) > 1e-9 ||
          dist(link.path[link.path.length - 1], toAnchor) > 1e-9 ||
          dist(fromModelAnchor, fromAnchor) > 1e-9 ||
          dist(toModelAnchor, toAnchor) > 1e-9
        ) {
          anchorsOk = false;
        }
      }
      let previous: BuildingPoint | null = null;
      for (const point of link.path) {
        if (![point.x, point.y, point.z].every(Number.isFinite)) finiteOk = false;
        if (previous && dist(previous, point) < 1e-6) continuityOk = false;
        previous = point;
      }
      current = next;
    }
    if (current !== target) directionOk = false;

    const trace = traceLinkRoute(model, route.linkIds, source, target);
    if (!trace.ok) {
      traceOk = false;
      routeSummaries.push(`${event.id}: ${trace.reason ?? 'rejected'}`);
    } else {
      if (
        trace.hopDeviceIds.length !== route.hopDeviceIds.length ||
        trace.hopDeviceIds.some((hop, index) => hop !== route.hopDeviceIds[index])
      ) {
        traceHopOk = false;
      }
      const sourceAnchor = deviceAnchor(model, source);
      const targetAnchor = deviceAnchor(model, target);
      if (
        trace.points.length < 2 || !sourceAnchor || !targetAnchor ||
        dist(trace.points[0], sourceAnchor) > 1e-9 ||
        dist(trace.points[trace.points.length - 1], targetAnchor) > 1e-9
      ) {
        tracePointsOk = false;
      }
      let cursor = 0;
      for (const hop of trace.hopDeviceIds) {
        const anchor = deviceAnchor(model, hop);
        if (!anchor) {
          tracePointsOk = false;
          break;
        }
        let foundIndex = -1;
        for (let i = cursor; i < trace.points.length; i += 1) {
          if (dist(trace.points[i], anchor) <= 1e-9) {
            foundIndex = i;
            break;
          }
        }
        if (foundIndex < 0) {
          tracePointsOk = false;
          break;
        }
        cursor = foundIndex;
      }
      for (let i = 0; i < trace.points.length; i += 1) {
        const point = trace.points[i];
        if (![point.x, point.y, point.z].every(Number.isFinite)) tracePointsOk = false;
        if (i > 0 && dist(point, trace.points[i - 1]) < 1e-6) tracePointsOk = false;
      }
    }
    routeSummaries.push(`${event.id}: ${route.linkIds.length} links / ${route.hopDeviceIds.length} hops`);
  }
  check('every event source and target are distinct tower devices', endpointsOk);
  check('every declared route link exists in the tower model', linksFoundOk);
  check('every route traverses model links in declared source→target direction', directionOk);
  check('declared hop order matches the link chain and exists in the model', hopOrderOk);
  check('every link endpoint exactly matches deviceAnchorFor/deviceAnchor at each hop', anchorsOk);
  check('all route path anchors are finite, ordered and continuous', finiteOk && continuityOk);
  check('traceLinkRoute accepts every explicit event chain', traceOk, routeSummaries.join(' | '));
  check('traceLinkRoute hop order matches every declared hop list', traceHopOk);
  check('traceLinkRoute points start/end on anchors, visit each hop in order, and stay continuous', tracePointsOk);
}

// Coverage: same-floor, long multi-floor, and another cross-floor event, using the shared riser
{
  const levelOf = (deviceId: string): number => findDevice(model, deviceId)?.floor.level ?? -1;
  let sameFloorCount = 0;
  let longMultiFloorCount = 0;
  let otherCrossFloorCount = 0;
  let longestEvent: BuildingEvidenceEvent | null = null;
  let longestSpan = 0;

  for (const event of events) {
    const route = event.route;
    if (!route) continue;
    const levels = route.hopDeviceIds.map(levelOf);
    const distinctLevels = new Set(levels);
    const floorSpan = Math.max(...levels) - Math.min(...levels);
    if (distinctLevels.size === 1) sameFloorCount += 1;
    const trace = traceLinkRoute(model, route.linkIds, event.sourceDeviceId ?? '', event.targetDeviceId ?? '');
    const ys = trace.points.map((point) => point.y);
    const heightSpan = ys.length > 0 ? Math.max(...ys) - Math.min(...ys) : 0;
    if (floorSpan >= 6 && heightSpan >= 6 * model.bounds.floorSpacing - 1e-6) longMultiFloorCount += 1;
    if (floorSpan >= 1 && floorSpan < 6) otherCrossFloorCount += 1;
    if (heightSpan > longestSpan) {
      longestSpan = heightSpan;
      longestEvent = event;
    }
  }
  check('catalog includes at least one same-floor event', sameFloorCount >= 1);
  check(
    'catalog includes a multi-floor event spanning notable height',
    longMultiFloorCount >= 1 && longestSpan >= 6 * model.bounds.floorSpacing,
    `longest height span ${longestSpan.toFixed(2)} m`,
  );
  check('catalog includes another cross-floor event distinct from the long span', otherCrossFloorCount >= 1);

  const longRoute = longestEvent?.route;
  if (longestEvent && longRoute) {
    const idfHops = longRoute.hopDeviceIds.filter((deviceId) => /-idf-\d+$/.test(deviceId));
    check(
      'longest multi-floor event descends through L39..L19 IDFs in order',
      longestEvent.id === `${TOWER_ID_PREFIX}event-l39-strategy-to-l19-riser` &&
        idfHops.length === 21 &&
        idfHops.every((deviceId, index) => deviceId === `${TOWER_ID_PREFIX}dev-idf-${39 - index}`),
      idfHops.join(' → '),
    );
    const trace = traceLinkRoute(model, longRoute.linkIds, longestEvent.sourceDeviceId ?? '', longestEvent.targetDeviceId ?? '');
    const riserPoints = trace.points.filter(
      (point) => Math.abs(point.x - model.riser.x) <= 1e-6 && Math.abs(point.z - model.riser.z) <= 1e-6,
    );
    const riserYs = riserPoints.map((point) => point.y);
    check(
      'long upper-tower route stays on the shared vertical riser axis across all floor anchors',
      trace.ok && riserPoints.length >= 21 &&
        Math.max(...riserYs) - Math.min(...riserYs) >= 20 * model.bounds.floorSpacing - 1e-6,
    );
  }

  // Existing L9→L0 fixture keeps its exact canonical chain while L39/L19 fixtures cover the upper tower.
  const l9Event = events.find((event) => event.id === `${TOWER_ID_PREFIX}event-server-to-ground-riser`);
  check(
    'L9 equipment-room to L0 riser fixture keeps its ten-link canonical chain',
    Boolean(
      l9Event?.route &&
        l9Event.route.linkIds.length === 10 &&
        l9Event.route.hopDeviceIds.length === 11 &&
        l9Event.route.hopDeviceIds[0] === `${TOWER_ID_PREFIX}dev-l9-file-server` &&
        l9Event.route.hopDeviceIds[10] === `${TOWER_ID_PREFIX}dev-idf-0`,
    ),
  );
  const l19Event = events.find((event) => event.id === `${TOWER_ID_PREFIX}event-l19-lab-display-to-idf`);
  check(
    'L19 floor-local fixture resolves on L19 with one depicted cable',
    Boolean(
      l19Event?.route &&
        findDevice(model, l19Event.sourceDeviceId ?? '')?.floor.level === 19 &&
        l19Event.targetDeviceId === `${TOWER_ID_PREFIX}dev-idf-19` &&
        l19Event.route.linkIds.length === 1 &&
        traceLinkRoute(model, l19Event.route.linkIds, l19Event.sourceDeviceId ?? '', l19Event.targetDeviceId ?? '').ok,
    ),
  );
}

// Explicit chains only: no route without a declared chain, no fallback inference
{
  const base = events.find((e) => (e.route?.linkIds.length ?? 0) >= 2) ?? events[0];
  const source = base.sourceDeviceId ?? '';
  const target = base.targetDeviceId ?? '';
  const route = base.route;
  check('rejection fixture has an explicit multi-link chain', Boolean(route && route.linkIds.length >= 2));
  if (route) {
    const empty = traceLinkRoute(model, [], source, target);
    check('empty explicit chain is rejected', !empty.ok && empty.points.length === 0);
    const omitted = traceLinkRoute(model, route.linkIds.slice(1), source, target);
    check('omitting a link from the declared chain is rejected', !omitted.ok && omitted.points.length === 0);
    const reversed = traceLinkRoute(model, [...route.linkIds].reverse(), source, target);
    check('reversing declared link order is rejected', !reversed.ok && reversed.points.length === 0);
    const wrongTarget = traceLinkRoute(model, route.linkIds, source, `${TOWER_ID_PREFIX}dev-idf-9`);
    check('wrong target for a declared chain is rejected', !wrongTarget.ok && wrongTarget.points.length === 0);
    const routeLess = { ...base, route: undefined } as unknown as BuildingEvidenceEvent;
    const routeLessChain = routeLess.route?.linkIds ?? [];
    check('route without declared chain metadata has no traceable path', routeLessChain.length === 0 && !traceLinkRoute(model, routeLessChain, source, target).ok);

    const copy = JSON.parse(JSON.stringify(model)) as BuildingModel;
    const middleIndex = Math.floor(route.linkIds.length / 2);
    const removedIndex = copy.links.findIndex((link) => link.id === route.linkIds[middleIndex]);
    if (removedIndex >= 0) (copy.links as unknown[]).splice(removedIndex, 1);
    const broken = traceLinkRoute(copy, route.linkIds, source, target);
    check('removing a declared link from the model fails instead of inferring a route', removedIndex >= 0 && !broken.ok && broken.points.length === 0);
  }
}

if (failures > 0) throw new Error(`${failures} tower evidence test(s) failed`);
console.log('all tower evidence checks passed');
