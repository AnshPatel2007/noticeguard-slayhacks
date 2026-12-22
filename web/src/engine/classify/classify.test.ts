import { test } from "node:test";
import assert from "node:assert/strict";
import { buildView } from "../text/view.ts";
import { findPrograms } from "../extract/programs.ts";
import { classify } from "./classify.ts";

// Hand-written miniature letters for unit tests. They are deliberately NOT evaluation letters.
function run(text: string) {
  const views = [buildView(text)];
  return classify(views, findPrograms(views).programs);
}

const RIGHTS = `
YOUR RIGHTS
If you disagree with this decision, you can ask for a fair hearing. If we stop or reduce your benefits, you may be able to keep getting them while you wait. If your application is denied, you can apply again.`;

test("a missed-interview notice is an interview letter with the missed flag", () => {
  const r = run(`NOTICE OF MISSED INTERVIEW
Date: December 10, 2026
We tried to call you on December 8, 2026 for your SNAP interview, but you did not complete your interview.
You must call us to reschedule by January 4, 2027.${RIGHTS}`);
  assert.equal(r.type, "interview");
  assert.equal(r.confidence, "high");
  assert.ok(r.flags.includes("missed"));
});

test("a request for proof is a documents letter, even with rights boilerplate below it", () => {
  const r = run(`Request for Information
We need more information to decide your Medicaid application. Please send proof of your income for the last 30 days and a copy of your lease by January 4, 2027.${RIGHTS}`);
  assert.equal(r.type, "documents");
});

test("a renewal reminder is a renewal letter, not a closure, despite its warning sentence", () => {
  const r = run(`Time to renew your Medicaid
Your coverage period ends on January 31, 2027. Fill out and return the enclosed renewal form by January 15, 2027.
If you do not return your renewal form, your coverage will end on January 31, 2027.${RIGHTS}`);
  assert.equal(r.type, "renewal");
});

test("a closure for an unreturned renewal form is an adverse action flagged procedural", () => {
  const r = run(`NOTICE OF ACTION
Your Medicaid coverage will end on January 31, 2027.
Reason: You did not return your renewal form.${RIGHTS}`);
  assert.equal(r.type, "adverse");
  assert.ok(r.flags.includes("procedural"));
});

test("a SNAP denial for missing proof is a denial flagged procedural", () => {
  const r = run(`NOTICE OF DENIAL
Your application for SNAP benefits dated November 20, 2026 has been denied.
Reason: We did not receive proof of your income.${RIGHTS}`);
  assert.equal(r.type, "denied");
  assert.ok(r.flags.includes("procedural"));
});

test("a benefit reduction is an adverse action without the procedural flag", () => {
  const r = run(`Notice of Case Action
Your SNAP benefits will be reduced from $291 to $95 a month starting February 1, 2027 because your household income went up.${RIGHTS}`);
  assert.equal(r.type, "adverse");
  assert.ok(!r.flags.includes("procedural"));
});

test("a Medicaid community-engagement noncompliance notice is a work letter", () => {
  const r = run(`Medicaid Community Engagement Requirement
We could not verify that you met the community engagement requirement of 80 hours a month.
You have 30 days to show us you meet the requirement or that you are exempt.`);
  assert.equal(r.type, "work");
  assert.ok(r.flags.includes("noncompliance"));
});

test("an approval that mentions a future renewal is still an approval", () => {
  const r = run(`NOTICE OF APPROVAL
You are approved for SNAP. You will receive $291 each month from January 1, 2027 to June 30, 2027.
You must renew your benefits before June 30, 2027.`);
  assert.equal(r.type, "approval");
});

test("an overpayment claim mentioning a disqualification is flagged for legal help", () => {
  const r = run(`NOTICE OF OVERPAYMENT
Our records show you received more SNAP benefits than you should have. You owe $1,240.
We may refer this case for an intentional program violation.`);
  assert.equal(r.type, "overpayment");
  assert.ok(r.flags.includes("ipv"));
});

test("a fake benefits message is recognised as a scam", () => {
  const r = run(`URGENT: Your SNAP EBT card is locked. To unlock it, pay a $50 processing fee with a gift card and text back your PIN within 24 hours.`);
  assert.equal(r.type, "scam");
});

test("a scam stays a scam when a photo destroys any one of its sentences", () => {
  // A development photo misread one word ("gift" as "git") and the scam became a "benefits
  // stopping" letter. Several independent signs make that impossible for any single sentence.
  const sentences = [
    "FINAL NOTICE: Your SNAP/EBT food benefits have been FROZEN due to suspicious login activity.",
    "To unlock your card you must reply with your 16-digit EBT card number and your 4-digit PIN.",
    "Pay the $50.00 federal reactivation fee using Google Play or Apple gift cards.",
    "Scratch the back of the cards and text clear photos of the codes to this number.",
    "If we do not receive your PIN by the deadline your SNAP case will be PERMANENTLY CLOSED.",
  ];
  assert.equal(run(sentences.join("\n")).type, "scam");
  for (let i = 0; i < sentences.length; i++) {
    const damaged = sentences.map((s, j) => (j === i ? "i 1¢ You do ati 30 of helm 3 oft wth." : s));
    assert.equal(run(damaged.join("\n")).type, "scam", `sentence ${i + 1} destroyed`);
  }
});

test("a real letter's warning to keep the card number and PIN secret is not a scam sign", () => {
  const r = run(`NOTICE OF CHANGE
Your SNAP benefits will go down to $214 on February 1, 2027 because your income went up.
Protect your benefits: never give anyone your EBT card number or PIN. We will never ask for your PIN.
Do not share your card number or PIN with anyone who calls or texts you.
You can buy groceries online at stores that accept EBT, and pay with your card.`);
  assert.notEqual(r.type, "scam");
});

test("a letter about neither program is 'other'", () => {
  const r = run(`Your electric service will be disconnected on January 20, 2027 unless you pay the past-due balance of $210.`);
  assert.equal(r.type, "other");
});

test("a Spanish missed-interview letter is recognised", () => {
  const r = run(`AVISO DE ENTREVISTA PERDIDA
Usted no completó su entrevista para sus beneficios de SNAP. Llámenos para programar otra entrevista antes del 4 de enero de 2027.`);
  assert.equal(r.type, "interview");
  assert.ok(r.flags.includes("missed"));
});

test("a letter that fits two types about equally is not called with high confidence", () => {
  const r = run(`SNAP notice
We need proof of your income and a copy of your lease. Your recertification is due; renew your benefits now.`);
  assert.notEqual(r.confidence, "high");
});

test("reasons the letter left unmarked are not evidence of what happened", () => {
  const letter = (box: string) => `NOTICE OF DENIAL
We have reviewed your application for SNAP (food assistance) benefits. Your application has been DENIED for the reason marked below.
[ ] You did not complete the interview.
${box} You did not provide the verification we asked for.
[X] Your household's gross monthly income is more than the limit for your household size.`;
  const unmarked = run(letter("[ ]"));
  assert.equal(unmarked.type, "denied");
  assert.ok(!unmarked.flags.includes("procedural"), "an unmarked reason sets no paperwork flag");
  assert.ok(!unmarked.ranked.find((r) => r.type === "interview")?.score, "an unmarked interview reason is no evidence of an interview");
  assert.ok(run(letter("[X]")).flags.includes("procedural"), "the same reason, marked, does");
  for (const unclear of ["[ 1]", "[ 1", "{ ]", "]", "[?]"]) assert.ok(!run(letter(unclear)).flags.includes("procedural"), `a box a photo made unclear (${unclear}) never sets the flag`);
  for (const marked of ["[x]", "X]".replace("X]", "[X]"), "{X]"]) assert.ok(run(letter(marked)).flags.includes("procedural"), `${marked} is marked`);
  // A numbered list is not a check box.
  assert.ok(run(letter("(1)")).flags.includes("procedural"));
});

test("a scam stays a scam when a photo damages words across the whole message", () => {
  // Damage like a blurry photo's: "with" and "digit" lost, "gift" unreadable, the fee word misspelled.
  const r = run(`FINAL NOTICE: Your SNAP/EBT food benefits have been FROZEN due to suspicious login activity.
To unlock your card you must reply wth your 16-301 EBT card number and your 4-3ige PIN for identity veri ston.
Pay the $50 00 federal reactvation fee using Google Play or Apple oft cards.
Scratch the back of the cards and text clear photos of the codes 10 hes number.`);
  assert.equal(r.type, "scam");
});
