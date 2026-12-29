/**
 * Tests for the static building variant/profile resolver and its per-model evidence catalogs.
 * Run from `frontend/`: npm test -- buildingProfile
 */
import { resolveBuildingProfile, resolveInitialView } from './building';
import { BUILDING_MODEL } from './buildingModel';
import { DEMO_BUILDING_EVENTS, resolveEvidence, type BuildingEvidenceEvent } from './buildingEvidence';
import { TOWER_MODEL } from './towerModel';
import { TOWER_DEMO_EVENTS } from './towerEvidence';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

// Default / Meridian: no variant keeps the existing three-floor cutaway overview.
{
  const profile = resolveBuildingProfile(undefined, true);
  check(
    'default profile is Meridian cutaway with its own catalog',
    profile.model === BUILDING_MODEL &&
      profile.demoEvents === DEMO_BUILDING_EVENTS &&
      profile.overviewStyle === 'cutaway' &&
      profile.initialView === undefined,
  );
  check('Meridian profile ignores tower focus flag and starts at overview', resolveInitialView(profile.model, profile.initialView).kind === 'building');
  const meridian = resolveBuildingProfile('meridian', true);
  check('explicit meridian profile matches default behavior', meridian.model === BUILDING_MODEL && meridian.demoEvents === DEMO_BUILDING_EVENTS && meridian.overviewStyle === 'cutaway' && meridian.initialView === undefined);
  check('meridian model still has three fictional floors', BUILDING_MODEL.floors.length === 3 && /fictional/i.test(BUILDING_MODEL.note));
}

// Tower: static Aster Tower model + own demo catalog; overview or L0 focused start.
{
  const overview = resolveBuildingProfile('tower', false);
  check(
    'tower profile uses static Aster Tower model, catalog and tower overview',
    overview.model === TOWER_MODEL &&
      overview.demoEvents === TOWER_DEMO_EVENTS &&
      overview.overviewStyle === 'tower' &&
      TOWER_MODEL.floors.length === 10 &&
      /fictional/i.test(TOWER_MODEL.note),
  );
  check('tower overview default starts on whole-building view', resolveInitialView(overview.model, overview.initialView).kind === 'building');

  const focused = resolveBuildingProfile('tower', true);
  const initial = resolveInitialView(focused.model, focused.initialView);
  check(
    'tower focused start is the valid L0 ground floor',
    initial.kind === 'floor' && initial.floorId === TOWER_MODEL.floors[0].id && focused.model.floors[0].shortName === 'L0',
  );
  check('tower focused initial view remains deterministic', JSON.stringify(resolveInitialView(focused.model, focused.initialView)) === JSON.stringify(initial));
  check('tower catalog has four frozen synthetic fixtures', overview.demoEvents.length === 4 && Object.isFrozen(overview.demoEvents) && overview.demoEvents.every((event) => Object.isFrozen(event) && event.source === 'demo' && event.id.startsWith('demo-building-tower-')));
}

// Unknown/imported variants never select arbitrary data; the static Meridian profile is the fallback.
{
  const unknown = resolveBuildingProfile('imported-custom' as unknown as undefined, true);
  check('unknown variant falls back to static Meridian model/catalog', unknown.model === BUILDING_MODEL && unknown.demoEvents === DEMO_BUILDING_EVENTS && unknown.overviewStyle === 'cutaway' && unknown.initialView === undefined);
}

// Evidence stays model-local: selected routes show only against their own trusted catalog.
{
  const towerEvent = TOWER_DEMO_EVENTS[1];
  const shown = resolveEvidence(towerEvent, TOWER_MODEL, TOWER_DEMO_EVENTS);
  check(
    'tower catalog route resolves on the tower model with explicit hop order',
    shown.result.status === 'shown' &&
      shown.hopDeviceIds?.join('>') === towerEvent.route?.hopDeviceIds.join('>') &&
      (shown.points?.length ?? 0) >= 2 &&
      shown.severity === 'high',
  );
  check('tower catalog does not resolve on the Meridian model', resolveEvidence(towerEvent, BUILDING_MODEL, TOWER_DEMO_EVENTS).result.status === 'unmapped');
  check('tower catalog does not resolve Meridian events', resolveEvidence(DEMO_BUILDING_EVENTS[0], TOWER_MODEL, TOWER_DEMO_EVENTS).result.status === 'unmapped');
  check('Meridian catalog does not resolve tower events', resolveEvidence(towerEvent, TOWER_MODEL, DEMO_BUILDING_EVENTS).result.status === 'unmapped');

  const imported: BuildingEvidenceEvent = { ...towerEvent, source: 'imported' };
  check('imported tower-shaped evidence is rejected with no path', resolveEvidence(imported, TOWER_MODEL, TOWER_DEMO_EVENTS).result.status === 'unmapped' && resolveEvidence(imported, TOWER_MODEL, TOWER_DEMO_EVENTS).points === undefined);

  const forged: BuildingEvidenceEvent = { ...towerEvent, targetDeviceId: TOWER_MODEL.floors[0].rooms[0].devices[0].id };
  check('forged tower evidence endpoints are rejected', resolveEvidence(forged, TOWER_MODEL, TOWER_DEMO_EVENTS).result.status === 'unmapped');

  const missingRoute: BuildingEvidenceEvent = { ...towerEvent, route: undefined };
  check('tower catalog entry without explicit route metadata is rejected (no inference)', resolveEvidence(towerEvent, TOWER_MODEL, [missingRoute]).result.status === 'unmapped');
  const forgedRequestRoute: BuildingEvidenceEvent = {
    ...towerEvent,
    route: { ...towerEvent.route!, routeId: 'demo-building-tower-route-forged', linkIds: [towerEvent.route!.linkIds[0]], hopDeviceIds: towerEvent.route!.hopDeviceIds.slice(0, 2) },
  };
  const canonical = resolveEvidence(forgedRequestRoute, TOWER_MODEL, TOWER_DEMO_EVENTS);
  check(
    'caller-supplied forged route metadata never changes canonical geometry',
    canonical.result.status === 'shown' &&
      canonical.routeId === towerEvent.route?.routeId &&
      canonical.hopDeviceIds?.join('>') === towerEvent.route?.hopDeviceIds.join('>'),
  );
  check('clear still clears with the tower catalog', resolveEvidence(null, TOWER_MODEL, TOWER_DEMO_EVENTS).result.status === 'clear');
}

if (failures > 0) throw new Error(`${failures} building profile test(s) failed`);
console.log('all building profile checks passed');
