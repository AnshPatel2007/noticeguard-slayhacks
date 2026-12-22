import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutLines } from "./layout.ts";

const word = (text: string, x: number, y: number, confidence = 95) => ({ text, confidence, bbox: { x0: x, y0: y, x1: x + 10 * text.length, y1: y + 20 } });
const line = (y: number, ...texts: string[]) => ({ words: texts.map((t, i) => word(t, i * 100, y)), y0: y, y1: y + 20 });

test("lines close together stay one paragraph; a clear gap starts a new one", () => {
  const { raw } = layoutLines([line(0, "Pay", "with", "Apple", "gift"), line(24, "cards."), line(80, "Deadline:", "today.")]);
  assert.equal(raw, "Pay with Apple gift\ncards.\n\nDeadline: today.");
});

test("every word's offsets point at that word in the text", () => {
  const { raw, words } = layoutLines([line(0, "Send", "by"), line(24, "January", "4,", "2027."), line(90, "Call", "(217)", "555-0142.")]);
  for (const w of words) assert.ok(["Send", "by", "January", "4,", "2027.", "Call", "(217)", "555-0142."].includes(raw.slice(w.start, w.end)));
  assert.equal(words.length, 8);
});

test("empty words are skipped without shifting the offsets", () => {
  const { raw, words } = layoutLines([{ words: [word("A", 0, 0), word("  ", 20, 0), word("B", 40, 0)], y0: 0, y1: 20 }]);
  assert.equal(raw, "A B");
  assert.deepEqual(words.map((w) => raw.slice(w.start, w.end)), ["A", "B"]);
});
