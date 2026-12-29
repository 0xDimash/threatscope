export const RECORDS_PER_PAGE = 200;

export interface PageSlice<T> {
  /** Current 1-based page; 0 when there are no records. */
  page: number;
  pageCount: number;
  /** 1-based inclusive range in the filtered list; 0 when empty. */
  start: number;
  end: number;
  items: T[];
}

/** Slice one fixed-size page while keeping source order and clamping out-of-range pages. */
export function pageRecords<T>(
  records: readonly T[],
  page: number,
  pageSize: number = RECORDS_PER_PAGE,
): PageSlice<T> {
  const size = Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : RECORDS_PER_PAGE;
  const pageCount = records.length === 0 ? 0 : Math.ceil(records.length / size);
  if (pageCount === 0) return { page: 0, pageCount: 0, start: 0, end: 0, items: [] };
  const requested = Number.isFinite(page) ? Math.floor(page) : 1;
  const safePage = Math.min(Math.max(1, requested), pageCount);
  const offset = (safePage - 1) * size;
  const endIndex = Math.min(records.length, offset + size);
  return {
    page: safePage,
    pageCount,
    start: offset + 1,
    end: endIndex,
    items: records.slice(offset, endIndex),
  };
}
