/**
 * Pure copy and failure classification for route loading and recovery views.
 * No DOM access: the shell and optional pages render these strings, and `routeRecovery.test.ts`
 * keeps the user-facing wording concise and free of source paths or raw exception text.
 */

export type SceneFailure = 'webgl' | 'scene';
export type RoomRecoveryState =
  | 'room-load-error'
  | 'webgl-unavailable'
  | 'scene-start-error'
  | 'graphics-interrupted'
  | 'graphics-lost';
export type ModuleKind = 'logs' | 'ai';
export type ModuleFailure = 'missing' | 'load-error' | 'invalid' | 'mount-error';

export interface RecoveryCopy {
  eyebrow: string;
  title: string;
  body: string;
  note: string;
  source: string;
}

/** WebGL disabled/unsupported or a WebGL creation error is distinct from a generic scene failure. */
export function classifySceneFailure(error: unknown, webglAvailable: boolean): SceneFailure {
  if (!webglAvailable) return 'webgl';
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return /webgl/i.test(message) ? 'webgl' : 'scene';
}

export function roomLoadingCopy(spaceTitle: string): RecoveryCopy {
  const name = spaceTitle.trim() || 'room';
  return {
    eyebrow: 'Room · Loading',
    title: `Opening ${name}`,
    body: 'Loading the 3D room and its controls. The page opens on its own when it is ready.',
    note: 'You can leave at any time. Escape also returns to the workspace.',
    source: 'No room data was changed',
  };
}

export function roomRecoveryCopy(state: RoomRecoveryState): RecoveryCopy {
  switch (state) {
    case 'room-load-error':
      return {
        eyebrow: 'Room · Could not load',
        title: "Room couldn't load",
        body: "The room page didn't finish downloading, so the 3D view and controls couldn't open. Nothing was changed.",
        note: 'Check your connection to this app, then reload to try again.',
        source: 'No room data was changed',
      };
    case 'webgl-unavailable':
      return {
        eyebrow: 'Room · 3D rendering',
        title: '3D rendering unavailable',
        body: "This browser couldn't start WebGL, so the 3D room view can't be shown. The workspace, log import and AI tools still work.",
        note: 'Enable WebGL or hardware acceleration in this browser, then reload to try the room again.',
        source: 'No room data was changed',
      };
    case 'graphics-interrupted':
      return {
        eyebrow: 'Room · 3D rendering',
        title: '3D view interrupted',
        body: "The browser paused the room's 3D graphics, so the scene is hidden while it waits to come back. Any replay that was playing is paused; resume it after the view returns. Your room and route stay where they were.",
        note: 'If the view does not return on its own, reload the page or go back to the workspace. Nothing was changed.',
        source: 'No room data was changed',
      };
    case 'graphics-lost':
      return {
        eyebrow: 'Room · 3D rendering',
        title: '3D view stopped',
        body: "The browser lost the room's 3D graphics and did not restore them. The 3D view is hidden until this page reloads.",
        note: 'Reload to try the room again, or go back to the workspace. Nothing was changed.',
        source: 'No room data was changed',
      };
    default:
      return {
        eyebrow: 'Room · 3D rendering',
        title: "The 3D room couldn't start",
        body: "The room page loaded, but the 3D view couldn't start in this browser. Nothing was changed.",
        note: 'Reload to try again. If it keeps happening, the workspace, log import and AI tools still work.',
        source: 'No room data was changed',
      };
  }
}

export function moduleLoadingCopy(kind: ModuleKind): RecoveryCopy {
  if (kind === 'logs') {
    return {
      eyebrow: 'Logs · Local only',
      title: 'Loading log import',
      body: 'Loading the local log view. Nothing is read, uploaded or saved until you choose a file.',
      note: 'You can leave at any time. Escape also returns to the workspace.',
      source: 'Local only · no backend request · nothing uploaded',
    };
  }
  return {
    eyebrow: 'AI workspace · Local guide',
    title: 'Loading AI workspace',
    body: 'Loading the local guide. No backend or external AI service is contacted.',
    note: 'You can leave at any time. Escape also returns to the workspace.',
    source: 'Local guide only · no backend request · no external AI call',
  };
}

export function moduleRecoveryCopy(kind: ModuleKind, failure: ModuleFailure): RecoveryCopy {
  const logs = kind === 'logs';
  const localSource = logs
    ? 'Local only · no backend request · nothing uploaded'
    : 'Local guide only · no backend request · no external AI call';
  const nothingHappened = logs
    ? 'Nothing was read, uploaded, saved, or sent to a backend.'
    : 'No backend or external AI service was contacted.';

  if (failure === 'missing') {
    return logs
      ? {
          eyebrow: 'Logs · Not included',
          title: "Log import isn't included in this copy",
          body: `This copy of ThreatScope doesn't include the local log import view. ${nothingHappened}`,
          note: 'Asset matching uses only the inventory already loaded in this session. Open a Room first to load it.',
          source: localSource,
        }
      : {
          eyebrow: 'AI workspace · Not included',
          title: "AI workspace isn't included in this copy",
          body: `This copy of ThreatScope doesn't include the local AI guide. ${nothingHappened}`,
          note: 'The workspace, local log import and synthetic office are still available.',
          source: localSource,
        };
  }

  if (failure === 'load-error') {
    return logs
      ? {
          eyebrow: 'Logs · Download failed',
          title: "Log import couldn't load",
          body: `The Logs page didn't download. ${nothingHappened}`,
          note: 'Check your connection to this app, then reload to try again.',
          source: localSource,
        }
      : {
          eyebrow: 'AI workspace · Download failed',
          title: "AI workspace couldn't load",
          body: `The AI page didn't download. ${nothingHappened}`,
          note: 'Check your connection to this app, then reload to try again.',
          source: localSource,
        };
  }

  if (failure === 'invalid') {
    return logs
      ? {
          eyebrow: 'Logs · Could not start',
          title: "Log import couldn't start",
          body: `The Logs page loaded but couldn't start in this copy of ThreatScope. ${nothingHappened}`,
          note: 'Reload to try again. The rest of the workspace still works.',
          source: localSource,
        }
      : {
          eyebrow: 'AI workspace · Could not start',
          title: "AI workspace couldn't start",
          body: `The AI page loaded but couldn't start in this copy of ThreatScope. ${nothingHappened}`,
          note: 'Reload to try again. The rest of the workspace still works.',
          source: localSource,
        };
  }

  return logs
    ? {
        eyebrow: 'Logs · Could not open',
        title: "Log import couldn't open",
        body: `The Logs page loaded but stopped before opening. ${nothingHappened}`,
        note: 'Reload to try again. The rest of the workspace still works.',
        source: localSource,
      }
    : {
        eyebrow: 'AI workspace · Could not open',
        title: "AI workspace couldn't open",
        body: `The AI page loaded but stopped before opening. ${nothingHappened}`,
        note: 'Reload to try again. The rest of the workspace still works.',
        source: localSource,
      };
}
