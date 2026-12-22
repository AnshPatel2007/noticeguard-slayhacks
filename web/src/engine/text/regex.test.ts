import { test } from "node:test";
import assert from "node:assert/strict";
import { unicodeRegExp } from "./regex.ts";

test("word boundaries work next to accented letters and in both directions", () => {
  const re = unicodeRegExp(String.raw`\b(no complet[oó]|falt[oó] a)\b[^.]{0,40}\bentrevista\b`);
  assert.ok(re.test("Usted no completó su entrevista."));
  assert.ok(!re.test("Usted no completóx su entrevista."));
  assert.ok(!re.test("Usted no completó su entrevistas."));
  const after = unicodeRegExp(String.raw`^[^.]{0,80}\b(sus beneficios (continuar[aá]n|seguir[aá]n))`);
  assert.ok(after.test(", sus beneficios continuarán hasta la decisión."));
});

test("a pattern with only plain letters keeps the native, fast boundary", () => {
  const re = unicodeRegExp(String.raw`\binterview\b`);
  assert.equal(re.flags.includes("u"), false);
  assert.ok(re.test("Your interview is on Monday"));
  assert.ok(!re.test("interviews"));
});
