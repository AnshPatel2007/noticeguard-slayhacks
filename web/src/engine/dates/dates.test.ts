import { test } from "node:test";
import assert from "node:assert/strict";
import { addBusinessDays, addDays, civilFromDays, daysBetween, daysFromCivil, isValidDate, weekday } from "./civil.ts";
import { federalHolidays, holidayOn, isWeekend } from "./holidays.ts";
import { findDates, needsCheck } from "./find.ts";
import { buildView } from "../text/view.ts";

const ANCHOR = "2026-12-10";
const find = (text: string, anchor = ANCHOR, lang: "en" | "es" = "en") => findDates(buildView(text), { anchor, lang });
const isos = (text: string, anchor = ANCHOR) => find(text, anchor).map((h) => h.iso);

test("civil-date arithmetic round-trips and knows weekdays and leap years", () => {
  assert.equal(daysFromCivil(1970, 1, 1), 0);
  for (let z = -800000; z <= 800000; z += 997) {
    const { y, m, d } = civilFromDays(z);
    assert.equal(daysFromCivil(y, m, d), z);
  }
  assert.equal(weekday("2027-01-08"), 5); // Friday
  assert.equal(weekday("2026-12-13"), 0); // Sunday
  assert.equal(isValidDate(2028, 2, 29), true);
  assert.equal(isValidDate(2027, 2, 29), false);
  assert.equal(addDays("2026-12-22", 10), "2027-01-01");
  assert.equal(addDays("2026-12-01", 90), "2027-03-01");
  assert.equal(daysBetween("2026-12-13", "2027-01-08"), 26);
});

test("business days skip weekends and holidays", () => {
  const holidays = new Set(["2027-01-01"]);
  assert.equal(addBusinessDays("2026-12-30", 2, holidays), "2027-01-04"); // Thu → (Fri holiday) Mon
  assert.equal(addBusinessDays("2027-01-08", 1), "2027-01-11"); // Fri → Mon
});

test("federal holidays are observed on the right days", () => {
  const h2027 = federalHolidays(2027);
  const expected = {
    "2027-01-01": "New Year's Day",
    "2027-01-18": "Martin Luther King Jr. Day",
    "2027-02-15": "Washington's Birthday",
    "2027-05-31": "Memorial Day",
    "2027-06-18": "Juneteenth", // Sat Jun 19 observed Fri
    "2027-07-05": "Independence Day", // Sun Jul 4 observed Mon
    "2027-09-06": "Labor Day",
    "2027-10-11": "Columbus Day",
    "2027-11-11": "Veterans Day",
    "2027-11-25": "Thanksgiving Day",
    "2027-12-24": "Christmas Day", // Sat Dec 25 observed Fri
  };
  assert.deepEqual(Object.fromEntries(h2027), expected);
  assert.equal(holidayOn("2027-12-31"), "New Year's Day"); // 2028-01-01 is a Saturday
  assert.equal(holidayOn("2027-01-12"), undefined);
  assert.equal(isWeekend("2027-01-09"), true);
});

test("finds the date forms benefit letters use", () => {
  assert.deepEqual(isos("Please send these papers by January 15, 2027."), ["2027-01-15"]);
  assert.deepEqual(isos("Due: Jan. 15, 2027"), ["2027-01-15"]);
  assert.deepEqual(isos("by Jan 15 2027 or sooner"), ["2027-01-15"]);
  assert.deepEqual(isos("on January 15th, 2027"), ["2027-01-15"]);
  assert.deepEqual(isos("Notice date: 12/10/2026"), ["2026-12-10"]);
  assert.deepEqual(isos("Fecha 1/8/27"), ["2027-01-08"]);
  assert.deepEqual(isos("Effective 2027-02-01."), ["2027-02-01"]);
  assert.deepEqual(isos("on 8 January 2027"), ["2027-01-08"]);
  assert.deepEqual(isos("antes del 15 de enero de 2027"), ["2027-01-15"]);
  assert.deepEqual(isos("vence enero 15, 2027"), ["2027-01-15"]);
});

test("a weekday is checked against the date", () => {
  const ok = find("Your interview is Friday, January 8, 2027.");
  assert.equal(ok.length, 1);
  assert.equal(ok[0]!.text, "Friday, January 8, 2027");
  assert.equal(ok[0]!.weekdayMismatch, false);
  const bad = find("Your interview is Tuesday, January 8, 2027.");
  assert.equal(bad[0]!.weekdayMismatch, true);
  assert.equal(needsCheck(bad[0]!), true);
});

test("a missing year is inferred from the letter's date and marked for checking", () => {
  const later = find("Return your form by January 8.", "2026-12-10");
  assert.equal(later[0]!.iso, "2027-01-08");
  assert.equal(later[0]!.yearInferred, true);
  assert.equal(needsCheck(later[0]!), true);
  const earlier = find("We received your report on December 1.", "2026-12-10");
  assert.equal(earlier[0]!.iso, "2026-12-01");
});

test("OCR-damaged dates are repaired but marked for checking", () => {
  const zero = find("You must reply by January 15, 2O27.");
  assert.equal(zero[0]!.iso, "2027-01-15");
  assert.equal(zero[0]!.repaired, true);
  const split = find("Send them by Jan uary 15, 2027.");
  assert.equal(split[0]!.iso, "2027-01-15");
  assert.equal(split[0]!.repaired, true);
  const ell = find("Interview: February l2, 2027");
  assert.equal(ell[0]!.iso, "2027-02-12");
  assert.equal(needsCheck(ell[0]!), true);
});

test("phone numbers, case numbers, money and ordinary words are not dates", () => {
  assert.deepEqual(isos("Call (518) 555-0142 or 518-555-0199. Case No. 12-34-5678. You may call us. Benefit: $291.00. Form H1020."), []);
  assert.deepEqual(isos("You may be able to get help in March or May."), []);
  assert.deepEqual(isos("Coverage for Dec 2026 is unchanged."), []);
});

test("times attached to appointments are read, including ranges and times before the date", () => {
  const at = find("Your phone interview is on Tuesday, January 12, 2027 at 10:00 a.m.");
  assert.equal(at[0]!.time, "10:00");
  const range = find("Be home on January 12, 2027 between 8:00 and 10:00 AM for our call.");
  assert.deepEqual([range[0]!.time, range[0]!.timeEnd], ["08:00", "10:00"]);
  const before = find("Come in at 2:30 PM on January 12, 2027.");
  assert.equal(before[0]!.time, "14:30");
  const es = find("Su entrevista es el 12 de enero de 2027 a las 9:30 a.m.", ANCHOR, "es");
  assert.equal(es[0]!.time, "09:30");
});

test("several dates in one letter are all found, in order", () => {
  const text = "Notice date: December 10, 2026\nIf you do not send the papers by January 4, 2027, your case will close on January 31, 2027.";
  assert.deepEqual(isos(text), ["2026-12-10", "2027-01-04", "2027-01-31"]);
});

test("OCR-damaged slash dates and month names are read and marked for checking", () => {
  const hits = find("Submit by l2/15/2026. Benefits end on Decernber 31, 2O26. Due 0l/11/2027. Last day: 03/04/2O27. Ju1y 4, 2027.");
  assert.deepEqual(hits.map((h) => [h.iso, h.repaired]), [
    ["2026-12-15", true], ["2026-12-31", true], ["2027-01-11", true], ["2027-03-04", true], ["2027-07-04", true],
  ]);
});

test("a time on the line below a 'Date:' line is attached", () => {
  const [hit] = find("We have scheduled an interview for you:\n    Date: Monday, January 11, 2027\n    Time: 9:30 a.m.\n    Appointment type: Telephone");
  assert.equal(hit!.iso, "2027-01-11");
  assert.equal(hit!.time, "09:30");
});

test("a rule number such as 'Code 5101:4-4-11' is not a date", () => {
  const hits = findDates(buildView("See Ohio Admin. Code 5101:4-4-11 and § 4-4-11. Send it by 1-15-27."), { anchor: "2026-12-10" });
  assert.deepEqual(hits.map((h) => h.iso), ["2027-01-15"]);
});
