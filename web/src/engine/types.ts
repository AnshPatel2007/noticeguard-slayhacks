// Core types for the NoticeGuard letter engine. The engine is pure TypeScript: it never touches
// the browser, the network or storage, so every function can be tested with node:test.

export type Lang = "en" | "es";
export type Program = "snap" | "medicaid";
/** A calendar date with no time zone, `YYYY-MM-DD`. */
export type ISODate = string;
export type SourceKind = "paste" | "pdf-text" | "pdf-ocr" | "photo-ocr" | "example";

export interface OcrWord {
  /** Offsets of the word in the page's raw text. */
  start: number;
  end: number;
  /** Tesseract confidence, 0–100. */
  conf: number;
  /** Pixel box in the source image: x0, y0, x1, y1. */
  box: [number, number, number, number];
}

export interface Page {
  /** 1-based page number. */
  n: number;
  source: SourceKind;
  /** The text exactly as read. Every piece of evidence points into this string. */
  raw: string;
  ocr?: { meanConf: number; words: OcrWord[]; width: number; height: number };
}

export interface Letter {
  pages: Page[];
  /** The language the person chose for the letter (drives OCR and patterns). */
  lang: Lang;
}

/** A piece of evidence: `quote` is always exactly `pages[page-1].raw.slice(start, end)`. */
export interface Span {
  page: number;
  start: number;
  end: number;
  quote: string;
}
