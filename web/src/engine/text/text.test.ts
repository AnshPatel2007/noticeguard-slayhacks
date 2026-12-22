import { test } from "node:test";
import assert from "node:assert/strict";
import { buildView, toSpan, viewIndex } from "./view.ts";
import { sentences } from "./sentences.ts";

/** Every sentence must map back to raw text that, re-normalised, says the same thing. */
function assertRoundTrip(raw: string) {
  const view = buildView(raw, 1);
  for (let i = 1; i < view.map.length; i++) assert.ok(view.map[i]! >= view.map[i - 1]!, "map never decreases");
  assert.equal(view.map[view.text.length], raw.length);
  for (const s of sentences(view)) {
    const span = toSpan(view, s.start, s.end);
    assert.equal(span.quote, raw.slice(span.start, span.end));
    const squash = (t: string) => t.replace(/[\s­-]+/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ﬁ/g, "fi");
    assert.equal(squash(buildView(span.quote).text), squash(s.text), `sentence "${s.text}" maps back`);
  }
  return view;
}

test("wrapped paragraph lines are joined into one sentence, with the original text as evidence", () => {
  const raw = "We could not finish your SNAP application because we did not\nreceive proof of your income. Please send it by January 15,\n2027.";
  const view = assertRoundTrip(raw);
  const list = sentences(view);
  assert.equal(list.length, 2);
  assert.equal(list[0]!.text, "We could not finish your SNAP application because we did not receive proof of your income.");
  assert.equal(list[1]!.text, "Please send it by January 15, 2027.");
  const span = toSpan(view, list[1]!.start, list[1]!.end);
  assert.equal(span.quote, "Please send it by January 15,\n2027.");
});

test("a month name at the end of a line joins the date that continues on the next line", () => {
  const view = buildView("Your interview is on Tuesday, January\n12, 2027 at 10:00 a.m.");
  assert.equal(view.text, "Your interview is on Tuesday, January 12, 2027 at 10:00 a.m.");
});

test("hyphenated words broken across lines are rejoined", () => {
  const view = assertRoundTrip("You must complete your recerti-\nfication interview.");
  assert.equal(view.text, "You must complete your recertification interview.");
});

test("headings, labels, bullets, check boxes, tables and address blocks are never joined", () => {
  const raw = [
    "NOTICE OF MISSED INTERVIEW",
    "Case Number: 0042-7781",
    "Maria Lopez",
    "118 Elm St Apt 4",
    "Albany NY 12203",
    "",
    "We need these papers:",
    "• Pay stubs for the last 30 days",
    "[X] You did not complete your interview",
    "[ ] Your income is over the limit",
    "Program      Amount      Starts",
    "SNAP         $291        02/01/2027",
  ].join("\n");
  const view = assertRoundTrip(raw);
  const lines = view.text.split("\n").filter(Boolean);
  assert.deepEqual(lines, [
    "NOTICE OF MISSED INTERVIEW",
    "Case Number: 0042-7781",
    "Maria Lopez",
    "118 Elm St Apt 4",
    "Albany NY 12203",
    "We need these papers:",
    "• Pay stubs for the last 30 days",
    "[X] You did not complete your interview",
    "[ ] Your income is over the limit",
    "Program Amount Starts",
    "SNAP $291 02/01/2027",
  ]);
  const heads = sentences(view).filter((s) => s.heading).map((s) => s.text);
  assert.deepEqual(heads, ["NOTICE OF MISSED INTERVIEW", "We need these papers:"]);
});

test("a bar OCR reads from the page edge never splits a phrase; separator bars and table bars stay", () => {
  const raw = [
    "| Text Message",
    "Pay the fee using Google Play or Apple gift |",
    "cards. Text clear photos of the codes.",
    "Customer Service: (615) 555-0196  |  clearwaterridge.example",
    "Name | Program",
    "Ana Ruiz | SNAP",
    "|",
  ].join("\n");
  const view = assertRoundTrip(raw);
  assert.deepEqual(view.text.split("\n").filter(Boolean), [
    "Text Message",
    "Pay the fee using Google Play or Apple gift cards. Text clear photos of the codes.",
    "Customer Service: (615) 555-0196 | clearwaterridge.example",
    "Name | Program",
    "Ana Ruiz | SNAP",
    "|",
  ]);
});

test("curly quotes, dashes, ligatures and odd spaces are normalised but evidence stays exact", () => {
  const raw = "You don’t need to reﬁle  your form — call us.";
  const view = assertRoundTrip(raw);
  assert.equal(view.text, "You don't need to refile your form - call us.");
  const at = view.text.indexOf("refile");
  const span = toSpan(view, at, at + "refile".length);
  assert.equal(span.quote, "reﬁle");
});

test("sentences split at full stops but not after abbreviations or initials", () => {
  const view = buildView("Please call Dr. J. Smith at 10 a.m. on Jan. 5, 2027. Bring your ID. Questions? Call us.");
  assert.deepEqual(sentences(view).map((s) => s.text), [
    "Please call Dr. J. Smith at 10 a.m. on Jan. 5, 2027.",
    "Bring your ID.",
    "Questions?",
    "Call us.",
  ]);
});

test("paragraphs are numbered as blocks and blank lines collapse to one paragraph break", () => {
  const view = buildView("First paragraph.\n\n\n\nSecond paragraph.\nStill second.");
  assert.equal(view.text, "First paragraph.\n\nSecond paragraph.\nStill second.");
  assert.deepEqual(sentences(view).map((s) => s.block), [0, 1, 1]);
});

test("Windows line endings and zero-width characters do not break offsets", () => {
  const raw = "Your benefits will stop on\r\nFebruary 1, 2027.​\r\n\r\nCall (518) 555-0142.";
  const view = assertRoundTrip(raw);
  assert.equal(view.text, "Your benefits will stop on February 1, 2027.\n\nCall (518) 555-0142.");
});

test("viewIndex finds the view position of a raw offset", () => {
  const raw = "Line one is long enough to be part of a paragraph\nthat continues here.";
  const view = buildView(raw);
  const rawAt = raw.indexOf("continues");
  assert.equal(view.text.slice(viewIndex(view, rawAt)).startsWith("continues"), true);
});

test("long street and city lines in an address block stay separate even among long paragraph lines", () => {
  const raw = [
    "We reviewed your household's information and decided that your benefits will change next month",
    "because the income you reported is higher than the amount used in your last budget review.",
    "1234 Martin Luther King Jr Boulevard Apt 12B",
    "Springfield, IL 62704",
  ].join("\n");
  const lines = buildView(raw).text.split("\n");
  assert.equal(lines.length, 3, JSON.stringify(lines));
  assert.equal(lines[1], "1234 Martin Luther King Jr Boulevard Apt 12B");
  assert.equal(lines[2], "Springfield, IL 62704");
});
