/**
 * Workspace and document-tool appearance: Light / Dark / System, stored only in this browser.
 * Resolved to a single `data-workspace-appearance` attribute on <html>; CSS scopes it to the
 * workspace, Logs and AI content so Room/City/Building scenes, the shell rail and modals keep their look.
 */
export type WorkspaceAppearance = 'light' | 'dark' | 'system';
export type ResolvedWorkspaceAppearance = 'light' | 'dark';

export const WORKSPACE_APPEARANCE_STORAGE_KEY = 'ts.settings.workspaceAppearance';
export const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';
export const DEFAULT_WORKSPACE_APPEARANCE: WorkspaceAppearance = 'light';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface DocumentLike {
  documentElement?: { dataset?: Record<string, string> } | null;
}

interface MediaQueryListLike {
  matches: boolean;
  addEventListener?(type: 'change', listener: (event: { matches: boolean }) => void): void;
  removeEventListener?(type: 'change', listener: (event: { matches: boolean }) => void): void;
}

export interface AppearanceDeps {
  storage?: StorageLike | null;
  document?: DocumentLike | null;
  matchMedia?: ((query: string) => MediaQueryListLike) | null;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

function defaultDocument(): DocumentLike | null {
  return (globalThis as { document?: DocumentLike | null }).document ?? null;
}

function defaultMatchMedia(): ((query: string) => MediaQueryListLike) | null {
  const scope = globalThis as { matchMedia?: (query: string) => MediaQueryListLike };
  return typeof scope.matchMedia === 'function' ? scope.matchMedia.bind(globalThis) : null;
}

function resolveDeps(deps: AppearanceDeps = {}): {
  storage: StorageLike | null;
  document: DocumentLike | null;
  matchMedia: ((query: string) => MediaQueryListLike) | null;
} {
  return {
    storage: deps.storage !== undefined ? deps.storage : defaultStorage(),
    document: deps.document !== undefined ? deps.document : defaultDocument(),
    matchMedia: deps.matchMedia !== undefined ? deps.matchMedia : defaultMatchMedia(),
  };
}

export function isWorkspaceAppearance(value: unknown): value is WorkspaceAppearance {
  return value === 'light' || value === 'dark' || value === 'system';
}

/** Unknown, missing or corrupt values fall back to the reference-light default. */
export function normalizeWorkspaceAppearance(value: unknown): WorkspaceAppearance {
  return isWorkspaceAppearance(value) ? value : DEFAULT_WORKSPACE_APPEARANCE;
}

export function readWorkspaceAppearance(storage: StorageLike | null = defaultStorage()): WorkspaceAppearance {
  if (!storage) return DEFAULT_WORKSPACE_APPEARANCE;
  try {
    return normalizeWorkspaceAppearance(storage.getItem(WORKSPACE_APPEARANCE_STORAGE_KEY));
  } catch {
    return DEFAULT_WORKSPACE_APPEARANCE;
  }
}

export function writeWorkspaceAppearance(
  value: WorkspaceAppearance,
  storage: StorageLike | null = defaultStorage(),
): void {
  if (!storage || !isWorkspaceAppearance(value)) return;
  try {
    storage.setItem(WORKSPACE_APPEARANCE_STORAGE_KEY, value);
  } catch {
    /* storage may be disabled, private or full: keep the in-memory choice for this session */
  }
}

export function resolveWorkspaceAppearance(
  preference: WorkspaceAppearance,
  systemDark: boolean,
): ResolvedWorkspaceAppearance {
  if (preference === 'system') return systemDark ? 'dark' : 'light';
  return preference === 'dark' ? 'dark' : 'light';
}

let preference: WorkspaceAppearance = DEFAULT_WORKSPACE_APPEARANCE;
let bound: { document: DocumentLike | null; matchMedia: ((query: string) => MediaQueryListLike) | null } = {
  document: null,
  matchMedia: null,
};
let boundMedia: MediaQueryListLike | null = null;
let systemListener: ((event: { matches: boolean }) => void) | null = null;

function paint(): ResolvedWorkspaceAppearance {
  const systemDark = Boolean(bound.matchMedia?.(DARK_SCHEME_QUERY)?.matches);
  const resolved = resolveWorkspaceAppearance(preference, systemDark);
  const dataset = bound.document?.documentElement?.dataset;
  if (dataset) dataset.workspaceAppearance = resolved;
  return resolved;
}

/** Apply the current choice immediately; repeated calls are idempotent and cause no layout change. */
export function applyWorkspaceAppearance(deps: AppearanceDeps = {}): ResolvedWorkspaceAppearance {
  const resolved = resolveDeps(deps);
  bound = { document: resolved.document, matchMedia: resolved.matchMedia };
  return paint();
}

/** Read the stored choice, paint it and follow OS changes while the choice is System. */
export function initWorkspaceAppearance(deps: AppearanceDeps = {}): WorkspaceAppearance {
  const resolved = resolveDeps(deps);
  bound = { document: resolved.document, matchMedia: resolved.matchMedia };
  preference = readWorkspaceAppearance(resolved.storage);
  paint();
  const media = bound.matchMedia?.(DARK_SCHEME_QUERY);
  if (media && media !== boundMedia && typeof media.addEventListener === 'function') {
    if (boundMedia && systemListener) boundMedia.removeEventListener?.('change', systemListener);
    boundMedia = media;
    systemListener = () => {
      if (preference === 'system') paint();
    };
    media.addEventListener('change', systemListener);
  }
  return preference;
}

export function getWorkspaceAppearance(): WorkspaceAppearance {
  return preference;
}

export function setWorkspaceAppearance(value: WorkspaceAppearance, storage?: StorageLike | null): WorkspaceAppearance {
  preference = normalizeWorkspaceAppearance(value);
  writeWorkspaceAppearance(preference, storage !== undefined ? storage : defaultStorage());
  paint();
  return preference;
}
