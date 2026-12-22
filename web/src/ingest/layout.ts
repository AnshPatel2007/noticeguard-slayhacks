// Turns OCR lines into page text with exact word offsets (pure; tested in ocr.test.ts).

import type { OcrWord } from "../engine/types.ts";

export interface TsWord { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
export interface Line { words: TsWord[]; y0: number; y1: number }

/**
 * Lays OCR lines out as text. Paragraph breaks come from the page itself (a vertical gap clearly
 * bigger than a line's height), not from Tesseract's paragraph guesses, which often make every
 * line its own paragraph and so split sentences ("Apple gift / cards") that the engine must read
 * whole. Word offsets point into the final text exactly.
 */
export function layoutLines(lines: Line[]): { raw: string; words: OcrWord[] } {
  const heights = lines.map((l) => l.y1 - l.y0).filter((h) => h > 0).sort((a, b) => a - b);
  const lineHeight = heights[Math.floor(heights.length / 2)] ?? 20;
  const words: OcrWord[] = [];
  let raw = "";
  let prev: Line | undefined;
  for (const line of lines) {
    const kept = line.words.map((w) => ({ w, text: w.text.trim() })).filter((x) => x.text);
    if (!kept.length) continue;
    if (prev) {
      const gap = line.y0 - prev.y1;
      // A clear gap, or a jump back up the page (a new column), starts a new paragraph.
      raw += gap > lineHeight * 0.75 || line.y1 < prev.y0 ? "\n\n" : "\n";
    }
    kept.forEach(({ w, text }, i) => {
      if (i > 0) raw += " ";
      words.push({ start: raw.length, end: raw.length + text.length, conf: w.confidence, box: [w.bbox.x0, w.bbox.y0, w.bbox.x1, w.bbox.y1] });
      raw += text;
    });
    prev = line;
  }
  return { raw, words };
}

