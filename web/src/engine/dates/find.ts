// Finds calendar dates in a page view. Every hit records how sure we can be of it: a year that
// had to be inferred, characters that looked damaged by OCR, or a weekday that doesn't match the
// date all make the hit "check", so the plan asks the person instead of stating it as fact.

import type { ISODate, Lang } from "../types.ts";
import type { TextView } from "../text/view.ts";
import { isoToDays, isValidDate, toIso, weekday } from "./civil.ts";

export interface DateHit {
  /** View offsets of the whole match, including a weekday name or year when present. */
  start: number;
  end: number;
  text: string;
  iso: ISODate;
  yearInferred: boolean;
  /** OCR-style damage was repaired (O→0, l→1, a space inside a month name). */
  repaired: boolean;
  /** The letter names a weekday that doesn't fall on this date. */
  weekdayMismatch: boolean;
  /** A time attached to the date, 24-hour "HH:MM" (start of a window when there is a range). */
  time?: string;
  timeEnd?: string;
  kind: "month-name" | "numeric" | "iso" | "es";
}

const MONTHS_EN: [number, string[]][] = [
  [1, ["january", "jan"]], [2, ["february", "feb"]], [3, ["march", "mar"]], [4, ["april", "apr"]],
  [5, ["may"]], [6, ["june", "jun"]], [7, ["july", "jul"]], [8, ["august", "aug"]],
  [9, ["september", "sept", "sep"]], [10, ["october", "oct"]], [11, ["november", "nov"]], [12, ["december", "dec"]],
];
const MONTHS_ES: [number, string[]][] = [
  [1, ["enero"]], [2, ["febrero"]], [3, ["marzo"]], [4, ["abril"]], [5, ["mayo"]], [6, ["junio"]],
  [7, ["julio"]], [8, ["agosto"]], [9, ["septiembre", "setiembre"]], [10, ["octubre"]], [11, ["noviembre"]], [12, ["diciembre"]],
];
const WEEKDAYS_EN: [number, string[]][] = [
  [0, ["sunday", "sun"]], [1, ["monday", "mon"]], [2, ["tuesday", "tues", "tue"]], [3, ["wednesday", "wed"]],
  [4, ["thursday", "thurs", "thur", "thu"]], [5, ["friday", "fri"]], [6, ["saturday", "sat"]],
];
const WEEKDAYS_ES: [number, string[]][] = [
  [0, ["domingo"]], [1, ["lunes"]], [2, ["martes"]], [3, ["miércoles", "miercoles"]], [4, ["jueves"]],
  [5, ["viernes"]], [6, ["sábado", "sabado"]],
];

/**
 * Full month names tolerate the usual OCR slips: one stray space between letters ("Jan uary"),
 * "rn" read for "m" ("Decernber"), and l/1/I or o/0 confusions ("Ju1y", "Oct0ber").
 */
const OCR_LETTER: Record<string, string> = { m: "(?:m|rn)", l: "[l1I|]", i: "[il1|]", o: "[o0]" };
function loose(word: string): string {
  const letters = [...word].map((ch) => OCR_LETTER[ch] ?? ch);
  return letters.join(word.length >= 5 ? " ?" : "");
}
function alternation(table: [number, string[]][], allowSplit: boolean): string {
  return table.flatMap(([, names]) => names).sort((a, b) => b.length - a.length)
    .map((n) => (allowSplit ? loose(n) : n)).join("|");
}
/** Folds OCR look-alikes together so a damaged month name can be looked up. */
function fold(word: string): string {
  return word.toLowerCase().replace(/\s/g, "").replace(/rn/g, "m").replace(/[1|i]/g, "l").replace(/0/g, "o");
}
function lookup(table: [number, string[]][], word: string): number | undefined {
  const key = word.toLowerCase().replace(/\s/g, "");
  for (const [n, names] of table) if (names.includes(key)) return n;
  const folded = fold(word);
  for (const [n, names] of table) if (names.some((name) => fold(name) === folded)) return n;
  return undefined;
}
/** True when the month name only matched after folding OCR look-alikes. */
function monthDamaged(table: [number, string[]][], word: string): boolean {
  const key = word.toLowerCase();
  return !table.some(([, names]) => names.includes(key));
}

const DIGITISH = "[0-9OoIl|]";
const MONTH_EN = alternation(MONTHS_EN, true);
const MONTH_ES = alternation(MONTHS_ES, false);
const WD_EN = alternation(WEEKDAYS_EN, false);
const WD_ES = alternation(WEEKDAYS_ES, false);

const RE_MONTH_FIRST = new RegExp(
  `(?<![A-Za-z])(?:(${WD_EN})\\.?,?\\s+)?(${MONTH_EN})\\.?\\s*(${DIGITISH}{1,2})(?:st|nd|rd|th)?(?![0-9A-Za-z])`, "gi");
const RE_DAY_FIRST = new RegExp(
  `(?<![0-9A-Za-z])(?:(${WD_EN}),?\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_EN})\\.?,?\\s+(\\d{4})(?![0-9])`, "gi");
// Not after ":" or "§" either: "Ohio Admin. Code 5101:4-4-11" is a rule number, not April 4, 2011.
const RE_NUMERIC = /(?<![0-9/.:§-])(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})(?![0-9/-])/g;
// Slash dates with OCR-damaged digits ("l2/15/2026", "0l/11/2027", "03/04/2O27"). Only "/" is
// accepted as a separator here, which keeps phone and case numbers out.
const RE_NUMERIC_OCR = /(?<![0-9A-Za-z/.-])([0-9OoIl|]{1,2})\/([0-9OoIl|]{1,2})\/([0-9OoIl|]{4}|[0-9OoIl|]{2})(?![0-9A-Za-z/-])/g;
const RE_DOTTED = /(?<![0-9.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?![0-9])/g;
const RE_ISO = /(?<![0-9])(\d{4})-(\d{2})-(\d{2})(?![0-9])/g;
const RE_ES_DAY_FIRST = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÑáéíóúñ])(?:(${WD_ES}),?\\s+)?(\\d{1,2})\\s+de\\s+(${MONTH_ES})(?:\\s+(?:de|del)\\s+(\\d{4}))?`, "gi");
const RE_ES_MONTH_FIRST = new RegExp(`(?<![A-Za-z])(${MONTH_ES})\\s+(\\d{1,2}),?\\s+(?:de\\s+)?(\\d{4})(?![0-9])`, "gi");
const RE_YEAR_AFTER = /^(\s*,\s*|\s+)(\d{4}|[0-9OoIl|]{4}|'\d{2})(?![0-9A-Za-z])/;

function repairDigits(s: string): { value: number; repaired: boolean } | null {
  if (!/[0-9]/.test(s)) return null; // must contain at least one real digit
  const fixed = s.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1");
  return { value: Number(fixed), repaired: fixed !== s };
}

interface Raw {
  start: number; end: number; y: number | null; m: number; d: number;
  repaired: boolean; wd?: number; kind: DateHit["kind"];
}

function collect(text: string, lang: Lang): Raw[] {
  const raws: Raw[] = [];

  for (const m of text.matchAll(RE_MONTH_FIRST)) {
    const month = lookup(MONTHS_EN, m[2]!);
    const day = repairDigits(m[3]!);
    if (!month || !day) continue;
    let end = m.index! + m[0].length;
    let y: number | null = null;
    let repaired = day.repaired || monthDamaged(MONTHS_EN, m[2]!);
    const after = RE_YEAR_AFTER.exec(text.slice(end));
    if (after) {
      const token = after[2]!;
      const year = token.startsWith("'") ? { value: 2000 + Number(token.slice(1)), repaired: false } : repairDigits(token);
      if (year && year.value >= 2000 && year.value <= 2099) {
        y = year.value;
        repaired ||= year.repaired;
        end += after[0].length;
      }
    }
    const wd = m[1] ? lookup(WEEKDAYS_EN, m[1]) : undefined;
    raws.push({ start: m.index!, end, y, m: month, d: day.value, repaired, wd, kind: "month-name" });
  }
  for (const m of text.matchAll(RE_DAY_FIRST)) {
    const month = lookup(MONTHS_EN, m[3]!);
    if (!month) continue;
    const wd = m[1] ? lookup(WEEKDAYS_EN, m[1]) : undefined;
    raws.push({ start: m.index!, end: m.index! + m[0].length, y: Number(m[4]), m: month, d: Number(m[2]),
      repaired: monthDamaged(MONTHS_EN, m[3]!), wd, kind: "month-name" });
  }
  for (const m of text.matchAll(RE_NUMERIC)) {
    if (/(§|\bsec(tion)?\.?)\s*$/i.test(text.slice(Math.max(0, m.index! - 12), m.index!))) continue; // "§ 4-4-11"
    const y = m[4]!.length === 2 ? 2000 + Number(m[4]) : Number(m[4]);
    raws.push({ start: m.index!, end: m.index! + m[0].length, y, m: Number(m[1]), d: Number(m[3]), repaired: false, kind: "numeric" });
  }
  for (const m of text.matchAll(RE_NUMERIC_OCR)) {
    if (/^[\d/]+$/.test(m[0])) continue; // clean dates are handled above
    const month = repairDigits(m[1]!);
    const day = repairDigits(m[2]!);
    const year = repairDigits(m[3]!);
    if (!month || !day || !year) continue;
    const y = m[3]!.length === 2 ? 2000 + year.value : year.value;
    raws.push({ start: m.index!, end: m.index! + m[0].length, y, m: month.value, d: day.value, repaired: true, kind: "numeric" });
  }
  for (const m of text.matchAll(RE_DOTTED)) {
    raws.push({ start: m.index!, end: m.index! + m[0].length, y: Number(m[3]), m: Number(m[1]), d: Number(m[2]), repaired: false, kind: "numeric" });
  }
  for (const m of text.matchAll(RE_ISO)) {
    raws.push({ start: m.index!, end: m.index! + m[0].length, y: Number(m[1]), m: Number(m[2]), d: Number(m[3]), repaired: false, kind: "iso" });
  }
  // Spanish patterns are cheap and harmless on English text, so they always run; the letter's
  // language only decides which wins when both match the same characters.
  for (const m of text.matchAll(RE_ES_DAY_FIRST)) {
    const month = lookup(MONTHS_ES, m[3]!);
    if (!month) continue;
    const wd = m[1] ? lookup(WEEKDAYS_ES, m[1]) : undefined;
    raws.push({ start: m.index!, end: m.index! + m[0].length, y: m[4] ? Number(m[4]) : null, m: month, d: Number(m[2]),
      repaired: false, wd, kind: "es" });
  }
  for (const m of text.matchAll(RE_ES_MONTH_FIRST)) {
    const month = lookup(MONTHS_ES, m[1]!);
    if (!month) continue;
    raws.push({ start: m.index!, end: m.index! + m[0].length, y: Number(m[3]), m: month, d: Number(m[2]), repaired: false, kind: "es" });
  }

  // Keep the longest hit where several overlap (e.g. "Friday, January 8, 2027" over "January 8").
  const preferred = (r: Raw) => (lang === "es" && r.kind === "es" ? 1 : 0);
  raws.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start) || preferred(b) - preferred(a));
  const kept: Raw[] = [];
  for (const r of raws) {
    const last = kept[kept.length - 1];
    if (last && r.start < last.end) continue;
    kept.push(r);
  }
  return kept;
}

const TIME = /(?:\bat\s+|\ba\s+las?\s+|\bfrom\s+|\bbetween\s+|\bentre\s+las?\s+|@\s*)?(\d{1,2})(?::(\d{2}))?\s*(?:(-|–|to|and|y|a)\s*(\d{1,2})(?::(\d{2}))?\s*)?(a\.?\s?m\.?|p\.?\s?m\.?)(?![A-Za-z])|(?:\bat\s+|\ba\s+las?\s+)(\d{1,2}):(\d{2})(?![0-9])/gi;

function to24(h: number, min: number, meridiem: string | undefined): string | undefined {
  if (min > 59 || h > 23) return undefined;
  let hour = h;
  if (meridiem) {
    if (h < 1 || h > 12) return undefined;
    const pm = /^p/i.test(meridiem);
    hour = (h % 12) + (pm ? 12 : 0);
  }
  return `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function attachTime(text: string, hit: Raw): { time?: string; timeEnd?: string } {
  // Look in the same line: up to 45 characters after the date, then 45 before it.
  const lineStart = text.lastIndexOf("\n", hit.start) + 1;
  const nextBreak = text.indexOf("\n", hit.end);
  const lineEnd = nextBreak < 0 ? text.length : nextBreak;
  const windows = [
    text.slice(hit.end, Math.min(lineEnd, hit.end + 45)),
    text.slice(Math.max(lineStart, hit.start - 45), hit.start),
  ];
  // Forms often put the time on its own line: "Date: Monday, January 11, 2027" / "Time: 9:30 a.m."
  if (nextBreak >= 0) {
    const after = text.indexOf("\n", nextBreak + 1);
    const nextLine = text.slice(nextBreak + 1, after < 0 ? text.length : after);
    if (/^\s*(time|hora)\s*:/i.test(nextLine)) windows.push(nextLine.replace(/^\s*(time|hora)\s*:\s*/i, "at "));
  }
  for (const w of windows) {
    TIME.lastIndex = 0;
    const m = TIME.exec(w);
    if (!m) continue;
    if (m[7] !== undefined) {
      const time = to24(Number(m[7]), Number(m[8]), undefined);
      if (time) return { time };
      continue;
    }
    const meridiem = m[6];
    const time = to24(Number(m[1]), Number(m[2] ?? 0), meridiem);
    if (!time) continue;
    const timeEnd = m[4] !== undefined ? to24(Number(m[4]), Number(m[5] ?? 0), meridiem) : undefined;
    return { time, timeEnd };
  }
  return {};
}

/**
 * Finds the dates in a view. `anchor` is the date used to infer a missing year (the letter's own
 * date when known, otherwise today): the inferred year puts the date between 30 days before and
 * 330 days after the anchor.
 */
export function findDates(view: TextView, opts: { anchor: ISODate; lang?: Lang }): DateHit[] {
  const anchorDays = isoToDays(opts.anchor);
  const anchorYear = Number(opts.anchor.slice(0, 4));
  const hits: DateHit[] = [];
  for (const r of collect(view.text, opts.lang ?? "en")) {
    let y = r.y;
    let yearInferred = false;
    if (y === null) {
      yearInferred = true;
      const candidates = [anchorYear - 1, anchorYear, anchorYear + 1].filter((c) => isValidDate(c, r.m, r.d));
      const inWindow = candidates.find((c) => {
        const diff = isoToDays(toIso(c, r.m, r.d)) - anchorDays;
        return diff >= -30 && diff <= 330;
      });
      y = inWindow ?? candidates.sort((a, b) =>
        Math.abs(isoToDays(toIso(a, r.m, r.d)) - anchorDays) - Math.abs(isoToDays(toIso(b, r.m, r.d)) - anchorDays))[0] ?? null;
      if (y === null) continue;
    }
    if (!isValidDate(y, r.m, r.d) || y < 1990 || y > 2099) continue;
    const iso = toIso(y, r.m, r.d);
    hits.push({
      start: r.start,
      end: r.end,
      text: view.text.slice(r.start, r.end),
      iso,
      yearInferred,
      repaired: r.repaired,
      weekdayMismatch: r.wd !== undefined && r.wd !== weekday(iso),
      ...attachTime(view.text, r),
      kind: r.kind,
    });
  }
  return hits;
}

/** True when a hit should be shown as "please check" rather than as a fact. */
export function needsCheck(hit: DateHit): boolean {
  return hit.yearInferred || hit.repaired || hit.weekdayMismatch;
}

