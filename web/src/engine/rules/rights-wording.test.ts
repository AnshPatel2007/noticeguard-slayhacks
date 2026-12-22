import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../analyze.ts";
import { en } from "../../i18n/en.ts";
import { es } from "../../i18n/es.ts";
import { RIGHTS } from "./rights.ts";
import { citation } from "./citations.data.ts";

// The final AI-assisted rights review (2026-12-15): each right states its rule's own terms, in
// English and Spanish, and cites the provisions it relies on. Not a legal review.
const sources = (id: string) => RIGHTS.find((r) => r.id === id)!.citations.map((c) => citation(c).title);

test("SNAP renewal timing: the letter's date first; short periods and monthly reporting differ; inclusive Spanish (7 CFR 273.14(c))", () => {
  const b = en["right.snapRecertTimely.body"];
  assert.ok(b.startsWith("Use the date in your letter") && b.includes("one or two months") && b.includes("report every month"));
  assert.ok(es["right.snapRecertTimely.body"].includes("a más tardar el día 15") && !es["right.snapRecertTimely.title"].includes("antes del día 15"));
  for (const t of ["7 CFR 273.14(c)(1)", "7 CFR 273.14(c)(2)", "7 CFR 273.14(c)(3)"]) assert.ok(sources("snapRecertTimely").includes(t), t);
});

test("Medicaid reinstatement: 'may' within 10 days of the change, 'must' under all three conditions, counted from receipt (42 CFR 431.231)", () => {
  const b = en["right.mcdReinstate.body"];
  assert.ok(b.includes("may turn your coverage back on") && b.includes("must turn it back on") && b.includes("5 days after the date on it"));
  for (const t of ["42 CFR 431.231(a)", "42 CFR 431.231(c)", "42 CFR 431.231(c)(1)", "42 CFR 431.231(c)(2)", "42 CFR 431.231(c)(3)"]) assert.ok(sources("mcdReinstate").includes(t), t);
  // A short notice (dated Dec 28 for a Dec 31 change): on Jan 11, 11 days after the change, the
  // receipt-based window (Dec 28 + 5 + 10 = Jan 12) is still open, so the card is not hidden.
  const raw = `STATE MEDICAID PROGRAM
Date: December 28, 2026
NOTICE OF ACTION
Your Medicaid coverage will end on December 31, 2026 because your income is over the limit.
You can ask for a fair hearing within 90 days of the date of this notice.`;
  const on = (today: string) => analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw }] }, {}, { today }).plan.rights.some((r) => r.id === "mcdReinstate");
  assert.equal(on("2027-01-11"), true);
  assert.equal(on("2027-01-13"), false, "both windows have passed");
  assert.equal(on("2026-12-30"), false, "before the change date, the continued-coverage card applies instead");
});

test("SNAP reopening, late renewal, hearings and decisions state their full rules (7 CFR 273.10, 273.14(e), 273.15)", () => {
  assert.ok(en["right.snapReopen.body"].includes("by the date in your letter") && en["right.snapReopen.body"].includes("first asked for the proof"));
  assert.ok(sources("snapReopen").filter((t) => t === "7 CFR 273.10(g)(1)(ii)").length === 2);
  const late = en["right.snapLateRecert.body"];
  assert.ok(late.includes("If you are eligible") && late.includes("a step was missing") && late.includes("office caused the delay"));
  for (const t of ["7 CFR 273.14(e)(1)", "7 CFR 273.14(e)(2)", "7 CFR 273.14(e)(3)"]) assert.ok(sources("snapLateRecert").includes(t), t);
  assert.ok(en["right.snapHearing.body"].includes("action or loss of benefits") && en["right.snapHearing.body"].includes("at any time to dispute how much you get"));
  assert.ok(en["right.snapDecision60.body"].includes("After the state gets your hearing request") && en["right.snapDecision60.body"].includes("postpone"));
  assert.ok(sources("snapDecision60").includes("7 CFR 273.15(c)(4)"));
});

test("Medicaid reconsideration and work-rule exemptions are qualified, not assumed (42 CFR 435.916, CMS guidance)", () => {
  assert.ok(en["right.mcdReconsider.body"].includes("or information") && en["right.mcdReconsider.body"].includes("may allow longer"));
  const w = en["right.mcdWorkExempt.body"];
  assert.ok(w.includes("only some adults") && w.includes("19 to 64") && w.includes("may not list them all") && w.includes("Your state decides"));
  assert.ok(RIGHTS.find((r) => r.id === "mcdWorkExempt")!.citations.includes("cms-ce-population"));
});

test("plan appeal wording: inclusive Spanish deadline, repayment only for kept care, no guarantee from asking (42 CFR 438.420)", () => {
  assert.ok(es["summary.planResolution"].includes("a más tardar en la fecha límite que da su carta") && !es["summary.planResolution"].includes("antes del plazo"));
  assert.ok(en["summary.planResolution"].includes("Other conditions also apply"));
  for (const key of ["right.mcdPlanContinue.body", "right.mcdPlanContinueLate.body"] as const) {
    assert.ok(en[key].includes("only because the service was kept during the appeal"), key);
    assert.ok(es[key].includes("solo porque se mantuvo el servicio"), key);
  }
  assert.ok(en["step.keepCareForHearing"].startsWith("If the service was kept during your appeal"));
  assert.ok(en["right.mcdPlanThenHearing.body"].includes("can still stop if the hearing decision goes against you"));
  assert.ok(en["right.mcdContinued.body"].includes("only because your coverage stayed the same"));
});
