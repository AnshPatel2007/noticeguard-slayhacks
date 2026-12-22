import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../engine/analyze.ts";
import { dueDate, type Plan } from "../engine/plan/types.ts";
import { addDays } from "../engine/dates/civil.ts";
import { EXAMPLES, daysFrom, noticeDateFor, type ExampleId } from "./letters.ts";

// The examples are what most people (and judges) try first, so each must give a clean, correct
// plan on any day of the year: the expected kind of letter, the expected main date, no "please
// check" on it, and nothing to ask.
const EXPECT: Record<ExampleId, { type: Plan["type"]; roles: string[]; status?: Plan["status"] }> = {
  documents: { type: "documents", roles: ["respondBy"] },
  adverse: { type: "adverse", roles: ["keepBenefitsBy", "respondBy"] },
  interview: { type: "interview", roles: ["respondBy"] },
  work: { type: "work", roles: ["respondBy"] },
  denied: { type: "denied", roles: ["reopenBy"] },
  renewalEs: { type: "renewal", roles: ["renewalDue"] },
  scam: { type: "scam", roles: [], status: "caution" },
};

// Every day of a full year, plus the days around the holidays and month ends.
const DAYS: string[] = [];
for (let i = 0; i < 366; i++) DAYS.push(addDays("2026-12-01", i));

for (const example of EXAMPLES) {
  test(`example "${example.id}" gives a clean plan on every day of the year`, () => {
    const failures: string[] = [];
    for (const today of DAYS) {
      const raw = example.text(today);
      const { plan } = analyze({ lang: example.lang, pages: [{ n: 1, source: "example", raw }] }, {}, { today });
      const want = EXPECT[example.id];
      const primary = plan.dates.find((d) => d.id === plan.primaryDateId);
      const problems: string[] = [];
      if (plan.type !== want.type) problems.push(`type ${plan.type}`);
      if (want.status && plan.status !== want.status) problems.push(`status ${plan.status}`);
      if (plan.questions.some((q) => q.blocking)) problems.push("asks a blocking question");
      if (want.roles.length) {
        if (!primary) problems.push("no main date");
        else {
          if (!want.roles.includes(primary.role)) problems.push(`main date role ${primary.role}`);
          if (primary.certainty !== "sure") problems.push(`main date needs checking: ${primary.checkReasons.join(",")}`);
          if (daysFrom(today, dueDate(primary)) < 1) problems.push(`main date not ahead: ${dueDate(primary)}`);
        }
      }
      if (example.program && !plan.programs.includes(example.program)) problems.push(`programs ${plan.programs.join(",")}`);
      const notice = plan.dates.find((d) => d.role === "noticeDate");
      if (example.id !== "scam" && notice?.iso !== noticeDateFor(today)) problems.push(`notice date ${notice?.iso}`);
      if (problems.length) failures.push(`${today}: ${problems.join("; ")}`);
    }
    assert.deepEqual(failures.slice(0, 8), [], `${failures.length} failing days`);
  });
}

test("the adverse example's keep-benefits date is the day before coverage ends", () => {
  const today = "2026-12-14";
  const raw = EXAMPLES.find((e) => e.id === "adverse")!.text(today);
  const { plan } = analyze({ lang: "en", pages: [{ n: 1, source: "example", raw }] }, {}, { today });
  const keep = plan.dates.find((d) => d.role === "keepBenefitsBy")!;
  assert.equal(keep.iso, "2026-12-31");
  assert.equal(dueDate(keep), "2026-12-30");
  assert.ok(plan.rights.some((r) => r.id === "mcdContinued"));
});

test("the Spanish renewal example reads 'antes del 15' as act by the 14th", () => {
  const today = "2026-12-14";
  const raw = EXAMPLES.find((e) => e.id === "renewalEs")!.text(today);
  const { plan } = analyze({ lang: "es", pages: [{ n: 1, source: "example", raw }] }, {}, { today });
  const due = plan.dates.find((d) => d.id === plan.primaryDateId)!;
  assert.equal(due.iso, "2027-01-15");
  assert.equal(dueDate(due), "2027-01-14");
});
