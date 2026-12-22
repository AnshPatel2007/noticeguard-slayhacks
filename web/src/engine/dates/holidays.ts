// U.S. federal holidays (5 U.S.C. 6103), observed dates, 2026–2028. Offices are usually closed
// on these days. NoticeGuard never moves a deadline because of a holiday; it only warns.

import type { ISODate } from "../types.ts";
import { daysFromCivil, daysToIso, toIso, weekday } from "./civil.ts";

function nthWeekday(y: number, m: number, wd: number, n: number): ISODate {
  const first = toIso(y, m, 1);
  const offset = (wd - weekday(first) + 7) % 7;
  return toIso(y, m, 1 + offset + (n - 1) * 7);
}

function lastWeekday(y: number, m: number, wd: number): ISODate {
  const nextMonth = m === 12 ? daysFromCivil(y + 1, 1, 1) : daysFromCivil(y, m + 1, 1);
  const last = daysToIso(nextMonth - 1);
  const back = (weekday(last) - wd + 7) % 7;
  return daysToIso(nextMonth - 1 - back);
}

/** A fixed-date holiday on a Saturday is observed on Friday; on a Sunday, on Monday. */
function observed(y: number, m: number, d: number): ISODate {
  const iso = toIso(y, m, d);
  const wd = weekday(iso);
  if (wd === 6) return daysToIso(daysFromCivil(y, m, d) - 1);
  if (wd === 0) return daysToIso(daysFromCivil(y, m, d) + 1);
  return iso;
}

export function federalHolidays(year: number): Map<ISODate, string> {
  const list: [ISODate, string][] = [
    [observed(year, 1, 1), "New Year's Day"],
    [nthWeekday(year, 1, 1, 3), "Martin Luther King Jr. Day"],
    [nthWeekday(year, 2, 1, 3), "Washington's Birthday"],
    [lastWeekday(year, 5, 1), "Memorial Day"],
    [observed(year, 6, 19), "Juneteenth"],
    [observed(year, 7, 4), "Independence Day"],
    [nthWeekday(year, 9, 1, 1), "Labor Day"],
    [nthWeekday(year, 10, 1, 2), "Columbus Day"],
    [observed(year, 11, 11), "Veterans Day"],
    [nthWeekday(year, 11, 4, 4), "Thanksgiving Day"],
    [observed(year, 12, 25), "Christmas Day"],
  ];
  return new Map(list);
}

const CACHE = new Map<number, Map<ISODate, string>>();

/** The federal holiday observed on this date, if any. */
export function holidayOn(iso: ISODate): string | undefined {
  const year = Number(iso.slice(0, 4));
  for (const y of [year, year + 1]) {
    // New Year's Day can be observed on Dec 31 of the previous year.
    if (!CACHE.has(y)) CACHE.set(y, federalHolidays(y));
    const name = CACHE.get(y)!.get(iso);
    if (name) return name;
  }
  return undefined;
}

export function isWeekend(iso: ISODate): boolean {
  const wd = weekday(iso);
  return wd === 0 || wd === 6;
}
