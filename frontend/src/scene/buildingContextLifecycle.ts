/**
 * Pure state machine for a running building scene's WebGL context loss.
 *
 * active -> interrupted -> active (explicit restore, same canvas/scene)
 *                       -> terminal (bounded timeout, no automatic retry)
 * Any state -> disposed (route leave/model switch; late events and timers do nothing).
 *
 * No DOM or Three access here so the timeout/restore/dispose ordering can be unit-tested with
 * a mocked clock. Callbacks are only invoked for the transition that caused them.
 */

export type BuildingGraphicsPhase = 'active' | 'interrupted' | 'terminal' | 'disposed';

/** Matches the room's bounded graphics recovery wait (8 s); never retries automatically. */
export const BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS = 8_000;

export interface BuildingGraphicsSchedule {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface BuildingGraphicsLifecycleOptions {
  timeoutMs?: number;
  schedule?: BuildingGraphicsSchedule;
  onInterrupt: () => void;
  onResume: () => void;
  onTimeout: () => void;
}

export interface BuildingGraphicsLifecycle {
  readonly phase: BuildingGraphicsPhase;
  /** Returns true only when active -> interrupted started a bounded wait. */
  interrupt(): boolean;
  /** Returns true only when interrupted -> active resumed the same scene. */
  restore(): boolean;
  /** Idempotent: clears any pending timer and ignores all later events. */
  dispose(): boolean;
}

const DEFAULT_SCHEDULE: BuildingGraphicsSchedule = {
  setTimeout(callback, ms) {
    return globalThis.setTimeout(callback, ms);
  },
  clearTimeout(handle) {
    globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

export function createBuildingGraphicsLifecycle(options: BuildingGraphicsLifecycleOptions): BuildingGraphicsLifecycle {
  const schedule = options.schedule ?? DEFAULT_SCHEDULE;
  const rawTimeout = Number(options.timeoutMs ?? BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(rawTimeout) && rawTimeout > 0 ? rawTimeout : BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS;
  let currentPhase: BuildingGraphicsPhase = 'active';
  let timer: unknown = null;
  let timerActive = false;

  function clearTimer(): void {
    if (!timerActive) return;
    timerActive = false;
    const handle = timer;
    timer = null;
    schedule.clearTimeout(handle);
  }

  return {
    get phase() {
      return currentPhase;
    },
    interrupt(): boolean {
      if (currentPhase !== 'active') return false;
      currentPhase = 'interrupted';
      timer = schedule.setTimeout(() => {
        if (currentPhase !== 'interrupted') return;
        timerActive = false;
        timer = null;
        currentPhase = 'terminal';
        options.onTimeout();
      }, timeoutMs);
      timerActive = true;
      options.onInterrupt();
      return currentPhase === 'interrupted';
    },
    restore(): boolean {
      if (currentPhase !== 'interrupted') return false;
      clearTimer();
      currentPhase = 'active';
      options.onResume();
      return true;
    },
    dispose(): boolean {
      if (currentPhase === 'disposed') return false;
      clearTimer();
      currentPhase = 'disposed';
      return true;
    },
  };
}
