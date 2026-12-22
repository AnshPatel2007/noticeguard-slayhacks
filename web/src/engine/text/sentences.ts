// Splits a page view into sentences. Every hard line break ends a sentence (forms, tables and
// check-box lists are line-oriented); inside a line, sentences end at . ! ? followed by a space
// and a capital letter, digit or quote, except after common abbreviations.

import type { TextView } from "./view.ts";

export interface Sentence {
  page: number;
  /** View offsets of the trimmed sentence. */
  start: number;
  end: number;
  text: string;
  /** An ALL-CAPS line, or a short line ending in a colon. */
  heading: boolean;
  /** Paragraph number within the page (blocks are separated by blank lines). */
  block: number;
}

const ABBREVIATIONS = new Set([
  "mr", "mrs", "ms", "dr", "st", "no", "nos", "num", "núm", "jan", "feb", "mar", "apr", "jun", "jul", "aug",
  "sep", "sept", "oct", "nov", "dec", "ene", "abr", "ago", "dic", "u.s", "a.m", "p.m", "dept", "ste", "inc",
  "etc", "e.g", "i.e", "vs", "ave", "rd", "blvd", "apt", "rm", "co", "corp", "jr", "sr", "sra", "srta", "tel",
  "ext", "approx", "fig", "pp", "ref", "sec", "art", "n.y", "u.s.c", "c.f.r", "cfr", "hrs", "min",
]);

const BOUNDARY = /[.!?]["')\]]*(?=\s+["'(\[¿¡]?[A-Z0-9ÁÉÍÓÚÑ])/g;

function isHeading(text: string): boolean {
  const letters = text.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñü]/g, "");
  const visible = text.replace(/\s/g, "").length;
  // ALL-CAPS and mostly letters: "NOTICE OF MISSED INTERVIEW", not a table row like "SNAP $291 02/01/2027".
  if (letters.length >= 3 && letters === letters.toUpperCase() && letters.length >= 0.6 * visible && text.length <= 90) return true;
  return text.endsWith(":") && text.split(/\s+/).length <= 7;
}

function endsWithAbbreviation(before: string): boolean {
  const m = /([A-Za-zÁÉÍÓÚÑáéíóúñü.]+)$/.exec(before);
  if (!m) return false;
  const token = m[1]!.toLowerCase().replace(/\.$/, "");
  if (token.length === 1) return true; // an initial, as in "J. Smith"
  return ABBREVIATIONS.has(token);
}

export function sentences(view: TextView): Sentence[] {
  const out: Sentence[] = [];
  const text = view.text;
  let block = 0;
  let lineStart = 0;

  const emit = (from: number, to: number) => {
    while (from < to && text[from] === " ") from++;
    while (to > from && text[to - 1] === " ") to--;
    if (to <= from) return;
    const s = text.slice(from, to);
    out.push({ page: view.page, start: from, end: to, text: s, heading: isHeading(s), block });
  };

  for (let i = 0; i <= text.length; i++) {
    if (i < text.length && text[i] !== "\n") continue;
    const line = text.slice(lineStart, i);
    let pieceStart = 0;
    BOUNDARY.lastIndex = 0;
    for (let m = BOUNDARY.exec(line); m; m = BOUNDARY.exec(line)) {
      const punctuationAt = m.index;
      if (line[punctuationAt] === "." && endsWithAbbreviation(line.slice(pieceStart, punctuationAt))) continue;
      const end = m.index + m[0].length;
      emit(lineStart + pieceStart, lineStart + end);
      pieceStart = end;
    }
    emit(lineStart + pieceStart, i);
    if (text[i + 1] === "\n") block++;
    lineStart = i + 1;
  }
  return out;
}
