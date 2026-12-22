import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "./analyze.ts";
import { dueDate, type Plan } from "./plan/types.ts";
import { en } from "../i18n/en.ts";
import { es } from "../i18n/es.ts";

// Medicaid managed care: a health plan's decision is appealed to the plan first; the state fair
// hearing comes only after the plan upholds it (42 CFR 438.402(c), 438.408(f)). Hand-written letters.
const TODAY = "2026-12-14";
const plan = (raw: string): Plan => analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw }] }, {}, { today: TODAY }).plan;
const primary = (p: Plan) => p.dates.find((d) => d.id === p.primaryDateId);

const PLAN_DENIAL = `SUNRISE HEALTH PLAN
A Medicaid managed care plan
Date: December 10, 2026
Member ID: 88412-03

NOTICE OF ADVERSE BENEFIT DETERMINATION
We denied your request for prior authorization for physical therapy. Our reason: the records do not show it is medically necessary.
You can appeal to your health plan within 60 days of the date of this notice. Call Member Services at (217) 555-0160 or write to us.
If you need help, call Lakeview Legal Services at (217) 555-0185.`;

test("a health plan's denial: appeal to the plan, with its own date, rights and steps", () => {
  const p = plan(PLAN_DENIAL);
  assert.ok(p.flags.includes("managedCare"));
  assert.equal(p.headline.key, "headline.managedCare");
  assert.ok(!p.questions.some((q) => q.kind === "pickType"), "no need to ask what kind of letter");
  const due = primary(p)!;
  assert.equal(due.role, "planAppealBy");
  assert.equal(dueDate(due), "2027-02-08"); // 60 days from the notice date, as the letter says
  assert.equal(due.label.key, "date.planAppealBy");
  assert.deepEqual(p.rights.map((r) => r.id).sort(), ["mcdPlanAppeal", "mcdPlanThenHearing"]);
  assert.equal(p.steps[0]!.id, "planAppeal");
  assert.ok(!p.steps.some((s) => s.actions.some((a) => a.kind === "hearing")), "no state fair-hearing request for a plan decision");
  assert.ok(p.legalHelp.urgent);
});

test("an enrollment letter that mentions a health plan is not a plan decision", () => {
  const p = plan(`STATE MEDICAID PROGRAM
Date: December 10, 2026
Welcome to Medicaid. You must choose a health plan by January 15, 2027. If you do not choose, we will choose a health plan for you.
Call (217) 555-0160 with questions.`);
  assert.ok(!p.flags.includes("managedCare"));
  assert.ok(!p.legalHelp.reasons.includes("managedCare"), "no urgent legal-help escalation for enrollment");
});

test("a state's own termination keeps the state fair-hearing right, even if it mentions a health plan", () => {
  const p = plan(`STATE MEDICAID PROGRAM
Date: December 10, 2026
NOTICE OF ACTION
Your Medicaid coverage will end on January 31, 2027 because your income is over the limit. Your health plan membership will also end.
You can ask for a fair hearing within 90 days of the date of this notice.`);
  assert.ok(!p.flags.includes("managedCare"));
  assert.ok(p.rights.some((r) => r.id === "mcdHearing"));
});

const PLAN_REDUCTION = `SUNRISE HEALTH PLAN
A Medicaid managed care plan
Date: December 10, 2026
Member ID: 88412-03

NOTICE OF ADVERSE BENEFIT DETERMINATION
We are reducing your home health aide hours from 20 hours a week to 10 hours a week, starting January 4, 2027. Our reason: the records do not show you need more hours.
You can appeal to your health plan within 60 days of the date of this notice. Call Member Services at (217) 555-0160 or write to us.
If you want to keep getting the same services during your appeal, ask us within 10 days of the date of this notice or before January 4, 2027, whichever is later.`;

test("a health plan cutting care already approved: the right to keep it during the plan appeal, only while it can apply", () => {
  const p = plan(PLAN_REDUCTION);
  assert.ok(p.flags.includes("managedCare"));
  assert.equal(p.type, "adverse");
  const ids = p.rights.map((r) => r.id);
  assert.ok(ids.includes("mcdPlanContinue"), ids.join(","));
  assert.ok(!ids.includes("mcdContinued"), "never the state-hearing continuation rule for a plan decision");
  // The letter's last day to ask to keep the care comes first, as a neutral decision with a call button.
  assert.equal(primary(p)!.role, "keepBenefitsBy");
  assert.equal(p.steps[0]!.id, "planContinue");
  assert.ok(p.steps[0]!.actions.some((a) => a.kind === "call" && a.digits === "2175550160"));
  const right = p.rights.find((r) => r.id === "mcdPlanContinue")!;
  assert.ok(right.citations.some((c) => c.title === "42 CFR 438.420(d)"), "the repayment rule is cited");
  // After the change date and more than 10 days after the letter's date, it can no longer apply.
  const late = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: PLAN_REDUCTION }] }, {}, { today: "2027-01-12" }).plan;
  assert.ok(!late.rights.some((r) => r.id === "mcdPlanContinue"));
  // A denial of a new request is not a cut to approved care.
  assert.ok(!plan(PLAN_DENIAL).rights.some((r) => r.id === "mcdPlanContinue"));
});

test("the keep-the-care right is never hidden because the printed dates have passed: it says it may have passed, and to call now", () => {
  const late = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: PLAN_REDUCTION }] }, {}, { today: "2027-01-12" }).plan;
  const ids = late.rights.map((r) => r.id);
  assert.ok(ids.includes("mcdPlanContinueLate"), ids.join(","));
  assert.ok(!ids.includes("mcdPlanContinue"));
  const step = late.steps.find((s) => s.id === "planContinueLate")!;
  assert.ok(step, late.steps.map((s) => s.id).join(","));
  assert.ok(step.actions.some((a) => a.kind === "call"), "call the plan now");
  assert.equal(step.dateId, undefined, "no date that may be wrong");
});

test("the keep-the-care right cites every condition of 42 CFR 438.420(b), both timing options and the state-policy repayment rule", () => {
  const p = plan(PLAN_REDUCTION);
  const titles = p.rights.find((r) => r.id === "mcdPlanContinue")!.citations.map((c) => c.title);
  for (const t of ["42 CFR 438.420(b)(1)", "42 CFR 438.420(b)(2)", "42 CFR 438.420(b)(3)", "42 CFR 438.420(b)(4)", "42 CFR 438.420(b)(5)", "42 CFR 438.420(a)(i)", "42 CFR 438.420(a)(ii)", "42 CFR 438.420(d)"]) {
    assert.ok(titles.includes(t), `missing ${t}`);
  }
  assert.ok(p.rights.find((r) => r.id === "mcdPlanContinue")!.citations.find((c) => c.title === "42 CFR 438.420(d)")!.excerpt.includes("state's usual policy on recoveries"));
  const appeal = p.rights.find((r) => r.id === "mcdPlanAppeal")!;
  assert.ok(appeal.citations.some((c) => c.title === "42 CFR 438.410(a)"), "the fast appeal is sourced");
  const hearing = p.rights.find((r) => r.id === "mcdPlanThenHearing")!;
  for (const t of ["42 CFR 438.420(c)(2)", "42 CFR 438.402(c)(1)(i)(A)"]) assert.ok(hearing.citations.some((c) => c.title === t), `missing ${t}`);
});

const PLAN_RESOLUTION = `SUNRISE HEALTH PLAN
A Medicaid managed care plan
Date: January 20, 2027
NOTICE OF APPEAL RESOLUTION
We reviewed your appeal about your home health aide hours. We are upholding our decision to reduce your hours to 10 hours a week.
You may ask for a State fair hearing within 120 days of the date of this notice. Call the State Fair Hearings Office at (217) 555-0170.
If your services continued during your appeal and you want them to continue during the State fair hearing, you must ask for the hearing and for continued services within 10 days of the date of this notice.`;

test("a plan's appeal decision: the state hearing next, with the separate 10-day deadline to keep the care", () => {
  const p = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: PLAN_RESOLUTION }] }, {}, { today: "2027-01-22" }).plan;
  assert.ok(p.flags.includes("planResolution"));
  assert.equal(p.headline.key, "headline.planResolution");
  const ids = p.steps.map((s) => s.id);
  assert.deepEqual(ids.slice(0, 2), ["keepCareForHearing", "stateHearingAfterPlan"]);
  const due = (id: string) => { const s = p.steps.find((x) => x.id === id)!; const d = p.dates.find((x) => x.id === s.dateId); return d && dueDate(d); };
  assert.equal(due("stateHearingAfterPlan"), "2027-05-20", "120 days, as the letter says");
  assert.ok(!p.dates.some((d) => d.role === "planAppealBy"), "not another plan appeal");
  const rights = p.rights.map((r) => r.id);
  assert.ok(rights.includes("mcdPlanThenHearing"));
  assert.ok(!rights.includes("mcdPlanAppeal") && !rights.includes("mcdPlanContinue") && !rights.includes("mcdPlanContinueLate"));
  assert.ok(p.steps.find((s) => s.id === "stateHearingAfterPlan")!.actions.some((a) => a.kind === "call" && a.digits === "2175550170"));
});

test("a plan that also covers Medicare says its rules may differ, instead of guidance that may not fit", () => {
  const p = plan(PLAN_DENIAL.replace("A Medicaid managed care plan", "A Medicare and Medicaid plan"));
  assert.ok(p.rights.some((r) => r.id === "mcdPlanIntegrated"));
  assert.ok(!plan(PLAN_DENIAL).rights.some((r) => r.id === "mcdPlanIntegrated"));
});

test("plan guidance never triggers on private insurance, unrelated documents or a fully favorable decision", () => {
  const privateInsurer = plan(`BLUEPEAK HEALTH INSURANCE COMPANY
Date: December 10, 2026
NOTICE OF ADVERSE BENEFIT DETERMINATION
Your employer-sponsored health plan denied your claim for an MRI. You may file an internal appeal within 180 days. If we uphold our decision, you may ask for an external review by an independent review organization.`);
  assert.ok(!privateInsurer.flags.includes("managedCare"));
  assert.ok(!privateInsurer.rights.some((r) => r.id.startsWith("mcd")), "no Medicaid rights for private insurance");
  const receipt = plan(`CORNER PHARMACY
Receipt 12/10/2026
Your health plan denied coverage for this item, so you paid the full price of $12.40.`);
  assert.ok(!receipt.flags.includes("managedCare"));
  const favorable = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: PLAN_RESOLUTION.replace(/We are upholding[^.]*\./, "We have reversed our decision. Your hours will stay at 20 hours a week.").replace(/You may ask[\s\S]*$/, "") }] }, {}, { today: "2027-01-22" }).plan;
  assert.ok(favorable.flags.includes("planFavorable"));
  assert.equal(favorable.headline.key, "headline.planFavorable");
  assert.deepEqual(favorable.rights, [], "nothing to appeal");
  assert.ok(!favorable.steps.some((s) => /Hearing|Appeal|keepCare/.test(s.id)));
  // Partly favorable is still an adverse decision.
  const partly = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: PLAN_RESOLUTION.replace(/We are upholding[^.]*\./, "We approved part of your request: 15 hours a week, not 20.") }] }, {}, { today: "2027-01-22" }).plan;
  assert.ok(partly.flags.includes("planResolution") && !partly.flags.includes("planFavorable"));
});

test("plan and continuation wording keeps the rules' exact terms, in English and Spanish", () => {
  // 42 CFR 438.420(a): "on or before" the effective date, so the Spanish is inclusive too.
  for (const key of ["right.mcdPlanContinue.body", "right.mcdPlanContinueLate.body"] as const) {
    assert.ok(es[key].includes("a más tardar en la fecha del cambio") && !es[key].includes("antes de la fecha del cambio"), key);
    assert.ok(en[key].includes("10 calendar days") && en[key].includes("authorized provider") && en[key].includes("already approved"), key);
  }
  // 42 CFR 431.230(a): "before the date of action" stays exclusive for the state's own hearings.
  assert.ok(es["right.mcdContinued.body"].includes("antes de la fecha"));
  assert.ok(en["right.mcdContinued.body"].includes("at the hearing") && en["right.mcdContinued.body"].includes("in writing"));
  assert.ok(en["right.mcdPlanAppeal.body"].includes("60 calendar days") && en["right.mcdPlanAppeal.body"].includes("physical or mental health"));
  assert.ok(en["right.mcdPlanThenHearing.body"].includes("90 and no more than 120 calendar days") && en["right.mcdPlanThenHearing.body"].includes("10 calendar days"));
  assert.ok(en["summary.planResolution"].includes("ask to keep the service, both within 10 calendar days"));
  assert.ok(es["summary.planResolution"].includes("ambas cosas dentro de los 10 días calendario"));
  assert.ok(en["right.snapContinued.body"].includes("not all of your benefits") && en["right.snapContinued.body"].includes("exceptions"));
});
