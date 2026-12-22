// Calendar-date arithmetic on plain integers (days since 1970-01-01), so time zones and daylight
// saving can never shift a deadline. Algorithms from Howard Hinnant's "chrono-compatible
// low-level date algorithms".

import type { ISODate } from "../types.ts";

export function daysFromCivil(y: number, m: number, d: number): number {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor((y >= 0 ? y : y - 399) / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function civilFromDays(z: number): { y: number; m: number; d: number } {
  z += 719468;
  const era = Math.floor((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return { y: y + (m <= 2 ? 1 : 0), m, d };
}

export function isValidDate(y: number, m: number, d: number): boolean {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const back = civilFromDays(daysFromCivil(y, m, d));
  return back.y === y && back.m === m && back.d === d;
}

export function toIso(y: number, m: number, d: number): ISODate {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseIso(iso: ISODate): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error(`Not an ISO date: ${iso}`);
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (!isValidDate(y, m, d)) throw new Error(`Invalid date: ${iso}`);
  return { y, m, d };
}

export function isoToDays(iso: ISODate): number {
  const { y, m, d } = parseIso(iso);
  return daysFromCivil(y, m, d);
}

export function daysToIso(days: number): ISODate {
  const { y, m, d } = civilFromDays(days);
  return toIso(y, m, d);
}

export function addDays(iso: ISODate, n: number): ISODate {
  return daysToIso(isoToDays(iso) + n);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return isoToDays(to) - isoToDays(from);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(iso: ISODate): number {
  const z = isoToDays(iso);
  return ((z % 7) + 11) % 7; // 1970-01-01 was a Thursday (4)
}

/** Adds n business days (Monday–Friday), skipping the given holidays. */
export function addBusinessDays(iso: ISODate, n: number, holidays: ReadonlySet<ISODate> = new Set()): ISODate {
  let z = isoToDays(iso);
  let left = n;
  while (left > 0) {
    z += 1;
    const day = daysToIso(z);
    const wd = weekday(day);
    if (wd !== 0 && wd !== 6 && !holidays.has(day)) left -= 1;
  }
  return daysToIso(z);
}
