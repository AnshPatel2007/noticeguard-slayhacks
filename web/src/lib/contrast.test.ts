import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrast, rootTokens } from "./contrast.ts";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const t = rootTokens(css);

// Text colour on background colour pairs the interface actually uses.
const TEXT_PAIRS: [string, string][] = [
  ["ink", "paper"], ["ink", "card"], ["muted", "paper"], ["muted", "card"],
  ["primary", "card"], ["primary", "paper"], ["primary-strong", "primary-soft"], ["card", "primary"],
  ["urgent", "urgent-soft"], ["urgent", "card"], ["action", "action-soft"], ["action", "card"],
  ["good", "good-soft"], ["good", "card"], ["info", "info-soft"], ["info", "card"],
  ["ink", "hl-date"], ["ink", "hl-phone"], ["ink", "hl-reason"], ["ink", "hl-right"],
];

test("every text/background token pair meets WCAG AA (4.5:1)", () => {
  for (const [fg, bg] of TEXT_PAIRS) {
    assert.ok(t[fg] && t[bg], `missing token --${fg} or --${bg}`);
    const ratio = contrast(t[fg]!, t[bg]!);
    assert.ok(ratio >= 4.5, `--${fg} on --${bg} is ${ratio.toFixed(2)}:1`);
  }
});

test("focus ring and strong borders are visible against the page (3:1, WCAG 1.4.11)", () => {
  for (const ui of ["focus", "line-strong", "primary"]) {
    for (const bg of ["paper", "card"]) {
      const ratio = contrast(t[ui]!, t[bg]!);
      assert.ok(ratio >= 3, `--${ui} on --${bg} is ${ratio.toFixed(2)}:1`);
    }
  }
});
