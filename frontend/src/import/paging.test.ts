import { RECORDS_PER_PAGE, pageRecords } from './paging';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}\n     got      ${a}\n     expected ${e}`);
  }
}

const records = Array.from({ length: 5000 }, (_, index) => index + 1);

check('page size is 200', RECORDS_PER_PAGE, 200);
check('first page', pageRecords(records, 1), {
  page: 1,
  pageCount: 25,
  start: 1,
  end: 200,
  items: records.slice(0, 200),
});
const middle = pageRecords(records, 13);
check('middle page 13 bounds', [middle.page, middle.pageCount, middle.start, middle.end, middle.items.length], [13, 25, 2401, 2600, 200]);
check('middle page order', [middle.items[0], middle.items[middle.items.length - 1]], [2401, 2600]);
const last = pageRecords(records, 25);
check('last page bounds', [last.page, last.pageCount, last.start, last.end, last.items.length], [25, 25, 4801, 5000, 200]);
check('last page order', [last.items[0], last.items[last.items.length - 1]], [4801, 5000]);
check('no page ever mounts more than 200 rows', [1, 2, 13, 24, 25].every((page) => pageRecords(records, page).items.length <= 200), true);

// Edge clamps and non-200-sized lists.
const clampedLow = pageRecords(records, 0);
check('page below 1 clamps to first', [clampedLow.page, clampedLow.start, clampedLow.end], [1, 1, 200]);
const clampedHigh = pageRecords(records, 999);
check('page above last clamps to last', [clampedHigh.page, clampedHigh.start, clampedHigh.end], [25, 4801, 5000]);
check('NaN page clamps to first', pageRecords(records, Number.NaN).page, 1);
check('exact multiple of page size', (() => {
  const slice = pageRecords([1, 2, 3, 4], 2, 2);
  return [slice.page, slice.pageCount, slice.start, slice.end, slice.items];
})(), [2, 2, 3, 4, [3, 4]]);
check('partial last page', (() => {
  const slice = pageRecords([1, 2, 3], 2, 2);
  return [slice.page, slice.pageCount, slice.start, slice.end, slice.items];
})(), [2, 2, 3, 3, [3]]);
check('single record stays on one page', pageRecords([42], 5), { page: 1, pageCount: 1, start: 1, end: 1, items: [42] });
check('empty list has no page', pageRecords([], 1), { page: 0, pageCount: 0, start: 0, end: 0, items: [] });
check('invalid page size falls back', pageRecords([1, 2], 1, Number.NaN).items, [1, 2]);
check('zero page size floors at one', pageRecords([1, 2], 1, 0).pageCount, 2);

if (failures > 0) throw new Error(`${failures} paging check(s) failed`);
console.log('all passed');
