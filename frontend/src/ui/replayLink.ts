/**
 * Pure helpers for the defence deep link (`?replay=demo&at=32`). Kept separate from replay.ts so
 * the parsing/cleanup rules can be unit-tested without a DOM.
 */
export interface ReplayLink {
  /** True only for the exact `replay=demo` value. */
  demo: boolean;
  /** Seconds to seek to, or null when `at` is missing or not a non-negative number. */
  at: number | null;
}

export function parseReplayLink(search: string): ReplayLink {
  const params = new URLSearchParams(search);
  const rawAt = params.get('at');
  const value = rawAt === null ? NaN : Number(rawAt);
  return {
    demo: params.get('replay') === 'demo',
    at: Number.isFinite(value) && value >= 0 ? value : null,
  };
}

/** Removes only the deep-link parameters, keeping any other query parameters and their order. */
export function stripReplayParams(search: string): string {
  const params = new URLSearchParams(search);
  if (!params.has('replay') && !params.has('at')) return search;
  params.delete('replay');
  params.delete('at');
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

/** Path + query + hash with the deep-link parameters removed (absolute or relative input). */
export function withoutReplayLink(href: string, base = 'http://threatscope.local'): string {
  const url = new URL(href, base);
  return `${url.pathname}${stripReplayParams(url.search)}${url.hash}`;
}

/** Remove the one-time deep-link parameters from the address bar without adding a history entry. */
export function clearReplayQuery(): void {
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const next = withoutReplayLink(window.location.href);
  if (next !== current) window.history.replaceState(window.history.state, '', next);
}
