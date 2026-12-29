/**
 * Copy and failure classification for route loading and recovery views.
 * No DOM access: the shell and optional pages render these strings, and `routeRecovery.test.ts`
 * keeps the user-facing wording concise and free of source paths or raw exception text.
 * Copy is resolved through the active i18n locale on each call; modulePages subscribes so a
 * visible recovery/loading view updates in place on locale change without remounting any module.
 */
import { t } from '../i18n';

export type SceneFailure = 'webgl' | 'scene';
export type RoomRecoveryState =
  | 'room-load-error'
  | 'webgl-unavailable'
  | 'scene-start-error'
  | 'graphics-interrupted'
  | 'graphics-lost';
export type ModuleKind = 'logs' | 'ai' | 'city';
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
  const name = spaceTitle.trim() || t('status.roomFallbackName');
  return {
    eyebrow: t('status.roomLoadingEyebrow'),
    title: t('status.roomLoadingTitle', { name }),
    body: t('status.roomLoadingBody'),
    note: t('status.leaveAnytimeNote'),
    source: t('status.nothingChanged'),
  };
}

export function roomRecoveryCopy(state: RoomRecoveryState): RecoveryCopy {
  switch (state) {
    case 'room-load-error':
      return {
        eyebrow: t('status.roomLoadErrorEyebrow'),
        title: t('status.roomLoadErrorTitle'),
        body: t('status.roomLoadErrorBody'),
        note: t('status.checkConnection'),
        source: t('status.nothingChanged'),
      };
    case 'webgl-unavailable':
      return {
        eyebrow: t('status.roomRenderEyebrow'),
        title: t('status.webglUnavailableTitle'),
        body: t('status.webglUnavailableBody'),
        note: t('status.webglUnavailableNote'),
        source: t('status.nothingChanged'),
      };
    case 'graphics-interrupted':
      return {
        eyebrow: t('status.roomRenderEyebrow'),
        title: t('status.graphicsInterruptedTitle'),
        body: t('status.graphicsInterruptedBody'),
        note: t('status.graphicsInterruptedNote'),
        source: t('status.nothingChanged'),
      };
    case 'graphics-lost':
      return {
        eyebrow: t('status.roomRenderEyebrow'),
        title: t('status.graphicsLostTitle'),
        body: t('status.graphicsLostBody'),
        note: t('status.graphicsLostNote'),
        source: t('status.nothingChanged'),
      };
    default:
      return {
        eyebrow: t('status.roomRenderEyebrow'),
        title: t('status.sceneStartErrorTitle'),
        body: t('status.sceneStartErrorBody'),
        note: t('status.sceneStartErrorNote'),
        source: t('status.nothingChanged'),
      };
  }
}

export function moduleLoadingCopy(kind: ModuleKind): RecoveryCopy {
  if (kind === 'city') {
    return {
      eyebrow: t('status.cityLoadingEyebrow'),
      title: t('status.cityLoadingTitle'),
      body: t('status.cityLoadingBody'),
      note: t('status.leaveAnytimeNote'),
      source: t('status.citySource'),
    };
  }
  if (kind === 'logs') {
    return {
      eyebrow: t('status.logsLoadingEyebrow'),
      title: t('logs.loading'),
      body: t('status.logsLoadingBody'),
      note: t('status.leaveAnytimeNote'),
      source: t('status.localSource'),
    };
  }
  return {
    eyebrow: t('status.aiLoadingEyebrow'),
    title: t('ai.loading'),
    body: t('status.aiLoadingBody'),
    note: t('status.leaveAnytimeNote'),
    source: t('ai.sourceLabel'),
  };
}

function cityModuleRecoveryCopy(failure: ModuleFailure): RecoveryCopy {
  const source = t('status.citySource');
  if (failure === 'missing') {
    return {
      eyebrow: t('status.moduleMissingCityEyebrow'),
      title: t('status.moduleMissingCityTitle'),
      body: t('status.moduleMissingCityBody'),
      note: t('status.moduleMissingCityNote'),
      source,
    };
  }
  if (failure === 'load-error') {
    return {
      eyebrow: t('status.moduleFailedCityEyebrow'),
      title: t('status.moduleFailedCityTitle'),
      body: t('status.moduleFailedCityBody'),
      note: t('status.checkConnection'),
      source,
    };
  }
  if (failure === 'invalid') {
    return {
      eyebrow: t('status.moduleInvalidCityEyebrow'),
      title: t('status.moduleInvalidCityTitle'),
      body: t('status.moduleInvalidCityBody'),
      note: t('status.moduleReloadNote'),
      source,
    };
  }
  return {
    eyebrow: t('status.moduleOpenCityEyebrow'),
    title: t('status.moduleOpenCityTitle'),
    body: t('status.moduleOpenCityBody'),
    note: t('status.moduleReloadNote'),
    source,
  };
}

export function moduleRecoveryCopy(kind: ModuleKind, failure: ModuleFailure): RecoveryCopy {
  if (kind === 'city') return cityModuleRecoveryCopy(failure);
  const logs = kind === 'logs';
  const localSource = logs ? t('status.localSource') : t('ai.sourceLabel');

  if (failure === 'missing') {
    return logs
      ? {
          eyebrow: t('status.moduleMissingLogsEyebrow'),
          title: t('status.moduleMissingLogsTitle'),
          body: t('status.moduleMissingLogsBody'),
          note: t('status.moduleMissingLogsNote'),
          source: localSource,
        }
      : {
          eyebrow: t('status.moduleMissingAiEyebrow'),
          title: t('ai.notIncludedTitle'),
          body: t('status.moduleMissingAiBody'),
          note: t('status.moduleMissingAiNote'),
          source: localSource,
        };
  }

  if (failure === 'load-error') {
    return logs
      ? {
          eyebrow: t('status.moduleFailedLogsEyebrow'),
          title: t('status.moduleFailedLogsTitle'),
          body: t('status.moduleFailedLogsBody'),
          note: t('status.checkConnection'),
          source: localSource,
        }
      : {
          eyebrow: t('status.moduleFailedAiEyebrow'),
          title: t('ai.failedTitle'),
          body: t('status.moduleFailedAiBody'),
          note: t('status.checkConnection'),
          source: localSource,
        };
  }

  if (failure === 'invalid') {
    return logs
      ? {
          eyebrow: t('status.moduleInvalidLogsEyebrow'),
          title: t('status.moduleInvalidLogsTitle'),
          body: t('status.moduleInvalidLogsBody'),
          note: t('status.moduleReloadNote'),
          source: localSource,
        }
      : {
          eyebrow: t('status.moduleInvalidAiEyebrow'),
          title: t('status.moduleInvalidAiTitle'),
          body: t('status.moduleInvalidAiBody'),
          note: t('status.moduleReloadNote'),
          source: localSource,
        };
  }

  return logs
    ? {
        eyebrow: t('status.moduleOpenLogsEyebrow'),
        title: t('status.moduleOpenLogsTitle'),
        body: t('status.moduleOpenLogsBody'),
        note: t('status.moduleReloadNote'),
        source: localSource,
      }
    : {
        eyebrow: t('status.moduleOpenAiEyebrow'),
        title: t('status.moduleOpenAiTitle'),
        body: t('status.moduleOpenAiBody'),
        note: t('status.moduleReloadNote'),
        source: localSource,
      };
}
