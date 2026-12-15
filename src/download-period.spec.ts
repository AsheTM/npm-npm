import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { groupDownloads, toDownloadDate, toDownloadPeriod } from './download-period.ts';
import type { GroupedDownloads } from './download-period.ts';
import type { DownloadsRange } from './downloads.types.ts';

// A downloads range with `downloads` per day, from `start` (UTC)
const rangeOf: (start: string, perDay: number[]) => DownloadsRange = (start, perDay) => {
  const first: number = Date.parse(`${start}T00:00:00.000Z`);
  const downloads: DownloadsRange['downloads'] = perDay.map((count, index) => ({
    day: toDownloadDate(new Date(first + index * 86_400_000)),
    downloads: count,
  }));

  return { downloads, start, end: downloads[downloads.length - 1]?.day ?? start, package: 'react' };
};

describe('toDownloadDate', () => {
  it('should format a date as YYYY-MM-DD', () => {
    // GIVEN
    const date: Date = new Date(Date.UTC(2026, 0, 7, 12));

    // WHEN
    const result: string = toDownloadDate(date);

    // THEN
    assert.equal(result, '2026-01-07');
  });

  it('should use UTC', () => {
    // GIVEN
    // 23:30 on Dec 31 at UTC-2 is already Jan 1 in UTC
    const date: Date = new Date('2025-12-31T23:30:00-02:00');

    // WHEN
    const result: string = toDownloadDate(date);

    // THEN
    assert.equal(result, '2026-01-01');
  });

  it('should throw a `RangeError` for an invalid date', () => {
    // GIVEN
    const date: Date = new Date('nope');

    // WHEN
    const run: () => void = () => toDownloadDate(date);

    // THEN
    assert.throws(run, RangeError);
  });
});

describe('toDownloadPeriod', () => {
  it('should format a range', () => {
    // GIVEN
    const start: Date = new Date(Date.UTC(2026, 0, 1));
    const end: Date = new Date(Date.UTC(2026, 0, 31, 23, 59));

    // WHEN
    const result: string = toDownloadPeriod(start, end);

    // THEN
    assert.equal(result, '2026-01-01:2026-01-31');
  });

  it('should default the end to the start (one day)', () => {
    // GIVEN
    const start: Date = new Date(Date.UTC(2026, 10, 19));

    // WHEN
    const result: string = toDownloadPeriod(start);

    // THEN
    assert.equal(result, '2026-11-19:2026-11-19');
  });

  it('should accept two times on the same UTC day in any order', () => {
    // GIVEN
    const start: Date = new Date(Date.UTC(2026, 10, 19, 20));
    const end: Date = new Date(Date.UTC(2026, 10, 19, 8));

    // WHEN
    const result: string = toDownloadPeriod(start, end);

    // THEN
    assert.equal(result, '2026-11-19:2026-11-19');
  });

  it('should throw a `RangeError` when the start is after the end', () => {
    // GIVEN
    const start: Date = new Date(Date.UTC(2026, 1, 1));
    const end: Date = new Date(Date.UTC(2026, 0, 1));

    // WHEN
    const run: () => void = () => toDownloadPeriod(start, end);

    // THEN
    assert.throws(run, RangeError);
  });

  it('should throw a `RangeError` for an invalid end date', () => {
    // GIVEN
    const start: Date = new Date(Date.UTC(2026, 0, 1));
    const end: Date = new Date(Number.NaN);

    // WHEN
    const run: () => void = () => toDownloadPeriod(start, end);

    // THEN
    assert.throws(run, RangeError);
  });
});

describe('groupDownloads', () => {
  it('should sum by ISO week (Monday to Sunday), with partial weeks at the edges', () => {
    // GIVEN 2026-12-02 is a Wednesday: Wed..Sun, a full week, then Mon..Tue
    const range: DownloadsRange = rangeOf('2026-12-02', [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 3, 3]);

    // WHEN
    const result: GroupedDownloads[] = groupDownloads(range, 'week');

    // THEN
    assert.deepEqual(result, [
      { start: '2026-12-02', end: '2026-12-06', downloads: 5 },
      { start: '2026-12-07', end: '2026-12-13', downloads: 14 },
      { start: '2026-12-14', end: '2026-12-15', downloads: 6 },
    ]);
  });

  it('should put a week across two years in one group', () => {
    // GIVEN 2026-12-28 is a Monday
    const range: DownloadsRange = rangeOf('2026-12-28', [1, 1, 1, 1, 1, 1, 1]);

    // WHEN
    const result: GroupedDownloads[] = groupDownloads(range, 'week');

    // THEN
    assert.deepEqual(result, [{ start: '2026-12-28', end: '2027-01-03', downloads: 7 }]);
  });

  it('should sum by calendar month', () => {
    // GIVEN Jan 30 to Mar 2, 2026 (February has 28 days)
    const range: DownloadsRange = rangeOf('2026-01-30', Array.from({ length: 32 }, () => 1));

    // WHEN
    const result: GroupedDownloads[] = groupDownloads(range, 'month');

    // THEN
    assert.deepEqual(result, [
      { start: '2026-01-30', end: '2026-01-31', downloads: 2 },
      { start: '2026-02-01', end: '2026-02-28', downloads: 28 },
      { start: '2026-03-01', end: '2026-03-02', downloads: 2 },
    ]);
  });

  it('should sort unordered days', () => {
    // GIVEN
    const range: DownloadsRange = {
      downloads: [
        { day: '2026-02-01', downloads: 5 },
        { day: '2026-01-31', downloads: 3 },
      ],
      start: '2026-01-31',
      end: '2026-02-01',
      package: 'react',
    };

    // WHEN
    const result: GroupedDownloads[] = groupDownloads(range, 'month');

    // THEN
    assert.deepEqual(result, [
      { start: '2026-01-31', end: '2026-01-31', downloads: 3 },
      { start: '2026-02-01', end: '2026-02-01', downloads: 5 },
    ]);
  });

  it('should return an empty list for an empty range', () => {
    // GIVEN
    const range: DownloadsRange = { downloads: [], start: '2026-01-01', end: '2026-01-01', package: 'react' };

    // WHEN
    const result: GroupedDownloads[] = groupDownloads(range, 'week');

    // THEN
    assert.deepEqual(result, []);
  });
});
