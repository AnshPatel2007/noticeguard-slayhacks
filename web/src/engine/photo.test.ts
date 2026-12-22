import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze } from "./analyze.ts";
import type { Letter, OcrWord, Page } from "./types.ts";
import type { Plan } from "./plan/types.ts";

// Safeguards for letters read from photos (Dec 14 photo evaluation). Pages are built with OCR
// word confidences, as the in-browser reader produces them.
const TODAY = "2026-12-14";

/** A page whose words all have confidence `conf`, except words listed in `low` (by text). */
function photoPage(raw: string, conf = 95, low: Record<string, number> = {}): Page {
  const words: OcrWord[] = [];
  for (const m of raw.matchAll(/\S+/g)) {
    words.push({ start: m.index!, end: m.index! + m[0].length, conf: low[m[0]] ?? conf, box: [0, 0, 10, 10] });
  }
  return { n: 1, source: "photo-ocr", raw, ocr: { meanConf: words.reduce((s, w) => s + w.conf, 0) / words.length, words, width: 100, height: 100 } };
}
const plan = (page: Page): Plan => analyze({ lang: "en", pages: [page] } satisfies Letter, {}, { today: TODAY }).plan;

const LETTER = `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Date: December 10, 2026
We need proof of your income for your SNAP case. Please send it by January 14, 2027.
Questions? Call your office at (217) 555-0142.`;

test("a clearly read photo gives sure facts", () => {
  const p = plan(photoPage(LETTER));
  assert.equal(p.reading.weak, false);
  assert.equal(p.reading.quality, 1);
  assert.equal(p.dates.find((d) => d.role === "respondBy")!.certainty, "sure");
  assert.ok(!p.phones[0]!.check);
});

test("a date or phone number under a word read with low confidence is marked 'please check'", () => {
  const p = plan(photoPage(LETTER, 95, { "14,": 62, "555-0142.": 70 }));
  const due = p.dates.find((d) => d.role === "respondBy")!;
  assert.equal(due.certainty, "check");
  assert.ok(due.checkReasons.includes("lowConfidence"));
  assert.equal(p.phones[0]!.check, true);
});

test("an implausible year read from a photo is marked 'please check'", () => {
  const p = plan(photoPage(LETTER.replace("January 14, 2027", "January 14, 2077")));
  assert.ok(p.dates.find((d) => d.role === "respondBy")!.checkReasons.includes("unusualDate"));
});

test("'if we do not get it by …' is a cutoff, marked 'please check' when no plain deadline names that day", () => {
  const p = plan(photoPage(`SNAP PERIODIC REPORT
Date mailed: 12/18/2026
THIS REPORT IS DUE on 01/01/2027 IF WE DO NOT GET YOUR COMPLETE REPORT BY 01/11/2027 YOUR SNAP BENEFITS WILL STOP.`));
  const cutoff = p.dates.find((d) => d.iso === "2027-01-11")!;
  assert.ok(cutoff.checkReasons.includes("cutoff"));
  assert.ok(!p.steps.some((s) => s.dateId === cutoff.id), "no step points at the later cutoff");
  assert.equal(p.dates.find((d) => d.id === p.primaryDateId)!.iso, "2027-01-01");
});

test("the same office number read two ways is marked on both readings", () => {
  const p = plan(photoPage(`${LETTER}\nIf you need help, call your office at (217) 555-0172.`));
  assert.deepEqual(p.phones.map((x) => [x.digits, x.check]), [["2175550142", true], ["2175550172", true]]);
});

test("different kinds of numbers that look alike are not confused", () => {
  const p = plan(photoPage(`${LETTER}\nFax: (217) 555-0143`));
  assert.ok(!p.phones.some((x) => x.check));
});

test("the person can confirm or correct a number read from a photo, and every call button follows", () => {
  const page = photoPage(LETTER, 95, { "555-0142.": 70 });
  const letter = { lang: "en" as const, pages: [page] };
  const confirmed = analyze(letter, { phones: { "2175550142": "2175550142" } }, { today: TODAY }).plan;
  assert.equal(confirmed.phones[0]!.confirmed, true);
  assert.ok(!confirmed.phones[0]!.check, "a checked number is no longer flagged");
  const corrected = analyze(letter, { phones: { "2175550142": "2175550148" } }, { today: TODAY }).plan;
  assert.equal(corrected.phones[0]!.digits, "2175550148");
  assert.equal(corrected.phones[0]!.display, "(217) 555-0148");
  const calls = corrected.steps.flatMap((s) => s.actions).filter((a) => a.kind === "call");
  assert.ok(calls.length > 0 && calls.every((a) => a.kind === "call" && a.digits === "2175550148"));
});

test("a date the photo damaged beyond repair is reported, never lost silently", () => {
  const raw = `${LETTER}\nWe will call you for your interview on Thursday, January al 2027, between 8:00 am and 12:00 pm.`;
  const p = plan(photoPage(raw));
  assert.deepEqual(p.damagedDates.map((d) => d.quote), ["January al 2027"]);
  // Typed text is never treated this way, and a readable date is never reported as damaged.
  const typed = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw }] }, {}, { today: TODAY }).plan;
  assert.deepEqual(typed.damagedDates, []);
  assert.deepEqual(plan(photoPage(LETTER)).damagedDates, []);
});

test("an interview whose date the photo destroyed keeps its step, without a date we can't know", () => {
  const p = plan(photoPage(`${LETTER}\n2. Complete your phone interview. Your interview is scheduled for:\n   Thursday, January al 2027, between 8:00 AM and 12:00 PM`));
  const s = p.steps.find((x) => x.id.startsWith("unreadable-appointment-"));
  assert.ok(s, p.steps.map((x) => x.id).join(","));
  assert.equal(s!.text.key, "step.unreadableAppointment");
  assert.equal(s!.dateId, undefined, "no invented date");
  assert.equal(p.steps[0]!.id, "retake", "a clearer photo comes first");
  // The same photo damage reaches the words: stems and the time after the date still say "appointment".
  const garbled = plan(photoPage(`${LETTER}\n2 Complete Your phone intervie. Your interviey is scheduleq for:\nThursday, January al 2027, between 8:00 AM and 12:00 PM`));
  assert.ok(garbled.steps.some((x) => x.id.startsWith("unreadable-appointment-")));
  const timeOnly = plan(photoPage(`${LETTER}\nPlease be there on Thursday, January al 2027, at 9:30 AM.`));
  assert.ok(timeOnly.steps.some((x) => x.id.startsWith("unreadable-appointment-")));
  // A deadline word right before the damaged date makes it a deadline, even after "interview".
  const d = plan(photoPage(`${LETTER}\nCall to set up a new interview by January al 2027.`));
  assert.ok(d.steps.some((x) => x.id.startsWith("unreadable-deadline-")));
  assert.ok(!d.steps.some((x) => x.id.startsWith("unreadable-appointment-")));
});

test("a date whose month word the photo garbled is reported with its step, never guessed or dropped", () => {
  const p = plan(photoPage(`${LETTER}\nPlease provide the information listed below bY NovernbeX 30, 2026.`));
  assert.deepEqual(p.damagedDates.map((d) => d.quote), ["NovernbeX 30, 2026"]);
  assert.ok(p.steps.some((s) => s.id.startsWith("unreadable-deadline-")));
  assert.ok(!p.dates.some((d) => d.iso === "2026-11-30"), "no guessed date");
  // A readable month (including one the reader repairs) is not reported.
  assert.deepEqual(plan(photoPage(`${LETTER}\nSend it by November 30, 2026.`)).damagedDates, []);
  assert.deepEqual(plan(photoPage(`${LETTER}\nSend it by Novernber 30, 2026.`)).damagedDates, []);
});

test("a damaged Spanish date is reported too", () => {
  const p = plan(photoPage("Programa SNAP\nFecha: 10 de diciembre de 2026\nSu entrevista es el al de enero de 2027 a las 9:00 a. m."));
  assert.equal(p.damagedDates.length, 1);
});

test("a photo too unclear to trust never says there is nothing to do", () => {
  const p = plan(photoPage("Tlie lettcr is hard to rcad and has no clear words in it at all, only noise.", 55));
  assert.equal(p.reading.weak, true);
  assert.equal(p.headline.key, "headline.unreadable");
  assert.notEqual(p.status, "info");
  assert.notEqual(p.status, "good");
});

test("'Continue anyway' on an unreadable photo never gives a plan that looks complete", () => {
  const p = plan(photoPage(LETTER, 55));
  assert.equal(p.reading.weak, true);
  assert.equal(p.headline.key, "headline.unreadable", "even when the letter's kind can be guessed");
  assert.deepEqual(p.rights, [], "no rights from a guessed kind of letter");
  assert.ok(p.dates.length > 0 && p.dates.every((d) => d.certainty === "check" && d.checkReasons.includes("weakPhoto")));
  assert.equal(p.steps[0]!.id, "retake");
  assert.notEqual(p.status, "good");
});

test("when only some photo pages are hard to read, the plan names them; the decision rule is unchanged", () => {
  const clear = { ...photoPage(LETTER, 95), n: 1 };
  const blurred = { ...photoPage("Tlie lettcr is hard to rcad and has no clear words in it at all, only noise and smudges here.", 40), n: 2 };
  const p = analyze({ lang: "en", pages: [clear, blurred] }, {}, { today: TODAY }).plan;
  assert.deepEqual(p.reading.weakPages, [2]);
  assert.equal(p.reading.weak, true, "the letter as a whole is still hard to read");
  // When every page is hard to read, no page is singled out.
  const all = analyze({ lang: "en", pages: [{ ...blurred, n: 1 }] }, {}, { today: TODAY }).plan;
  assert.equal(all.reading.weakPages, undefined);
});

test("a lone '|' that OCR reads from a page edge never breaks a phrase (a scam stays a scam)", () => {
  const scam = `Text Message
From: +1 (564) 555-0177
[US-EBT-ALERT] FINAL NOTICE: Your SNAP/EBT food benefits have been FROZEN.
To unlock your card you must reply with your 16-digit EBT card number and your 4-digit PIN.
Pay the $50.00 reactivation fee using Google Play or Apple gift |
cards. Text clear photos of the codes to this number.
If we do not receive your PIN by the deadline your SNAP case will be PERMANENTLY CLOSED.`;
  const p = plan(photoPage(scam));
  assert.equal(p.type, "scam");
  assert.equal(p.status, "caution");
});

test("an implausible year is flagged, never corrected; real far or old dates are kept", () => {
  const letter = `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Notice Date: December 10, 2026
You applied for SNAP benefits on December 22, 2036.
Your interview is on January 21, 2027 at 9:00 AM. Call us at (555) 555-0142 if you can't come.
Your EBT card expires on August 31, 2029.
Birth date on file: March 3, 1985.`;
  const on = (p: Plan, iso: string) => p.dates.find((d) => d.iso === iso);
  const photo = plan(photoPage(letter));
  // "2036" for "2026": flagged, shown as read, never replaced.
  assert.ok(on(photo, "2036-12-22")?.checkReasons.includes("unusualDate"), "the misread year is flagged");
  assert.equal(on(photo, "2026-12-22"), undefined, "the year is never corrected");
  // A real date three years ahead and an old birth date stay as they are.
  for (const iso of ["2029-08-31", "1985-03-03", "2027-01-21"]) {
    assert.ok(!on(photo, iso)?.checkReasons.includes("unusualDate"), `${iso} is plausible`);
  }
  // On a photo, a one-digit slip into the past ("2016" in a 2026 letter) is flagged too.
  const past = plan(photoPage(letter.replace("December 22, 2036", "December 22, 2016")));
  assert.ok(on(past, "2016-12-22")?.checkReasons.includes("unusualDate"));
  // Typed text: a date more than five years ahead is still flagged; an old year is not a misread.
  const typed = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: letter.replace("December 22, 2036", "December 22, 2016") + "\nThis copy of your file was printed for your records on January 5, 2037." }] }, {}, { today: TODAY }).plan;
  assert.equal(on(typed, "2037-01-05")?.role, "other", "not a deadline, so only the five-year rule applies");
  assert.ok(on(typed, "2037-01-05")?.checkReasons.includes("unusualDate"), "more than five years ahead");
  assert.ok(!on(typed, "2016-12-22")?.checkReasons.includes("unusualDate"), "typed text has no misread digits");
});

test("a paperwork denial read from a photo never silently loses the way to reopen", () => {
  const denial = (reopen: string) => `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Notice Date: December 10, 2026
NOTICE OF DENIAL
Your application for SNAP benefits is denied. We did not receive the proof of income we asked for.
${reopen}
If you disagree, you can ask for a fair hearing within 90 days. Call (555) 555-0142.`;
  const reopenStep = (p: Plan) => p.steps.find((s) => s.id === "reopen");
  // The photo lost the reopen sentence: the plan says the letter may let them reopen, with no date.
  const lost = plan(photoPage(denial("i 1¢ You do ati 30 days of helm 3 your application.")));
  assert.equal(lost.type, "denied");
  assert.equal(reopenStep(lost)?.text.key, "step.reopenMaybe");
  assert.equal(reopenStep(lost)?.dateId, undefined, "no date is invented");
  // Read clearly: the letter's own reopen step, as before.
  const read = plan(photoPage(denial("Send the proof within 30 days of this notice and we will reopen your application.")));
  assert.equal(reopenStep(read)?.text.key, "step.reopen");
  // Typed text is complete, so nothing is added when the letter doesn't offer it.
  const typed = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: denial("") }] }, {}, { today: TODAY }).plan;
  assert.equal(reopenStep(typed), undefined);
});

test("on a photo, a deadline from an unusual day count or after badly read words is never sure", () => {
  const adverse = (hearing: string, keep: string) => `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Notice Date: December 10, 2026
NOTICE OF ADVERSE ACTION
Your SNAP benefits will go down from $412 to $230 on January 1, 2027.
${keep}
${hearing}
Questions? Call (555) 555-0142.`;
  const hearing = (p: Plan) => p.dates.find((d) => d.role === "hearingBy" && d.basis === "relative");
  const keepBy = (p: Plan) => p.dates.find((d) => d.iso === "2026-12-17");
  const keep = "If you ask for a fair hearing by 12/17/2026, your SNAP benefits will stay the same until the hearing decision.";
  // "within 90 days" read as "within 50 days": the computed deadline is flagged, not trusted.
  const misread = plan(photoPage(adverse("You must ask for a hearing within 50 days of the date of this notice.", keep)));
  assert.ok(hearing(misread)?.checkReasons.includes("unusualWindow"), JSON.stringify(hearing(misread)));
  assert.equal(hearing(misread)?.certainty, "check");
  const standard = plan(photoPage(adverse("You must ask for a hearing within 90 days of the date of this notice.", keep)));
  assert.ok(!hearing(standard)?.checkReasons.includes("unusualWindow"));
  // Typed text has no misread digits: an unusual window there is the letter's own.
  const typed = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: adverse("You must ask for a hearing within 50 days of the date of this notice.", keep) }] }, {}, { today: TODAY }).plan;
  assert.ok(!hearing(typed)?.checkReasons.includes("unusualWindow"));
  // The words before the keep-benefits date were mostly misread: never a sure deadline.
  const damagedKeep = "1 yow ask for fie easing by 12/17/2026, your SNAP benefits will stay the same until the hearing decision.";
  const damaged = plan(photoPage(adverse("You must ask for a hearing within 90 days of the date of this notice.", damagedKeep), 95, { "1": 8, yow: 35, fie: 57, easing: 75 }));
  assert.ok(keepBy(damaged)?.checkReasons.includes("unclearPurpose"), JSON.stringify(keepBy(damaged)));
  assert.equal(keepBy(damaged)?.certainty, "check");
  assert.ok(!keepBy(standard)?.checkReasons.includes("unclearPurpose"), "read clearly, it is not flagged");
});

test("an adverse action read from a photo keeps the keep-benefits decision when its date was lost", () => {
  const letter = `STATE DEPARTMENT OF HUMAN SERVICES
Supplemental Nutrition Assistance Program (SNAP)
Date of Notice: O2/l7/2O2x
YOUR SNAP BENEFITS WILL STOP
Your SNAP benefits will stop because your household's income is over the limit.
If you ask for a fair hearing within 10 days of the date of this notice, your benefits will stay the same until the hearing decision. If you lose the hearing, you may have to pay back the extra benefits.
You can ask for a fair hearing within 90 days of the date of this notice. Call (555) 555-0142.`;
  const photo = plan(photoPage(letter));
  assert.equal(photo.type, "adverse");
  assert.ok(photo.rights.some((r) => r.id === "snapContinued"));
  const decide = photo.steps.find((s) => s.id === "decideContinue");
  assert.ok(decide, photo.steps.map((s) => s.id).join(","));
  assert.equal(decide!.dateId, undefined, "no date is invented");
  assert.ok(photo.steps.findIndex((s) => s.id === "decideContinue") < photo.steps.findIndex((s) => s.id === "askHearing"));
  // Typed text: the letter's own dates decide, as before.
  const typed = analyze({ lang: "en", pages: [{ n: 1, source: "paste", raw: letter }] }, {}, { today: TODAY }).plan;
  assert.ok(!typed.steps.some((s) => s.id === "decideContinue"));
});
