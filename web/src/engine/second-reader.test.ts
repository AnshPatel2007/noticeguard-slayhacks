import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "./analyze.ts";
import { buildSecondReaderPrompt, checkSecondReading } from "./second-reader.ts";
import type { Letter } from "./types.ts";

const TODAY = "2026-12-14";
const letter: Letter = { lang: "en", pages: [{ n: 1, source: "paste", raw: `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Date: December 10, 2026
We need proof of your income. Please send it by January 14, 2027.
Your benefits started on November 1, 2026.
Bring your ID to the office no later than January 20 2027 at the latest, please.` }] };
const plan = analyze(letter, {}, { today: TODAY }).plan;
const prompt = buildSecondReaderPrompt(letter);
const sentenceWith = (text: string) => prompt.sentences.find((s) => s.text.includes(text))!.n;
const answer = (items: object[]) => JSON.stringify({ deadlines: items });

test("the prompt numbers every sentence and asks for a strict JSON shape", () => {
  assert.ok(prompt.sentences.length >= 4);
  assert.match(prompt.user, /^1\. /);
  assert.deepEqual((prompt.schema as { required: string[] }).required, ["deadlines"]);
});

test("a date the plan already treats as a deadline adds nothing (agreement never adds confidence)", () => {
  const r = checkSecondReading(answer([{ sentence: sentenceWith("send it by"), date: "2027-01-14", action: "send proof" }]), prompt, plan, letter, TODAY);
  assert.deepEqual(r, { flags: [], agreed: 1, discarded: 0 });
});

test("a date written in the cited sentence that the plan missed as a deadline becomes a flag", () => {
  // Simulate a rules miss: the plan sees January 20 only as "also in your letter".
  const missed = { ...plan, dates: plan.dates.map((d) => (d.iso === "2027-01-20" ? { ...d, role: "other" as const, actBy: undefined } : d)) };
  const r = checkSecondReading(answer([{ sentence: sentenceWith("Bring your ID"), date: "2027-01-20", action: "bring ID" }]), prompt, missed, letter, TODAY);
  assert.equal(r.flags.length, 1);
  assert.equal(r.flags[0]!.iso, "2027-01-20");
  assert.equal(r.flags[0]!.sentence.n, sentenceWith("Bring your ID"));
});

test("a date that isn't in the cited sentence is thrown away, never shown", () => {
  const r = checkSecondReading(answer([
    { sentence: sentenceWith("send it by"), date: "2027-02-01", action: "made up" },
    { sentence: sentenceWith("benefits started"), date: "2027-01-14", action: "wrong sentence" },
    { sentence: 999, date: "2027-01-14", action: "no such sentence" },
  ]), prompt, plan, letter, TODAY);
  assert.deepEqual(r, { flags: [], agreed: 0, discarded: 3 });
});

test("junk answers are thrown away without breaking anything", () => {
  for (const junk of ["", "not json", "{\"deadlines\": \"soon\"}", "{\"deadlines\": [null, 5, {\"sentence\": \"2\"}]}"]) {
    const r = checkSecondReading(junk, prompt, plan, letter, TODAY);
    assert.equal(r.flags.length, 0, junk);
  }
});
