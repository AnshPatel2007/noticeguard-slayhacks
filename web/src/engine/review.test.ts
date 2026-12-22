import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "./analyze.ts";
import { dueDate, type Plan } from "./plan/types.ts";

// Regression tests from the adversarial review of Dec 14 (hand-written letters, not evaluation
// letters). Each one failed before its fix.
const TODAY = "2026-12-14";
const H = "STATE DEPARTMENT OF HUMAN SERVICES\nSupplemental Nutrition Assistance Program (SNAP)\nDate: December 10, 2026\n";
const plan = (raw: string): Plan => analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw }] }, {}, { today: TODAY }).plan;
const primary = (p: Plan) => p.dates.find((d) => d.id === p.primaryDateId);
const phones = (p: Plan) => p.phones.map((x) => [x.digits, x.label]);

test("a fax number never takes the label of the phone number after 'or call'", () => {
  assert.deepEqual(phones(plan(H + "Fax your documents to (217) 555-0143 or call (217) 555-0142.")),
    [["2175550143", "fax"], ["2175550142", "office"]]);
});

test("a case number shaped like a phone number is not a number to call", () => {
  const p = plan(H + "Case Number: 217-555-0123\nWe need your pay stubs. Call (217) 555-0142.");
  assert.deepEqual(phones(p), [["2175550142", "office"]]);
  assert.deepEqual(p.caseIds.map((c) => c.value), ["217-555-0123"]);
});

test("'(TTY: 711)' labels 711, not the main number before it", () => {
  assert.deepEqual(phones(plan(H + "Questions? Call us toll-free at 1-800-555-0199 (TTY: 711).")), [["8005550199", "office"], ["711", "tty"]]);
});

test("'no later than 5:00 p.m. on January 4' is a deadline on January 4, not an interview", () => {
  const d = primary(plan(H + "Please send your pay stubs no later than 5:00 p.m. on January 4, 2027."))!;
  assert.equal(d.role, "respondBy");
  assert.equal(dueDate(d), "2027-01-04");
  assert.equal(d.certainty, "sure");
});

test("a certification period written as a range ends on its second date", () => {
  const p = plan(H + "You are approved for SNAP. Your certification period is January 1, 2027 - June 30, 2027.");
  assert.equal(p.dates.find((d) => d.role === "periodEnd")?.iso, "2027-06-30");
});

test("'to stay the same during an appeal … before Jan 15' is the keep-benefits deadline, not the hearing deadline", () => {
  const p = plan(H + "NOTICE OF ACTION\nYour SNAP benefits will be reduced starting January 15, 2027. If you want your benefits to stay the same during an appeal, you must ask for a fair hearing within 10 days of the date of this notice or before January 15, 2027, whichever is later.");
  const keep = p.dates.find((d) => d.role === "keepBenefitsBy")!;
  assert.equal(dueDate(keep), "2027-01-14");
  assert.equal(keep.basis, "stated");
  // The general hearing window is not cut short to the keep-benefits date.
  assert.ok(p.dates.some((d) => d.role === "hearingBy" && d.iso === "2027-03-10"));
});

test("a scheduled interview comes first; 'if you cannot attend, call by…' goes on the can't-make-it step", () => {
  const p = plan(H + "Your interview is on Monday, January 4, 2027 at 9:00 AM. If you cannot attend, call us by Wednesday, December 30, 2026 at (217) 555-0142.");
  assert.equal(primary(p)!.role, "appointment");
  const cant = p.steps.find((s) => s.id === "cantMakeIt")!;
  assert.equal(p.dates.find((d) => d.id === cant.dateId)?.iso, "2026-12-30");
});

test("every upcoming deadline gets a step: papers due before an interview", () => {
  const p = plan(H + "We scheduled your SNAP interview for January 6, 2027 at 10:00 a.m. by phone. Before the interview, send proof of income by January 4, 2027.");
  const send = p.steps.find((s) => s.id === "sendDocuments");
  assert.ok(send, "send step");
  assert.equal(p.dates.find((d) => d.id === send!.dateId)?.iso, "2027-01-04");
});

test("a fraud finding is not called an overpayment, and shows no claim or 60-day right", () => {
  const p = plan(H + "NOTICE OF INTENTIONAL PROGRAM VIOLATION\nWe believe you broke SNAP rules on purpose. You may be disqualified from SNAP for 12 months. You have the right to an administrative disqualification hearing.");
  assert.equal(p.headline.key, "headline.ipv");
  assert.ok(p.legalHelp.urgent);
  assert.equal(p.steps[0]!.id, "overpaymentLegal");
  assert.ok(!p.rights.some((r) => r.id === "snapClaim" || r.id === "snapDecision60"));
});

test("an overpayment claim still shows its claim right", () => {
  const p = plan(H + "NOTICE OF OVERPAYMENT\nWe paid you too much SNAP. You owe $420. You can ask for a fair hearing within 90 days.");
  assert.ok(p.rights.some((r) => r.id === "snapClaim"));
});

test("a general duty to report changes never becomes a dated deadline", () => {
  const p = plan(H + "You are approved for SNAP. You must report changes in your income within 10 days of the change.");
  assert.ok(!p.dates.some((d) => d.role === "respondBy" || d.role === "reportBy"));
});

test("answering what kind of letter it is never removes the steps for the other thing it asks", () => {
  const raw = `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Date: December 10, 2026
It is time to renew your SNAP benefits. Send your renewal form by January 15, 2027.
You must also complete a phone interview. Your interview is scheduled for Thursday, January 21, 2027, at 9:00 AM.
If you cannot make it, call us at (217) 555-0142 before your interview.`;
  for (const type of ["renewal", "interview"] as const) {
    const p = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw }] }, { type }, { today: TODAY }).plan;
    const ids = p.steps.map((s) => s.id);
    assert.ok(ids.includes("sendRenewal"), `${type}: ${ids.join(",")}`);
    assert.ok(ids.includes("beReady"), `${type}: ${ids.join(",")}`);
  }
});

test("a labelled 'RENEWAL DUE DATE:' is a sure renewal deadline, not a weak cue", () => {
  const p = plan(`STATE MEDICAID PROGRAM
Date: December 10, 2026
Your benefits are due for renewal.
RENEWAL DUE DATE: January 15, 2027`);
  const due = p.dates.find((d) => d.iso === "2027-01-15")!;
  assert.equal(due.role, "renewalDue");
  assert.equal(due.certainty, "sure");
});

test("confirming a date printed twice for one purpose confirms both; 'before' that day is a different date", () => {
  const raw = `CITY POWER
Date: December 2, 2026
PAY BY: December 14, 2026
If we do not receive payment by December 14, 2026, your service may be disconnected.
Call us before December 14, 2026, to ask about a payment plan.`;
  const letter = { lang: "en" as const, pages: [{ n: 1, source: "paste" as const, raw }] };
  const first = analyze(letter, { type: "other" }, { today: TODAY }).plan;
  const payBy = first.dates.find((d) => d.role === "respondBy" && d.iso === "2026-12-14" && !d.actBy)!;
  const p = analyze(letter, { type: "other", dates: { [payBy.id]: payBy.iso } }, { today: TODAY }).plan;
  const same = p.dates.filter((d) => d.role === payBy.role && d.iso === "2026-12-14" && !d.actBy);
  assert.ok(same.length >= 1 && same.every((d) => d.confirmed), "every copy of the confirmed date is confirmed");
  assert.equal(same.length, 2, "PAY BY and 'by December 14' are the same date");
  const callBefore = p.dates.find((d) => d.actBy === "2026-12-13");
  assert.ok(callBefore, "'call us before December 14' is read as act by the 13th");
  assert.ok(!callBefore.confirmed, "'before December 14' is not confirmed as December 14");
});

test("a deadline counted from a letter date we can't find is kept in the letter's words and asked about, never guessed", () => {
  const raw = `GEORGIA DEPARTMENT OF HUMAN SERVICES
NOTICE OF DENIAL
Your application for Medicaid has been denied.
If you disagree with this decision, you have the right to request a hearing.
You must request a hearing within 30 days of the date of this notice.`;
  const letter = { lang: "en" as const, pages: [{ n: 1, source: "paste" as const, raw }] };
  const p = analyze(letter, {}, { today: TODAY }).plan;
  assert.equal(p.relativeDeadlines.length, 1);
  assert.match(p.relativeDeadlines[0]!.quote, /within 30 days of the date of this notice/);
  assert.ok(p.questions.some((q) => q.kind === "noticeDate"));
  assert.ok(!p.dates.some((d) => d.role === "hearingBy"), "no guessed date");
  // With the date the person reads on the letter, the deadline is counted from it.
  const a = analyze(letter, { noticeDate: "2026-11-23" }, { today: TODAY }).plan;
  const hearing = a.dates.find((d) => d.role === "hearingBy")!;
  assert.equal(dueDate(hearing), "2026-12-23");
  assert.equal(hearing.math?.from, "2026-11-23");
  assert.deepEqual(a.relativeDeadlines, []);
  assert.ok(!a.questions.some((q) => q.kind === "noticeDate"));
});

test("continued SNAP and Medicaid benefits cite their limits: benefit period, mass changes, law-or-policy issues", () => {
  const snap = plan(`STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Date: December 10, 2026
NOTICE OF ADVERSE ACTION
Your SNAP benefits will be reduced from $400 to $250 starting January 1, 2027.`);
  const sc = snap.rights.find((r) => r.id === "snapContinued")!.citations.map((c) => c.title);
  assert.ok(sc.includes("7 CFR 273.15(k)(2)(i)") && sc.includes("7 CFR 273.12(e)(6)"), sc.join(","));
  const mcd = plan(`STATE MEDICAID PROGRAM
Date: December 10, 2026
NOTICE OF ACTION
Your Medicaid coverage will end on January 31, 2027 because your income is over the limit.`);
  const mc = mcd.rights.find((r) => r.id === "mcdContinued")!.citations.map((c) => c.title);
  assert.ok(mc.includes("42 CFR 431.230(a)(1)") && mc.includes("42 CFR 431.230(a)(2)"), mc.join(","));
});

test("a print, fax or screen timestamp at the top or bottom of a page is never an appointment or the letter's date", () => {
  const header = plan(`12/15/26, 12:44 AM NoticeGuard practice letters for photo testing
STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)

December 1, 2026

Your interview is scheduled for January 5, 2027 at 9:00 AM. Call us if you cannot come.
Printed 12/15/2026 3:15 PM`);
  assert.ok(!header.dates.some((d) => d.iso === "2026-12-15" && d.role !== "other"), header.dates.map((d) => d.role + "@" + d.iso).join(" "));
  assert.equal(header.dates.find((d) => d.role === "noticeDate")?.iso, "2026-12-01", "the letter's own date keeps its place");
  assert.equal(header.dates.find((d) => d.role === "appointment")?.iso, "2027-01-05");
  const fax = plan(`12/15/2026 10:32 AM FAX FROM COUNTY DHS
STATE MEDICAID PROGRAM
Date: December 10, 2026
Your Medicaid coverage will end on January 31, 2027.`);
  assert.ok(!fax.dates.some((d) => d.iso === "2026-12-15" && d.role !== "other"));
  // A date and time that say what they are for stay what they are, even at the top, and a date
  // introduced by the line above ("…scheduled for:") is still the appointment.
  const introduced = plan(`STATE DEPARTMENT OF HUMAN SERVICES
Date: December 10, 2026
Your interview is scheduled for:
01/05/2027 9:00 AM`);
  assert.equal(introduced.dates.find((d) => d.iso === "2027-01-05")?.role, "appointment");
  const slip = plan(`Appointment: 12/20/2026 9:00 AM
STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Date: December 10, 2026
Please bring your pay stubs to your interview.`);
  assert.equal(slip.dates.find((d) => d.iso === "2026-12-20")?.role, "appointment");
});

test("a PDF page with no text (likely a scan) is reported, never silently dropped, and the plan isn't treated as complete", () => {
  const letter = { lang: "en" as const, pages: [
    { n: 1, source: "pdf-text" as const, raw: `STATE MEDICAID PROGRAM
Date: December 10, 2026
NOTICE OF ACTION
Your Medicaid coverage will end on January 31, 2027 because your income is over the limit.` },
    { n: 2, source: "pdf-text" as const, raw: "  " },
  ] };
  const p = analyze(letter, { allPages: true }, { today: TODAY }).plan;
  assert.deepEqual(p.reading.scannedPages, [2]);
  assert.deepEqual(p.missing, [], "never 'your letter doesn't say' when a page couldn't be read");
  assert.notEqual(p.status, "good");
});

test("a generic deadline whose words don't say what it is for is never trusted as a step's date", () => {
  const head = `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Date: December 10, 2026
We need proof of your income to finish your SNAP case. Please send pay stubs for the last 30 days.
`;
  const dateFor = (tail: string) => {
    const p = plan(head + tail);
    const s = p.steps.find((x) => x.id === "sendDocuments")!;
    return p.dates.find((d) => d.id === s.dateId)!;
  };
  // OCR lost the sentence's subject ("If you want a fair hearing about the denial of your…").
  const lost = dateFor("\n2 E- request for SNAP benefits, you must request it by January 14, 2027.");
  assert.ok(lost.checkReasons.includes("unclearPurpose"), lost.checkReasons.join(","));
  assert.equal(lost.certainty, "check");
  // A sentence that ends in a full stop never borrows words from a list after it.
  const lostThenList = dateFor("\n2 E- request for SNAP benefits, you must request it by January 14, 2027.\n\n1. Send the proof listed above");
  assert.ok(lostThenList.checkReasons.includes("unclearPurpose"), lostThenList.checkReasons.join(","));
  // A sentence about the papers, a deadline label, or a list introduced by a colon say what it is for,
  // and so does a list right after a sentence whose colon OCR lost.
  for (const tail of [
    "\nPlease send it by January 14, 2027.",
    "\nDue Date: 01/14/2027",
    "\nYou must do one of the following by January 14, 2027:\n- Send the proof listed above\n- Call us",
    "\nYou must do one of the following by January 14, 2027\n\n1. Send the proof listed above\n2. Call us",
  ]) {
    assert.ok(!dateFor(tail).checkReasons.includes("unclearPurpose"), tail);
  }
});
