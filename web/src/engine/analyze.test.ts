import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "./analyze.ts";
import type { Letter } from "./types.ts";
import type { Plan } from "./plan/types.ts";

// Hand-written miniature letters for unit tests; they are NOT evaluation letters.
const TODAY = "2026-12-13";
const letter = (raw: string, lang: "en" | "es" = "en"): Letter => ({ lang, pages: [{ n: 1, source: "paste", raw }] });
const plan = (raw: string, answers = {}, today = TODAY): Plan => analyze(letter(raw), answers, { today }).plan;
const primary = (p: Plan) => p.dates.find((d) => d.id === p.primaryDateId);
const rightIds = (p: Plan) => p.rights.map((r) => r.id);

const SNAP_DENIAL = `Department of Social Services
Date: December 10, 2026
Case Number: 0042-7781

NOTICE OF DENIAL
Your application for SNAP benefits dated November 20, 2026 has been denied.
Reason: We did not receive proof of your income.
Questions? Call your local office at (518) 555-0142.

YOUR RIGHTS
If you disagree with this decision, you can ask for a fair hearing. Call (518) 555-0150 to ask for a hearing.`;

test("a SNAP denial: no continued benefits, a labelled 90-day hearing estimate, and a hearing step", () => {
  const p = plan(SNAP_DENIAL);
  assert.equal(p.type, "denied");
  assert.deepEqual(p.programs, ["snap"]);
  assert.ok(p.flags.includes("procedural"));
  assert.equal(p.headline.key, "headline.denied.procedural");
  assert.ok(!rightIds(p).includes("snapContinued"), "continued benefits never apply to a denial");
  assert.ok(rightIds(p).includes("snapHearing"));
  const hearing = p.dates.find((d) => d.role === "hearingBy")!;
  assert.equal(hearing.basis, "rule");
  assert.equal(hearing.iso, "2027-03-10");
  assert.ok(p.steps.some((s) => s.id === "askHearing" && s.actions.some((a) => a.kind === "hearing")));
  assert.deepEqual(p.caseIds, [{ label: "Case Number", value: "0042-7781" }]);
  const askHearing = p.steps.find((s) => s.id === "askHearing")!;
  assert.ok(askHearing.actions.some((a) => a.kind === "call" && a.digits === "5185550150"), "the hearing line is used to ask for a hearing");
});

test("a Medicaid denial never gets a computed hearing deadline", () => {
  const p = plan(SNAP_DENIAL.replace("SNAP benefits", "Medicaid"));
  assert.deepEqual(p.programs, ["medicaid"]);
  assert.ok(!p.dates.some((d) => d.role === "hearingBy"), "no computed Medicaid hearing date");
  assert.ok(rightIds(p).includes("mcdHearing"));
});

test("a SNAP reduction before its effective date shows continued benefits with repayment", () => {
  const p = plan(`Notice of Case Action
Date: December 10, 2026
Your SNAP benefits will be reduced from $291 to $95 a month starting January 1, 2027 because your income went up.
If you ask for a fair hearing before January 1, 2027, your benefits will continue until the hearing decision.
Call us at (518) 555-0142.`);
  assert.equal(p.type, "adverse");
  assert.equal(p.headline.key, "headline.adverse.reduce");
  assert.equal(primary(p)!.role, "keepBenefitsBy");
  assert.equal(primary(p)!.iso, "2027-01-01", "the letter's own date stays as evidence");
  assert.equal(primary(p)!.actBy, "2026-12-31", "'before January 1' means the last day to ask is December 31");
  assert.ok(rightIds(p).includes("snapContinued"));
  assert.ok(p.steps.some((s) => s.id === "decideContinue"));
});

test("a deadline that falls on a holiday is flagged, but never moved", () => {
  const p = plan(`Date: December 10, 2026
Please send proof of your income for your SNAP case by January 1, 2027.`);
  const due = p.dates.find((d) => d.role === "respondBy")!;
  assert.equal(due.iso, "2027-01-01");
  assert.equal(due.closed?.kind, "holiday");
  assert.equal(due.closed?.before, "2026-12-31");
});

test("after a Medicaid change date has passed, the reinstatement window replaces continued coverage", () => {
  const raw = `Date: December 1, 2026
Your Medicaid coverage will end on December 11, 2026 because your income is over the limit.`;
  const p = plan(raw, {}, "2026-12-13");
  assert.ok(!rightIds(p).includes("mcdContinued"));
  assert.ok(rightIds(p).includes("mcdReinstate"));
  const later = plan(raw, {}, "2026-12-30");
  assert.ok(!rightIds(later).includes("mcdReinstate"), "more than 10 days after the change date");
});

test("a SNAP closure for a renewal that wasn't finished offers a late renewal, not continued benefits", () => {
  const p = plan(`NOTICE OF ACTION
Date: December 10, 2026
Your SNAP case will close on December 31, 2026.
Reason: You did not complete your recertification.`);
  assert.equal(p.type, "adverse");
  assert.ok(!rightIds(p).includes("snapContinued"));
  assert.ok(rightIds(p).includes("snapLateRecert"));
});

test("a documents request lists the papers and uses the respond-by date", () => {
  const p = plan(`Request for Information
Date: December 10, 2026
We need more information to decide your SNAP application. Please send the following by January 4, 2027:
• Pay stubs for the last 30 days
• A copy of your lease
Questions? Call (518) 555-0142.`);
  assert.equal(p.type, "documents");
  assert.equal(primary(p)!.role, "respondBy");
  assert.equal(primary(p)!.iso, "2027-01-04");
  assert.deepEqual(p.documents.map((d) => d.text), ["Pay stubs for the last 30 days", "A copy of your lease"]);
  assert.ok(rightIds(p).includes("snapVerification10"));
  assert.equal(p.status, "action");
  assert.ok(p.asks.length >= 1);
});

test("a check-box form only counts the boxes that are marked", () => {
  const p = plan(`VERIFICATION CHECKLIST
Date: 12/10/2026
We need the papers checked below by 01/04/2027.
[X] Proof of income
[ ] Proof of rent
[X] Photo ID
[?] Utility bill`);
  assert.deepEqual(p.documents.map((d) => [d.text, d.mark]), [["Proof of income", "checked"], ["Photo ID", "checked"], ["Utility bill", "unclear"]]);
});

test("a deadline three days away is urgent; a person's fixed date wins and is marked theirs", () => {
  const raw = `Date: December 10, 2026
Please send proof of your income for your SNAP case by December 16, 2026.`;
  const p = plan(raw);
  assert.equal(p.status, "urgent");
  const id = primary(p)!.id;
  const fixed = plan(raw, { dates: { [id]: "2026-12-30" } });
  assert.equal(primary(fixed)!.iso, "2026-12-30");
  assert.equal(primary(fixed)!.basis, "person");
  assert.equal(fixed.status, "action");
});

test("confirming or correcting a 'before' date keeps the day before as the last day", () => {
  const raw = `Date: December 10, 2026
Please send proof of your income for your SNAP case before January 9, 2027.`;
  const p = plan(raw);
  const d = primary(p)!;
  assert.equal(d.iso, "2027-01-09");
  assert.equal(d.actBy, "2027-01-08");
  const confirmed = primary(plan(raw, { dates: { [d.id]: "2027-01-09" } }))!;
  assert.equal(confirmed.actBy, "2027-01-08");
  assert.equal(confirmed.basis, "stated");
  assert.equal(confirmed.confirmed, true);
  const corrected = primary(plan(raw, { dates: { [d.id]: "2027-01-12" } }))!;
  assert.equal(corrected.iso, "2027-01-12");
  assert.equal(corrected.actBy, "2027-01-11");
  assert.equal(corrected.basis, "person");
});

test("correcting a change date moves the keep-benefits date worked out from it", () => {
  const raw = `Date: December 10, 2026
NOTICE OF ACTION
Your SNAP benefits will be reduced starting January 15, 2027.
You can ask for a fair hearing within 90 days.`;
  const p = plan(raw);
  const keep = p.dates.find((d) => d.role === "keepBenefitsBy")!;
  assert.ok(keep.derivedFrom);
  assert.equal(keep.actBy, "2027-01-14");
  const moved = plan(raw, { dates: { [keep.derivedFrom!]: "2027-01-20" } }).dates.find((d) => d.role === "keepBenefitsBy")!;
  assert.equal(moved.actBy, "2027-01-19");
  assert.equal(moved.confirmed, true);
});

test("when the person picks one of two conflicting dates, the other stops being a deadline", () => {
  const raw = `Date: December 10, 2026
Please send your SNAP pay stubs by January 4, 2027.
The papers listed above must be received by January 8, 2027.`;
  const p = plan(raw);
  const later = p.dates.find((d) => d.iso === "2027-01-08")!;
  const picked = plan(raw, { dates: { [later.id]: "2027-01-08" } });
  assert.equal(primary(picked)!.iso, "2027-01-08");
  assert.equal(picked.dates.find((d) => d.iso === "2027-01-04")!.superseded, true);
  assert.ok(!picked.questions.some((q) => q.kind === "pickDate"));
});

test("conflicting deadlines raise a blocking question with both dates", () => {
  const p = plan(`Date: December 10, 2026
Please send your SNAP pay stubs by January 4, 2027.
The papers listed above must be received by January 8, 2027.`);
  const q = p.questions.find((x) => x.kind === "pickDate");
  assert.ok(q && q.kind === "pickDate");
  assert.deepEqual(q.options.map((o) => o.iso), ["2027-01-04", "2027-01-08"]);
});

test("'we couldn't find' items appear only after the person confirms all pages", () => {
  const raw = `Date: December 10, 2026
Your Medicaid coverage will end on January 31, 2027 because your income is over the limit.`;
  assert.deepEqual(plan(raw).missing, []);
  assert.ok(plan(raw).questions.some((q) => q.kind === "allPages"));
  assert.deepEqual(plan(raw, { allPages: true }).missing.sort(), ["continuedBenefits", "hearingRight", "officePhone"]);
});

test("an overpayment letter escalates to legal help", () => {
  const p = plan(`NOTICE OF OVERPAYMENT
Our records show you received more SNAP benefits than you should have. You owe $1,240.
We may refer this case for an intentional program violation.`);
  assert.equal(p.type, "overpayment");
  assert.equal(p.legalHelp.urgent, true);
  assert.ok(rightIds(p).includes("snapClaim"));
});

test("a scam message gets a caution plan with no rights and no deadlines to act on", () => {
  const p = plan(`URGENT: Your SNAP EBT card is locked. Pay a $50 processing fee with a gift card and text back your PIN within 24 hours.`);
  assert.equal(p.type, "scam");
  assert.equal(p.status, "caution");
  assert.deepEqual(p.rights, []);
  assert.deepEqual(p.steps.map((s) => s.id), ["scamDont", "scamCall"]);
});

test("a letter about something else gets the 'other' plan with its dates and phone numbers", () => {
  const p = plan(`Your electric service will be disconnected on January 20, 2027 unless you pay $210. Call 1-800-555-0199.`);
  assert.equal(p.type, "other");
  assert.equal(p.status, "info");
  assert.equal(primary(p)?.iso, "2027-01-20");
});

test("a state's own program name is used in the headline", () => {
  const p = plan(`Date: December 10, 2026
Your CalFresh benefits will stop on January 31, 2027 because your income is over the limit.
County of Los Angeles, Los Angeles, CA 90012`);
  assert.equal(p.headline.params?.program, "CalFresh");
  assert.equal(p.state, "CA");
});

test("'may be available' is information, not something the letter asks you to do", () => {
  const p = plan(`Date: December 10, 2026
Your SNAP benefits will be reduced starting January 15, 2027.
Free legal help may be available.
Please be available for a phone call on January 5, 2027.`);
  const asks = p.asks.map((a) => a.quote);
  assert.ok(!asks.some((q) => q.includes("legal help")));
  assert.ok(asks.some((q) => q.includes("Please be available")));
});
