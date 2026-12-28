/**
 * One definition of "compact layout" for the code that has to know. The CSS repeats the same
 * condition in its media queries (a query cannot read a constant), so change both together:
 * a narrow screen under 900 px, or a landscape phone whose short side is under 500 px.
 */
export const COMPACT_QUERY = '(max-width: 899px), (max-height: 500px) and (max-width: 950px)';

export function isCompact(): boolean {
  return window.matchMedia(COMPACT_QUERY).matches;
}
