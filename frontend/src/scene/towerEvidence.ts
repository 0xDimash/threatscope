/**
 * Predefined synthetic demo events for the fictional Aster Tower high-rise model.
 *
 * Every record is a simulated fixture with an explicit cable chain in source→target order.
 * Nothing here is observed telemetry, proof of causation, or a real network route. The
 * existing evidence resolver gains a trusted catalog parameter at renderer integration;
 * until then these events are validated directly with `traceLinkRoute(TOWER_MODEL, ...)`.
 */
import type { BuildingEvidenceEvent } from './buildingEvidence';
import { TOWER_ID_PREFIX } from './towerModel';

const link = (suffix: string): string => `${TOWER_ID_PREFIX}link-${suffix}`;
const dev = (suffix: string): string => `${TOWER_ID_PREFIX}dev-${suffix}`;
const eventId = (suffix: string): string => `${TOWER_ID_PREFIX}event-${suffix}`;
const routeId = (suffix: string): string => `${TOWER_ID_PREFIX}route-${suffix}`;

const RAW_TOWER_DEMO_EVENTS: BuildingEvidenceEvent[] = [
  {
    id: eventId('reception-to-idf'),
    title: 'Synthetic demo · L0 reception terminal to riser switch',
    source: 'demo',
    sourceDeviceId: dev('l0-reception-ws'),
    targetDeviceId: dev('idf-0'),
    summary:
      'Simulated fixture: the ground-floor reception terminal is illustrated along one depicted cable to the L0 riser switch. Illustrative path only — not observed telemetry and not proof of causation.',
    severity: 'low',
    route: {
      routeId: routeId('reception-to-idf'),
      linkIds: [link('l0-reception-ws-to-idf-0')],
      hopDeviceIds: [dev('l0-reception-ws'), dev('idf-0')],
    },
  },
  {
    id: eventId('server-to-ground-riser'),
    title: 'Synthetic demo · L9 server through riser to L0 switch',
    source: 'demo',
    sourceDeviceId: dev('l9-file-server'),
    targetDeviceId: dev('idf-0'),
    summary:
      'Simulated fixture: the L9 equipment-room file server is illustrated descending the service riser through every intermediate floor switch to the L0 riser switch. Illustrative path only — not observed telemetry and not proof of causation.',
    severity: 'high',
    route: {
      routeId: routeId('server-to-ground-riser'),
      linkIds: [
        link('l9-file-server-to-idf-9'),
        link('idf-9-to-idf-8'),
        link('idf-8-to-idf-7'),
        link('idf-7-to-idf-6'),
        link('idf-6-to-idf-5'),
        link('idf-5-to-idf-4'),
        link('idf-4-to-idf-3'),
        link('idf-3-to-idf-2'),
        link('idf-2-to-idf-1'),
        link('idf-1-to-idf-0'),
      ],
      hopDeviceIds: [
        dev('l9-file-server'),
        dev('idf-9'),
        dev('idf-8'),
        dev('idf-7'),
        dev('idf-6'),
        dev('idf-5'),
        dev('idf-4'),
        dev('idf-3'),
        dev('idf-2'),
        dev('idf-1'),
        dev('idf-0'),
      ],
    },
  },
  {
    id: eventId('research-to-l3-riser'),
    title: 'Synthetic demo · L5 research workstation to L3 switch',
    source: 'demo',
    sourceDeviceId: dev('l5-research-ws'),
    targetDeviceId: dev('idf-3'),
    summary:
      'Simulated fixture: the L5 research-lab workstation is illustrated along its floor cable and two riser segments to the L3 riser switch. Illustrative path only — not observed telemetry and not proof of causation.',
    severity: 'medium',
    route: {
      routeId: routeId('research-to-l3-riser'),
      linkIds: [
        link('l5-research-ws-to-idf-5'),
        link('idf-5-to-idf-4'),
        link('idf-4-to-idf-3'),
      ],
      hopDeviceIds: [dev('l5-research-ws'), dev('idf-5'), dev('idf-4'), dev('idf-3')],
    },
  },
  {
    id: eventId('core-router-uplink'),
    title: 'Synthetic demo · L9 core router to riser switch',
    source: 'demo',
    sourceDeviceId: dev('l9-core-router'),
    targetDeviceId: dev('idf-9'),
    summary:
      'Simulated fixture: the L9 equipment-room core router is illustrated along its equipment-room cable to the core switch and L9 riser switch. Illustrative path only — not observed telemetry and not proof of causation.',
    severity: 'critical',
    route: {
      routeId: routeId('core-router-uplink'),
      linkIds: [link('l9-core-router-to-core-switch'), link('l9-core-switch-to-idf-9')],
      hopDeviceIds: [dev('l9-core-router'), dev('l9-core-switch'), dev('idf-9')],
    },
  },
  {
    id: eventId('l39-strategy-to-l19-riser'),
    title: 'Synthetic demo · L39 strategy workstation to L19 riser switch',
    source: 'demo',
    sourceDeviceId: dev('l39-strategy-ws'),
    targetDeviceId: dev('idf-19'),
    summary:
      'Simulated fixture: the L39 strategy-studio workstation is illustrated along its floor cable and twenty descending service-riser segments to the L19 riser switch. Illustrative path only — not observed telemetry and not proof of causation.',
    severity: 'medium',
    route: {
      routeId: routeId('l39-strategy-to-l19-riser'),
      linkIds: [
        link('l39-strategy-ws-to-idf-39'),
        ...Array.from({ length: 20 }, (_, index) => {
          const level = 39 - index;
          return link(`idf-${level}-to-idf-${level - 1}`);
        }),
      ],
      hopDeviceIds: [
        dev('l39-strategy-ws'),
        ...Array.from({ length: 21 }, (_, index) => dev(`idf-${39 - index}`)),
      ],
    },
  },
  {
    id: eventId('l19-lab-display-to-idf'),
    title: 'Synthetic demo · L19 lab review display to riser switch',
    source: 'demo',
    sourceDeviceId: dev('l19-se-display'),
    targetDeviceId: dev('idf-19'),
    summary:
      'Simulated fixture: the L19 lab review room display is illustrated along its single floor cable to the L19 riser switch. Illustrative path only — not observed telemetry and not proof of causation.',
    severity: 'low',
    route: {
      routeId: routeId('l19-lab-display-to-idf'),
      linkIds: [link('l19-se-display-to-idf-19')],
      hopDeviceIds: [dev('l19-se-display'), dev('idf-19')],
    },
  },
];

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

/** The predefined synthetic demo catalog for Aster Tower. */
export const TOWER_DEMO_EVENTS: readonly BuildingEvidenceEvent[] = deepFreeze(RAW_TOWER_DEMO_EVENTS);
