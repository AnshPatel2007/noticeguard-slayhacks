// A "view" of one page: the page's raw text, normalised and with wrapped lines joined, plus an
// offset map back to the raw text. All matching runs on the view; all evidence is reported as
// raw offsets, so a quote is always the person's own text, exactly as it was read.

import type { Span } from "../types.ts";

export interface TextView {
  page: number;
  raw: string;
  /** Normalised text with wrapped lines joined. Hard breaks are "\n"; paragraph breaks "\n\n". */
  text: string;
  /** map[i] is the raw index of view character i; map[text.length] === raw.length. Never decreases. */
  map: number[];
}

const REPLACE: Record<string, string> = {
  "‘": "'", "’": "'", "‚": "'", "‛": "'", "′": "'",
  "“": '"', "”": '"', "„": '"', "″": '"',
  "‐": "-", "‑": "-", "‒": "-", "–": "-", "—": "-", "―": "-", "−": "-",
  " ": " ", " ": " ", " ": " ", " ": " ", " ": " ", "　": " ", "\t": " ", "\f": " ", "\v": " ",
};
const EXPAND: Record<string, string> = { "ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl" };
const DROP = new Set(["\r", "​", "‌", "‍", "⁠", "﻿", "­"]);

interface Line {
  /** Normalised characters of the line (spaces collapsed, trimmed) and their raw indices. */
  chars: string[];
  idx: number[];
  /** Raw index of the "\n" that ends this line, or -1 for the last line. */
  newline: number;
}

/** Vertical bars OCR produces for page edges and ruled lines. */
const VERTICAL_BARS = new Set(["|", "¦", "‖", "│"]);

function normaliseLine(raw: string, from: number, to: number): { chars: string[]; idx: number[] } {
  const chars: string[] = [];
  const idx: number[] = [];
  for (let i = from; i < to; i++) {
    let c = raw[i]!;
    // A lone vertical bar at the start or end of a line is how OCR reads the page edge, never a
    // word: read it as a space, so "Apple gift |" + "cards" still joins as "gift cards". Bars inside a
    // line ("555-0196 | example.org") are separators and stay, and so does a line that is only a bar
    // (as a blank line it would become a paragraph break). Offsets don't change: one character.
    if (VERTICAL_BARS.has(c) && (/^\s*$/.test(raw.slice(from, i)) || /^\s*$/.test(raw.slice(i + 1, to)))
      && /[^\s|¦‖│]/.test(raw.slice(from, to))) c = " ";
    if (DROP.has(c)) continue;
    const expanded = EXPAND[c];
    if (expanded) {
      for (const e of expanded) { chars.push(e); idx.push(i); }
      continue;
    }
    const r = REPLACE[c] ?? c;
    if (r === " " && (chars.length === 0 || chars[chars.length - 1] === " ")) continue; // collapse / trim left
    chars.push(r);
    idx.push(i);
  }
  while (chars.length && chars[chars.length - 1] === " ") { chars.pop(); idx.pop(); } // trim right
  return { chars, idx };
}

const MONTH_WORD = "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre";
const CONTINUES = new RegExp(
  `(,|\\b(and|or|of|to|by|on|the|a|an|your|our|for|in|at|with|from|if|that|is|are|was|were|will|must|may|can|be|not|this|these|their|you|we|as|than|until|before|after|per|y|o|de|del|la|el|los|las|su|sus|para|por|con|en|que|se|no|${MONTH_WORD})\\.?)$`,
  "i",
);
const ENDS_SENTENCE = /[.!?:;]["')\]]*$/;
const BULLET = /^([-•*·▪●◦‣]\s|\(?\d{1,2}[.)]\s|\(?[a-z][.)]\s|\[[ xX✓✔✗*?]?\]|[☐☑☒□■✓✔])/;
const LABEL = /^[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñü0-9 /#.&'()-]{1,32}:(\s|$)/;
// Address blocks are short lines that must stay separate: "118 Elm St Apt 4" / "Albany, NY 12203".
const STREET = /^\d+[A-Za-z]?\s+\S.*\b(st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|way|ct|court|pl|place|pkwy|hwy|apt|unit|suite|ste|floor|fl|box)\b\.?(\s*#?\s*\w+)?$/i;
const CITY_STATE_ZIP = /^[A-Za-zÁÉÍÓÚÑáéíóúñü .'-]+,?\s+[A-Z]{2}\.?\s+\d{5}(-\d{4})?$/;
/** A line counts as "long" (likely wrapped prose) only if it is both near the median and not tiny. */
const MIN_WRAPPED = 30;

function isAllCaps(s: string): boolean {
  const letters = s.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñü]/g, "");
  return letters.length >= 3 && letters === letters.toUpperCase();
}
function isTableLike(s: string, raw: string): boolean {
  return /\S {3,}\S/.test(raw) || (s.match(/\s\|\s/g)?.length ?? 0) >= 1;
}

/** Builds the view of one page's raw text. */
export function buildView(raw: string, page = 1): TextView {
  const lines: Line[] = [];
  const rawLines: string[] = [];
  let start = 0;
  for (let i = 0; i <= raw.length; i++) {
    if (i === raw.length || raw[i] === "\n") {
      const { chars, idx } = normaliseLine(raw, start, i);
      lines.push({ chars, idx, newline: i < raw.length ? i : -1 });
      rawLines.push(raw.slice(start, i).replace(/\t/g, "    "));
      start = i + 1;
    }
  }

  const texts = lines.map((l) => l.chars.join(""));
  const lengths = texts.filter((t) => t.length > 0).map((t) => t.length).sort((a, b) => a - b);
  const median = lengths.length ? lengths[Math.floor(lengths.length / 2)]! : 0;

  const out: string[] = [];
  const map: number[] = [];
  const push = (c: string, at: number) => { out.push(c); map.push(at); };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    for (let k = 0; k < line.chars.length; k++) push(line.chars[k]!, line.idx[k]!);
    if (line.newline < 0) break;

    const cur = texts[i]!;
    const next = texts[i + 1] ?? "";
    if (cur.length === 0) {
      // A blank line: make sure the view shows a paragraph break, once.
      if (out.length && out[out.length - 1] !== "\n") push("\n", line.newline);
      if (out.length && (out.length < 2 || out[out.length - 2] !== "\n")) push("\n", line.newline);
      continue;
    }
    if (next.length === 0) { push("\n", line.newline); continue; }

    const nextRaw = rawLines[i + 1] ?? "";
    const blocked = BULLET.test(next) || LABEL.test(next) || LABEL.test(cur) || isAllCaps(cur) || isAllCaps(next)
      || isTableLike(cur, rawLines[i]!) || isTableLike(next, nextRaw)
      || STREET.test(cur) || STREET.test(next) || CITY_STATE_ZIP.test(next) || CITY_STATE_ZIP.test(cur);
    if (!blocked && /[A-Za-zÁÉÍÓÚÑáéíóúñü]-$/.test(cur) && /^[a-záéíóúñü]/.test(next)) {
      // Hyphenated word broken across lines: drop the hyphen and the line break.
      out.pop(); map.pop();
      continue;
    }
    const join = !blocked && !ENDS_SENTENCE.test(cur)
      && (/^[a-záéíóúñü]/.test(next) || CONTINUES.test(cur) || (cur.length >= MIN_WRAPPED && cur.length >= 0.6 * median));
    push(join ? " " : "\n", line.newline);
  }

  // Drop trailing breaks so the view ends with text.
  while (out.length && out[out.length - 1] === "\n") { out.pop(); map.pop(); }
  map.push(raw.length);
  return { page, raw, text: out.join(""), map };
}

/** Converts a view range [start, end) to evidence in the raw text. */
export function toSpan(view: TextView, start: number, end: number): Span {
  if (!(0 <= start && start < end && end <= view.text.length)) {
    throw new RangeError(`Bad view range ${start}..${end} (length ${view.text.length})`);
  }
  const rawStart = view.map[start]!;
  const rawEnd = view.map[end - 1]! + 1;
  return { page: view.page, start: rawStart, end: rawEnd, quote: view.raw.slice(rawStart, rawEnd) };
}

/** Finds the view index of a raw offset (the first view character at or after it). */
export function viewIndex(view: TextView, rawOffset: number): number {
  let lo = 0;
  let hi = view.map.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (view.map[mid]! < rawOffset) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
