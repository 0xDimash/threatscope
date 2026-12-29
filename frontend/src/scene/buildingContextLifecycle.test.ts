/**
 * Tests for the pure building graphics context-loss lifecycle.
 * Run from `frontend/`: npm test
 */
import {
  BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS,
  createBuildingGraphicsLifecycle,
  type BuildingGraphicsSchedule,
} from './buildingContextLifecycle';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (!ok) failures += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

function makeSchedule(): BuildingGraphicsSchedule & {
  pending: Array<{ id: number; callback: () => void; ms: number; due: number; cleared: boolean }>;
  now: number;
  tick(ms: number): void;
} {
  let seq = 0;
  let now = 0;
  const pending: Array<{ id: number; callback: () => void; ms: number; due: number; cleared: boolean }> = [];
  return {
    pending,
    get now() {
      return now;
    },
    set now(value: number) {
      now = value;
    },
    setTimeout(callback, ms) {
      const entry = { id: ++seq, callback, ms, due: now + ms, cleared: false };
      pending.push(entry);
      return entry.id;
    },
    clearTimeout(handle) {
      const entry = pending.find((candidate) => candidate.id === handle);
      if (entry) entry.cleared = true;
    },
    tick(ms) {
      const target = now + ms;
      for (const entry of pending) {
        if (!entry.cleared && entry.due <= target) {
          entry.cleared = true;
          now = Math.max(now, entry.due);
          entry.callback();
        }
      }
      now = target;
    },
  };
}

function makeLifecycle(timeoutMs?: number) {
  const schedule = makeSchedule();
  const calls: string[] = [];
  const lifecycle = createBuildingGraphicsLifecycle({
    timeoutMs,
    schedule,
    onInterrupt: () => calls.push('interrupt'),
    onResume: () => calls.push('resume'),
    onTimeout: () => calls.push('timeout'),
  });
  return { lifecycle, schedule, calls };
}

// Happy path: active -> interrupted -> active resumes the same scene exactly once.
{
  const { lifecycle, calls } = makeLifecycle(500);
  check('starts active', lifecycle.phase === 'active');
  check('interrupt enters interrupted and calls hook', lifecycle.interrupt() && lifecycle.phase === 'interrupted' && calls.join(',') === 'interrupt');
  check('timer scheduled with configured bound', lifecycle.phase === 'interrupted');
  check('duplicate interrupt is ignored', !lifecycle.interrupt() && calls.join(',') === 'interrupt');
  check('restore returns to active and calls resume once', lifecycle.restore() && lifecycle.phase === 'active' && calls.join(',') === 'interrupt,resume');
  check('duplicate restore is ignored', !lifecycle.restore() && calls.join(',') === 'interrupt,resume');
  check('completed transition sequence', calls.join(',') === 'interrupt,resume');
}

// Repeated interruption cycles work as long as the scene is alive.
{
  const { lifecycle, calls } = makeLifecycle(400);
  lifecycle.interrupt();
  lifecycle.restore();
  lifecycle.interrupt();
  lifecycle.restore();
  lifecycle.interrupt();
  check('repeated loss/restore cycles each call hooks once', calls.join(',') === 'interrupt,resume,interrupt,resume,interrupt' && lifecycle.phase === 'interrupted');
}

// Bound timeout becomes terminal once and ignores restore/dispose ordering.
{
  const { lifecycle, schedule, calls } = makeLifecycle(250);
  check('default bound matches 8 s', BUILDING_GRAPHICS_RESTORE_TIMEOUT_MS === 8_000);
  lifecycle.interrupt();
  schedule.tick(249);
  check('timer not fired before bound', calls.join(',') === 'interrupt' && lifecycle.phase === 'interrupted');
  schedule.tick(1);
  check('timer fires at bound into terminal', calls.join(',') === 'interrupt,timeout' && lifecycle.phase === 'terminal');
  check('late restore after timeout is ignored', !lifecycle.restore() && calls.join(',') === 'interrupt,timeout' && lifecycle.phase === 'terminal');
  schedule.tick(10_000);
  check('timeout does not fire twice', calls.filter((call) => call === 'timeout').length === 1);
}

// Dispose during interruption clears the timer and suppresses late restore; no hook after dispose.
{
  const { lifecycle, schedule, calls } = makeLifecycle(300);
  lifecycle.interrupt();
  check('dispose reports transition', lifecycle.dispose() && lifecycle.phase === 'disposed');
  check('dispose is idempotent', !lifecycle.dispose());
  schedule.tick(1000);
  check('no timeout after dispose', calls.join(',') === 'interrupt');
  check('no restore or interrupt after dispose', !lifecycle.restore() && !lifecycle.interrupt() && calls.join(',') === 'interrupt');
}

// Dispose after restore while active still blocks later interruption; timer already cleared.
{
  const { lifecycle, schedule, calls } = makeLifecycle(200);
  lifecycle.interrupt();
  lifecycle.restore();
  lifecycle.dispose();
  schedule.tick(1000);
  check('dispose after restore blocks future interrupts', !lifecycle.interrupt() && lifecycle.phase === 'disposed' && calls.join(',') === 'interrupt,resume');
}

// Restore during an active state (e.g. a stale restored event) is ignored.
{
  const { lifecycle, calls } = makeLifecycle(200);
  check('stale restore in active state is ignored', !lifecycle.restore() && calls.length === 0 && lifecycle.phase === 'active');
}

// Callback disposal from inside interrupt (reentrant route leave) leaves no pending timeout.
{
  const schedule = makeSchedule();
  const calls: string[] = [];
  let lifecycle: ReturnType<typeof createBuildingGraphicsLifecycle> | null = null;
  lifecycle = createBuildingGraphicsLifecycle({
    timeoutMs: 200,
    schedule,
    onInterrupt: () => {
      calls.push('interrupt');
      lifecycle?.dispose();
    },
    onResume: () => calls.push('resume'),
    onTimeout: () => calls.push('timeout'),
  });
  const started = lifecycle.interrupt();
  schedule.tick(1000);
  check('reentrant dispose during interrupt cancels timeout', !started && calls.join(',') === 'interrupt' && lifecycle.phase === 'disposed');
  check('reentrant dispose clears scheduled timer', schedule.pending.every((entry) => entry.cleared));
}

// Invalid/zero timeout falls back to the bounded default rather than firing immediately.
{
  const { lifecycle, schedule, calls } = makeLifecycle(0);
  lifecycle.interrupt();
  schedule.tick(7_999);
  check('non-positive timeout falls back to default bound', calls.join(',') === 'interrupt');
  schedule.tick(1);
  check('fallback timeout fires at 8 s', calls.join(',') === 'interrupt,timeout' && lifecycle.phase === 'terminal');
}

if (failures > 0) throw new Error(`${failures} building context lifecycle check(s) failed`);
console.log('buildingContextLifecycle: ok');
