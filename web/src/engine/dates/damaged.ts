// Dates a photo reading damaged beyond repair, such as "January al 2027" (the "21" was lost). The
// engine can't know the date, but it must not lose it silently: the plan tells the person to
// look for it in their letter. Used on photo-read pages only; typed text never has this damage.

import type { TextView } from "../text/view.ts";

const MONTHS_EN = "January|February|March|April|May|June|July|August|September|October|November|December|JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";
const MONTHS_ES = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre";

/** "January al 2027", "Jan. 2l, 2027" (a day the date reader could not repair). */
const MONTH_FIRST = new RegExp(String.raw`\b(?:${MONTHS_EN})\.?\s+([^\s,]{1,3})\s*,?\s+((?:19|20)\d\d)\b`, "g");
/** "al de enero de 2027". */
const DAY_FIRST_ES = new RegExp(String.raw`(?<![\p{L}\p{N}])([^\s,]{1,3})\s+de\s+(?:${MONTHS_ES})\s+de(?:l)?\s+((?:19|20)\d\d)\b`, "giu");

/**
 * "by NovernbeX 30, 2026": a month word the photo damaged ("Nov" plus garbled letters). The date
 * reader can't trust it, so it is reported, never guessed. A real month name is left to MONTH_FIRST.
 */
const GARBLED_MONTH = /\b((?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[A-Za-z]{2,8})\.?\s+(\d{1,2}|[^\s,]{1,3})\s*,?\s+((?:19|20)\d\d)\b/gi;
const REAL_MONTH = new RegExp(String.raw`^(?:${MONTHS_EN})$`, "i");

export interface DamagedDate { start: number; end: number; text: string }

/** Damaged dates in a view, skipping any place where a readable date was found. */
export function findDamagedDates(view: TextView, readable: { start: number; end: number }[]): DamagedDate[] {
  const out: DamagedDate[] = [];
  for (const re of [MONTH_FIRST, DAY_FIRST_ES]) {
    re.lastIndex = 0;
    for (const m of view.text.matchAll(re)) {
      const day = m[1]!;
      if (/^\d{1,2}(st|nd|rd|th)?$/i.test(day)) continue; // a real day: the date reader handles it
      if (!/[\dlIOoSsBZzaA|]/.test(day)) continue; // only characters OCR confuses with digits
      const start = m.index!;
      const end = start + m[0].length;
      if (readable.some((r) => r.start < end && start < r.end)) continue;
      out.push({ start, end, text: m[0] });
    }
  }
  GARBLED_MONTH.lastIndex = 0;
  for (const m of view.text.matchAll(GARBLED_MONTH)) {
    if (REAL_MONTH.test(m[1]!)) continue; // a real month name: the date reader or MONTH_FIRST handles it
    const start = m.index!;
    const end = start + m[0].length;
    if (readable.some((r) => r.start < end && start < r.end) || out.some((o) => o.start < end && start < o.end)) continue;
    out.push({ start, end, text: m[0] });
  }
  return out.sort((a, b) => a.start - b.start);
}
