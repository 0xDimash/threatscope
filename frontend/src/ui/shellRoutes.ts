/**
 * Shell route parsing and navigation metadata. Pure (no DOM), so the rules are covered by
 * `shellRoutes.test.ts` and shared by the router, header and workspace home.
 *
 * Routes:
 *   #/               workspace menu
 *   #/space/:id      room workspace (unchanged from the original app)
 *   #/city           fictional Northspar campus (static synthetic demo)
 *   #/building       standalone synthetic office demonstration
 *   #/building/aster/L0..L39  Aster Tower synthetic office, exact floor selected
 *   #/logs           local log import workspace
 *   #/ai             AI / skills / MCP workspace
 * Anything else is reported as `unknown` instead of silently showing the menu.
 *
 * Navigation labels, descriptions and titles are read through `t()` at access time so a shell
 * re-render picks up the active locale without rebuilding the router or touching room/page state.
 */
import { t } from '../i18n';
import type { MessageKey } from '../i18n';

/** Typed synthetic floor intent: only Aster Tower, only allowlisted L0-L39 levels. */
export interface BuildingFloorIntent {
  readonly variant: 'aster';
  readonly level: string;
}

export type ShellRoute =
  | { name: 'workspace' }
  | { name: 'space'; id: string }
  | { name: 'city' }
  | { name: 'building'; initialFloor?: BuildingFloorIntent }
  | { name: 'logs' }
  | { name: 'ai' }
  | { name: 'unknown'; path: string };

export type NavKey = 'workspace' | 'city' | 'building' | 'logs' | 'ai';

export interface NavItem {
  key: NavKey;
  label: string;
  href: string;
  description: string;
  tag?: string;
}

interface NavDefinition {
  key: NavKey;
  href: string;
  labelKey: MessageKey;
  descriptionKey: MessageKey;
  tagKey?: MessageKey;
}

const NAV_DEFINITIONS: readonly NavDefinition[] = [
  { key: 'workspace', href: '#/', labelKey: 'nav.workspace', descriptionKey: 'nav.workspaceDesc' },
  {
    key: 'city',
    href: '#/city',
    labelKey: 'nav.city',
    descriptionKey: 'nav.cityDesc',
    tagKey: 'nav.tagSynthetic',
  },
  {
    key: 'building',
    href: '#/building',
    labelKey: 'nav.building',
    descriptionKey: 'nav.buildingDesc',
    tagKey: 'nav.tagSynthetic',
  },
  { key: 'logs', href: '#/logs', labelKey: 'nav.logs', descriptionKey: 'nav.logsDesc' },
  { key: 'ai', href: '#/ai', labelKey: 'nav.ai', descriptionKey: 'nav.aiDesc' },
];

/** Localized navigation items; getters resolve the active locale on each render/access. */
export const NAV_ITEMS: readonly NavItem[] = NAV_DEFINITIONS.map((definition) => ({
  key: definition.key,
  href: definition.href,
  get label(): string {
    return t(definition.labelKey);
  },
  get description(): string {
    return t(definition.descriptionKey);
  },
  get tag(): string | undefined {
    return definition.tagKey ? t(definition.tagKey) : undefined;
  },
}));

const SPACE_HASH = /^#\/space\/([\w-]+)$/;
const BUILDING_FLOOR_HASH = /^\/building\/aster\/L(0|[1-9]|[1-3][0-9])$/;

export function parseRoute(hash: string): ShellRoute {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (raw === '' || raw === '/') return { name: 'workspace' };
  const space = SPACE_HASH.exec(`#${raw}`);
  if (space) return { name: 'space', id: space[1] };
  if (raw === '/city' || raw === '/city/') return { name: 'city' };
  if (raw === '/building' || raw === '/building/') return { name: 'building' };
  const buildingFloor = BUILDING_FLOOR_HASH.exec(raw);
  if (buildingFloor) {
    return {
      name: 'building',
      initialFloor: { variant: 'aster', level: `L${buildingFloor[1]}` },
    };
  }
  if (raw === '/logs' || raw === '/logs/') return { name: 'logs' };
  if (raw === '/ai' || raw === '/ai/') return { name: 'ai' };
  return { name: 'unknown', path: raw };
}

/** Which primary navigation item is current. Rooms belong to the Workspace section. */
export function activeNav(route: ShellRoute): NavKey | null {
  switch (route.name) {
    case 'workspace':
    case 'space':
      return 'workspace';
    case 'city':
      return 'city';
    case 'building':
      return 'building';
    case 'logs':
      return 'logs';
    case 'ai':
      return 'ai';
    default:
      return null;
  }
}

/** Browser tab title for a route. A room keeps the existing "<space> · ThreatScope 3D" form. */
export function routeTitle(route: ShellRoute, spaceTitle?: string | null): string {
  switch (route.name) {
    case 'workspace':
      return t('route.workspaceTitle');
    case 'space':
      return t('route.spaceTitle', { name: spaceTitle || route.id });
    case 'city':
      return t('route.cityTitle');
    case 'building':
      return t('route.buildingTitle');
    case 'logs':
      return t('route.logsTitle');
    case 'ai':
      return t('route.aiTitle');
    default:
      return t('route.notFoundTitle');
  }
}

export interface RouteContext {
  /** Short uppercase tag shown before the page title. */
  kind: string;
  title: string;
  meta?: string;
  /** How the header status area reads data provenance. */
  provenance: 'connection' | 'synthetic' | 'local' | 'none';
}

/** Header context for a shell page (rooms build their own context from the space definition). */
export function pageContext(route: ShellRoute): RouteContext {
  switch (route.name) {
    case 'city':
      return {
        kind: t('context.kindSynthetic'),
        title: t('context.cityTitle'),
        meta: t('context.cityMeta'),
        provenance: 'synthetic',
      };
    case 'building':
      return {
        kind: t('context.kindSynthetic'),
        title: t('context.buildingTitle'),
        meta: t('context.buildingMeta'),
        provenance: 'synthetic',
      };
    case 'logs':
      return {
        kind: t('context.kindLogs'),
        title: t('context.logsTitle'),
        meta: t('context.logsMeta'),
        provenance: 'local',
      };
    case 'ai':
      return {
        kind: t('context.kindAi'),
        title: t('context.aiTitle'),
        meta: t('context.aiMeta'),
        provenance: 'local',
      };
    case 'workspace':
      return { kind: t('context.kindWorkspace'), title: t('context.kindWorkspace'), provenance: 'connection' };
    default:
      return { kind: t('context.kindNotFound'), title: t('context.notFoundTitle'), provenance: 'none' };
  }
}
