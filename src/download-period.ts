import type { DailyDownloads, DownloadDate, DownloadsRange } from './downloads.types.ts';

const pad: (value: number, length: number) => string = (value, length) => String(value).padStart(length, '0');

const assertValidDate: (date: Date, label: string) => void = (date, label) => {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid ${label} date`);
  }
};

// `Date` → `YYYY-MM-DD` (UTC, like the downloads API)
export const toDownloadDate: (date: Date) => DownloadDate = (date) => {
  assertValidDate(date, 'download');

  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}` as DownloadDate;
};

// `start` → `end` (default: `start`) as a `YYYY-MM-DD:YYYY-MM-DD` period (UTC); throws a `RangeError` if `start` is after `end`
export const toDownloadPeriod: (start: Date, end?: Date) => `${DownloadDate}:${DownloadDate}` = (start, end = start) => {
  assertValidDate(start, 'start');
  assertValidDate(end, 'end');

  const from: DownloadDate = toDownloadDate(start);
  const to: DownloadDate = toDownloadDate(end);

  if (from > to) {
    throw new RangeError(`The start date (${from}) is after the end date (${to})`);
  }

  return `${from}:${to}`;
};

// How `groupDownloads` buckets the days: ISO weeks (Monday to Sunday, UTC) or calendar months
export type DownloadsGrouping = 'week' | 'month';

// Total downloads of one week or month; `start` / `end` are the first and last days of the range inside it
export interface GroupedDownloads {
  start: string;
  end: string;
  downloads: number;
}

// The first day of the week or month that contains `day` (`YYYY-MM-DD`)
const bucketOf: (day: string, by: DownloadsGrouping) => string = (day, by) => {
  if (by === 'month') {
    return `${day.slice(0, 7)}-01`;
  }

  const date: Date = new Date(`${day}T00:00:00.000Z`);
  // getUTCDay: Sunday = 0, so Monday is 6 days back from Sunday
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));

  return toDownloadDate(date);
};

// Daily downloads summed by week or month, oldest first (no request)
export const groupDownloads: (range: DownloadsRange, by: DownloadsGrouping) => GroupedDownloads[] = (range, by) => {
  const groups: Map<string, GroupedDownloads> = new Map();
  const days: DailyDownloads[] = [...range.downloads].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));

  for (const { day, downloads } of days) {
    const key: string = bucketOf(day, by);
    const group: GroupedDownloads | undefined = groups.get(key);

    if (group) {
      group.end = day;
      group.downloads += downloads;
    } else {
      groups.set(key, { start: day, end: day, downloads });
    }
  }

  return [...groups.values()];
};
