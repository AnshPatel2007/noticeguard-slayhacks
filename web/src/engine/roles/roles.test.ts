import { test } from "node:test";
import assert from "node:assert/strict";
import { buildView } from "../text/view.ts";
import { sentences } from "../text/sentences.ts";
import { findDates } from "../dates/find.ts";
import { findDays } from "../extract/numbers.ts";
import { assignRoles, daysLeft, type DatedFact } from "./roles.ts";

function roles(text: string, anchor = "2026-12-13"): DatedFact[] {
  const view = buildView(text);
  return assignRoles([{ view, dates: findDates(view, { anchor }), days: findDays(view), sentences: sentences(view) }]);
}
const pick = (facts: DatedFact[]) => facts.map((f) => [f.role, f.iso, f.certainty]);

test("the letter's own date, a respond-by deadline and an effective date", () => {
  const facts = roles(`Date: December 10, 2026

Your SNAP benefits will stop on February 1, 2027.
Please send these papers by January 4, 2027.`);
  assert.deepEqual(pick(facts), [
    ["noticeDate", "2026-12-10", "sure"],
    ["effective", "2027-02-01", "sure"],
    ["respondBy", "2027-01-04", "sure"],
  ]);
});

test("an interview appointment keeps its time", () => {
  const [f] = roles("Your phone interview is on Tuesday, January 12, 2027 at 10:00 a.m.");
  assert.equal(f!.role, "appointment");
  assert.equal(f!.time, "10:00");
  assert.equal(f!.certainty, "sure");
});

test("a keep-your-benefits deadline is told apart from a general hearing deadline", () => {
  const facts = roles(`Date: December 10, 2026
If you ask for a fair hearing before January 31, 2027, your benefits will continue until the hearing decision.`);
  assert.deepEqual(pick(facts).slice(1), [["keepBenefitsBy", "2027-01-31", "sure"]]);
});

test("a window counted from the letter's date is computed, with its math", () => {
  const facts = roles(`Notice Date: 12/10/2026
You have 90 days from the date of this notice to ask for a fair hearing.`);
  const hearing = facts.find((f) => f.role === "hearingBy")!;
  assert.equal(hearing.iso, "2027-03-10");
  assert.equal(hearing.basis, "relative");
  assert.deepEqual(hearing.math, { days: 90, unit: "calendar", from: "2026-12-10", fromRole: "noticeDate" });
  assert.equal(hearing.certainty, "sure");
});

test("a window counted from when the letter arrives can only be estimated, so it is 'check'", () => {
  const facts = roles(`Date: December 10, 2026
Send us proof of your income within 10 days after you receive this notice.`);
  const due = facts.find((f) => f.role === "respondBy")!;
  assert.equal(due.iso, "2026-12-20");
  assert.equal(due.certainty, "check");
  assert.ok(due.checkReasons.includes("countedFromReceipt"));
});

test("two different deadlines for the same thing are both marked as a conflict", () => {
  const facts = roles(`Date: December 10, 2026
Please send your pay stubs by January 4, 2027.
The papers listed above must be received by January 8, 2027.`);
  const due = facts.filter((f) => f.role === "respondBy");
  assert.equal(due.length, 2);
  for (const f of due) {
    assert.equal(f.certainty, "check");
    assert.ok(f.checkReasons.includes("conflict"));
  }
});

test("a deadline without a year is 'check'", () => {
  const facts = roles(`Date: December 10, 2026
Return your form by January 8.`);
  const due = facts.find((f) => f.role === "respondBy")!;
  assert.equal(due.iso, "2027-01-08");
  assert.equal(due.certainty, "check");
  assert.ok(due.checkReasons.includes("yearInferred"));
});

test("the end of a benefit period is found in a 'from … through …' range", () => {
  const facts = roles(`Your certification period is January 1, 2027 through June 30, 2027.`);
  assert.equal(facts.find((f) => f.iso === "2027-06-30")!.role, "periodEnd");
});

test("Spanish cues work too", () => {
  const facts = roles(`Fecha: 10 de diciembre de 2026
Envíe los papeles antes del 4 de enero de 2027.`);
  assert.deepEqual(pick(facts), [
    ["noticeDate", "2026-12-10", "sure"],
    ["respondBy", "2027-01-04", "sure"],
  ]);
});

test("days left counts whole calendar days", () => {
  assert.equal(daysLeft({ iso: "2027-01-08" }, "2026-12-13"), 26);
  assert.equal(daysLeft({ iso: "2026-12-01" }, "2026-12-13"), -12);
});
