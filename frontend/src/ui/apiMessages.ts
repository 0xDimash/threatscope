/**
 * Plain-language text for API failures, so every status gives the user a sentence instead of
 * `POST /api/spaces failed with HTTP 500`. Pure: covered by `connectionState.test.ts`.
 */

/** The server's `detail` out of an `ApiError` message (`… failed with HTTP 422: <detail>`), or ''. */
export function detailOf(message: string): string {
  const match = /failed with HTTP \d+: (.+)$/s.exec(message);
  return match ? match[1].trim() : '';
}

/** What to tell the user about a failed request. `what` is the action, e.g. "save the space". */
export function describeStatus(status: number, message: string, what: string): string {
  const detail = detailOf(message);
  if (status === 404) return 'That space no longer exists on the server.';
  if (status === 409) return 'The server already has a space with that id.';
  if (status === 422) return `The server rejected this layout${detail ? `: ${detail}` : '.'}`;
  if (status === 401 || status === 403) return `The server refused to ${what} (HTTP ${status}).`;
  if (status === 429) return `The server is busy (HTTP 429). Try again in a moment.`;
  if (status >= 500) return `The server had a problem (HTTP ${status}), so it could not ${what}. Nothing was changed; try again in a moment.`;
  return `The server could not ${what} (HTTP ${status}).`;
}

/** True for a request that never got an answer (offline, DNS, refused, timeout), not for a bad answer. */
export function isTransportError(error: unknown): boolean {
  if (error instanceof TypeError) return true; // what fetch throws when the network fails
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'AbortError' || name === 'TimeoutError';
}
