/**
 * Shell route parsing and navigation metadata. Pure (no DOM), so the rules are covered by
 * `shellRoutes.test.ts` and shared by the router, header and workspace home.
 *
 * Routes:
 *   #/               workspace menu
 *   #/space/:id      room workspace (unchanged from the original app)
 *   #/building       standalone synthetic office demonstration
 *   #/logs           local log import workspace
 *   #/ai             AI / skills / MCP workspace
 * Anything else is reported as `unknown` instead of silently showing the menu.
 */
export type ShellRoute =
  | { name: 'workspace' }
  | { name: 'space'; id: string }
  | { name: 'building' }
  | { name: 'logs' }
  | { name: 'ai' }
  | { name: 'unknown'; path: string };

export type NavKey = 'workspace' | 'building' | 'logs' | 'ai';

export interface NavItem {
  key: NavKey;
  label: string;
  href: string;
  description: string;
  tag?: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { key: 'workspace', label: 'Workspace', href: '#/', description: 'Rooms and saved layouts' },
  { key: 'building', label: 'Building', href: '#/building', description: 'Synthetic office demonstration', tag: 'Synthetic' },
  { key: 'logs', label: 'Logs', href: '#/logs', description: 'Local log preview and redacted counts' },
  { key: 'ai', label: 'AI', href: '#/ai', description: 'Guide to external skills and MCP setup' },
];

const SPACE_HASH = /^#\/space\/([\w-]+)$/;

export function parseRoute(hash: string): ShellRoute {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (raw === '' || raw === '/') return { name: 'workspace' };
  const space = SPACE_HASH.exec(`#${raw}`);
  if (space) return { name: 'space', id: space[1] };
  if (raw === '/building' || raw === '/building/') return { name: 'building' };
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
      return 'Workspace · ThreatScope 3D';
    case 'space':
      return `${spaceTitle || route.id} · ThreatScope 3D`;
    case 'building':
      return 'Office building (synthetic) · ThreatScope 3D';
    case 'logs':
      return 'Logs · ThreatScope 3D';
    case 'ai':
      return 'AI workspace · ThreatScope 3D';
    default:
      return 'Page not found · ThreatScope 3D';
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
    case 'building':
      return {
        kind: 'Synthetic demo',
        title: 'Office building',
        meta: 'Simulated fixtures · not live telemetry',
        provenance: 'synthetic',
      };
    case 'logs':
      return { kind: 'Logs', title: 'Log import', meta: 'Local preview · nothing sent', provenance: 'local' };
    case 'ai':
      return { kind: 'AI', title: 'AI workspace', meta: 'External skills & MCP setup guide', provenance: 'local' };
    case 'workspace':
      return { kind: 'Workspace', title: 'Workspace', provenance: 'connection' };
    default:
      return { kind: 'Not found', title: 'Page not found', provenance: 'none' };
  }
}
