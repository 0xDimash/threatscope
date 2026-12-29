/**
 * Plain-language text for API failures, so every status gives the user a sentence instead of
 * `POST /api/spaces failed with HTTP 500`. Pure: covered by `connectionState.test.ts`.
 */
import { mapT, type MapMessageKey } from './mapUiMessages';

/** The server's `detail` out of an `ApiError` message (`… failed with HTTP 422: <detail>`), or ''. */
export function detailOf(message: string): string {
  const match = /failed with HTTP \d+: (.+)$/s.exec(message);
  return match ? match[1].trim() : '';
}

const ACTION_KEYS: Record<string, MapMessageKey> = {
  'save the space': 'api.action.saveSpace',
  'delete the space': 'api.action.deleteSpace',
  'load risk scores': 'api.action.loadRiskScores',
  'load this asset’s risk': 'api.action.loadAssetRisk',
  'save the device': 'api.action.saveDevice',
  'save the patch mark': 'api.action.savePatchMark',
  'check for CVEs': 'api.action.checkCves',
  'load the CVEs': 'api.action.loadCves',
  'analyse the event': 'api.action.analyseEvent',
  'work out the path': 'api.action.workOutPath',
};

/** Known UI action phrases are translated; an unknown caller value is kept raw as a value. */
function localizedAction(what: string): string {
  const key = ACTION_KEYS[what];
  return key ? mapT(key) : what;
}

/** What to tell the user about a failed request. `what` is the action, e.g. "save the space". */
export function describeStatus(status: number, message: string, what: string): string {
  const detail = detailOf(message);
  const action = localizedAction(what);
  if (status === 404) return mapT('api.space404');
  if (status === 409) return mapT('api.space409');
  if (status === 422) return detail
    ? mapT('api.invalidLayoutDetail', { detail })
    : mapT('api.invalidLayout');
  if (status === 401 || status === 403) return mapT('api.refused', { what: action, status });
  if (status === 429) return mapT('api.busy');
  if (status >= 500) return mapT('api.serverProblem', { what: action, status });
  return mapT('api.couldNot', { what: action, status });
}

/** True for a request that never got an answer (offline, DNS, refused, timeout), not for a bad answer. */
export function isTransportError(error: unknown): boolean {
  if (error instanceof TypeError) return true; // what fetch throws when the network fails
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'AbortError' || name === 'TimeoutError';
}

/** What to tell the user when a device, path or analysis request fails. */
export function describeFailure(error: unknown, what: string): string {
  const status = (error as { status?: unknown } | null)?.status;
  const action = localizedAction(what);
  if (typeof status !== 'number') return mapT('api.unreachable', { what: action });
  const detail = detailOf((error as Error).message);
  if (status === 404) return mapT('api.device404');
  if ((status === 422 || status === 502) && detail) return mapT('api.failureDetail', { what: action, detail });
  return describeStatus(status, '', what);
}
