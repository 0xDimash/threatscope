/**
 * Typed guards for the optional worker modules the shell integrates:
 *   src/import/index.ts   -> mountLogImport(host, { getAssets? }) => cleanup
 *   src/ui/aiWorkspace.ts -> mountAiWorkspace(host) => cleanup
 *   src/ui/cityWorkspace.ts -> mountCityWorkspace(host) => cleanup
 *   src/scene/building.ts -> createBuildingScene(canvas, options) => BuildingScene
 *
 * The modules are discovered at build time with literal `import.meta.glob` calls in
 * `shellLoader.ts`. When a module is absent the shell shows an honest fallback page; when it is
 * present but exports something else, the guard returns null instead of calling into the void.
 */
import type { Asset } from '../types/contract';
import type { BuildingView } from './buildingData';

export type Cleanup = () => void;

export interface LogImportOptions {
  getAssets?: () => readonly Asset[];
}
export type LogImportMount = (host: HTMLElement, options?: LogImportOptions) => unknown;

export type AiWorkspaceMount = (host: HTMLElement) => unknown;

export type CityWorkspaceMount = (host: HTMLElement) => unknown;

export interface BuildingSceneOptions {
  bloom?: boolean;
  labels?: boolean;
  variant?: 'meridian' | 'tower';
  startFocusedFloor?: boolean;
  onViewChange?: (view: BuildingView) => void;
}

/** Only the members the shell calls; everything else on the worker scene stays untouched. */
export interface BuildingSceneLike {
  start?: () => void;
  stop?: () => void;
  dispose?: () => void;
  getView?: () => unknown;
  setView?: (view: BuildingView) => boolean;
  getModel?: () => unknown;
  pickTarget?: (clientX: number, clientY: number) => unknown;
  focusAsset?: (deviceId: string) => void;
  getDemoEvents?: () => unknown;
  showEvidence?: (event: unknown | null) => unknown;
  resize?: () => void;
}

export type BuildingSceneFactory = (canvas: HTMLCanvasElement, options: BuildingSceneOptions) => BuildingSceneLike;

function fnOf(module: unknown, name: string): ((...args: never[]) => unknown) | null {
  if (typeof module !== 'object' || module === null) return null;
  const candidate = (module as Record<string, unknown>)[name];
  return typeof candidate === 'function' ? (candidate as (...args: never[]) => unknown) : null;
}

export function guardLogImport(module: unknown): LogImportMount | null {
  return fnOf(module, 'mountLogImport') as LogImportMount | null;
}

export function guardAiWorkspace(module: unknown): AiWorkspaceMount | null {
  return fnOf(module, 'mountAiWorkspace') as AiWorkspaceMount | null;
}

export function guardCityWorkspace(module: unknown): CityWorkspaceMount | null {
  return fnOf(module, 'mountCityWorkspace') as CityWorkspaceMount | null;
}

export function guardBuildingFactory(module: unknown): BuildingSceneFactory | null {
  return fnOf(module, 'createBuildingScene') as BuildingSceneFactory | null;
}

/** Accept only the cleanup functions we can actually call. */
export function asCleanup(value: unknown): Cleanup {
  return typeof value === 'function' ? (value as Cleanup) : () => {};
}

export function asBuildingScene(value: unknown): BuildingSceneLike | null {
  if (typeof value !== 'object' || value === null) return null;
  const scene = value as BuildingSceneLike;
  // A usable scene exposes at least a view/model or a dispose path; otherwise treat it as absent.
  if (typeof scene.dispose !== 'function' && typeof scene.getModel !== 'function') return null;
  return scene;
}

export type ModuleLoad =
  | { status: 'missing' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; module: unknown };

export async function loadOptionalModule(
  loaders: Record<string, () => Promise<unknown>>,
  path: string,
): Promise<ModuleLoad> {
  const load = loaders[path];
  if (typeof load !== 'function') return { status: 'missing' };
  try {
    return { status: 'ready', module: await load() };
  } catch (error) {
    return { status: 'error', error };
  }
}

/** Plain-text reason for a failed optional module, without leaking stack traces into the page. */
export function moduleErrorText(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return 'The module could not be loaded.';
}
