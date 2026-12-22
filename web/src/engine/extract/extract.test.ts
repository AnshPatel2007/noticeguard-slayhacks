import { test } from "node:test";
import assert from "node:assert/strict";
import { buildView } from "../text/view.ts";
import { findPhones, telHref } from "./phones.ts";
import { findDays, findMoney, formatMoney } from "./numbers.ts";
import { findCaseIds, findPrograms } from "./programs.ts";

const phones = (t: string) => findPhones(buildView(t)).map((p) => [p.digits, p.label]);

test("phone numbers in common formats, each labelled from the words around it", () => {
  const text = [
    "If you have questions, call your local office at (518) 555-0142.",
    "To ask for a fair hearing, call 1-800-555-0150 or fax 518.555.0177.",
    "Free legal help: Legal Aid Society 212-555-0123 ext. 45",
    "TTY users call 711.",
    "Report fraud: (877) 555-0199",
    "Lost EBT card? Call 888 555 0101",
  ].join("\n");
  assert.deepEqual(phones(text), [
    ["5185550142", "office"],
    ["8005550150", "hearings"],
    ["5185550177", "fax"],
    ["2125550123", "legalAid"],
    ["711", "tty"],
    ["8775550199", "fraud"],
    ["8885550101", "ebt"],
  ]);
  const hit = findPhones(buildView("Legal Aid Society 212-555-0123 ext. 45"))[0]!;
  assert.equal(hit.display, "(212) 555-0123 ext. 45");
  assert.equal(telHref(hit), "tel:+12125550123,45");
  assert.equal(findPhones(buildView("call 1-800-555-0150"))[0]!.tollFree, true);
});

test("the person's own number ('we will call you at …') is never a number to call", () => {
  assert.deepEqual(phones("We will call you at (413) 555-0185. If you miss our call, call the DTA\nAssistance Line at (877) 555-0192."), [["8775550192", "office"]]);
  assert.deepEqual(phones("Le llamaremos al (413) 555-0185. Si no contesta, llame a la oficina al (877) 555-0192."), [["8775550192", "office"]]);
  // A legal help line is legal aid, never the office, even though "help line" alone is an office cue.
  assert.deepEqual(phones("Call the Border Legal Help Line at (915) 555-0170."), [["9155550170", "legalAid"]]);
  assert.deepEqual(phones("Call the SNAP Help Line at (915) 555-0136."), [["9155550136", "office"]]);
  // "Fair Hearings Office" is the hearings line, not the office.
  assert.deepEqual(phones("Call the State Fair Hearings Office at (217) 555-0170."), [["2175550170", "hearings"]]);
  // A health plan's Member Services line is the number to call, even after the word "appeal".
  assert.deepEqual(phones("You can appeal to your health plan within 60 days. Call Member Services at (217) 555-0160 or write to us."), [["2175550160", "office"]]);
  // A number to call that merely follows the word "you" is kept.
  assert.deepEqual(phones("If you have questions, you can call us at (877) 555-0192."), [["8775550192", "office"]]);
});

test("Spanish cues label numbers too, and non-phone digit groups are ignored", () => {
  assert.deepEqual(phones("Si tiene preguntas, llame a su oficina al (305) 555-0111."), [["3055550111", "office"]]);
  assert.deepEqual(phones("Para pedir una audiencia, llame al 1-800-555-0102."), [["8005550102", "hearings"]]);
  assert.deepEqual(phones("Case number 123-456-7890-12. Date 01/15/2027. Amount $1,234.56. Zip 12203-4501."), []);
});

test("money amounts", () => {
  const hits = findMoney(buildView("Your SNAP will go from $291 to $95.50 a month. You owe $1,240.00."));
  assert.deepEqual(hits.map((h) => h.cents), [29100, 9550, 124000]);
  assert.equal(formatMoney(29100), "$291");
  assert.equal(formatMoney(9550), "$95.50");
});

test("day windows with their units and what they are counted from", () => {
  const days = (t: string) => findDays(buildView(t)).map((d) => [d.days, d.unit, d.anchor]);
  assert.deepEqual(days("You have ninety (90) days from the date of this notice to ask for a fair hearing."), [[90, "calendar", "notice"]]);
  assert.deepEqual(days("Send proof within 10 days of the date of this letter."), [[10, "calendar", "notice"]]);
  assert.deepEqual(days("You have 60 days from the date this notice was mailed."), [[60, "calendar", "mailed"]]);
  assert.deepEqual(days("within 30 days after you receive this notice"), [[30, "calendar", "received"]]);
  assert.deepEqual(days("within 10 business days"), [[10, "business", "unknown"]]);
  assert.deepEqual(days("Tiene noventa (90) días a partir de la fecha de este aviso."), [[90, "calendar", "notice"]]);
  assert.deepEqual(days("dentro de 10 días hábiles"), [[10, "business", "unknown"]]);
});


test("programs are recognised under their state names, and the state is inferred", () => {
  const ca = findPrograms([buildView("Your CalFresh benefits will stop. Your Medi-Cal is not affected.\nCounty of Los Angeles\nLos Angeles, CA 90012")]);
  assert.deepEqual(ca.programs.sort(), ["medicaid", "snap"]);
  assert.equal(ca.names.snap, "CalFresh");
  assert.equal(ca.names.medicaid, "Medi-Cal");
  assert.equal(ca.state, "CA");

  const mi = findPrograms([buildView("Michigan Department of Health and Human Services (MDHHS)\nFood Assistance Program (FAP) - Notice of Case Action")]);
  assert.deepEqual(mi.programs, ["snap"]);
  assert.equal(mi.names.snap, "Food Assistance Program");
  assert.equal(mi.state, "MI");

  const none = findPrograms([buildView("Your electric service will be disconnected on January 20, 2027 unless you pay $210.")]);
  assert.deepEqual(none.programs, []);
  assert.equal(none.state, undefined);
});

test("a Spanish Medicaid letter is recognised", () => {
  const es = findPrograms([buildView("Su cobertura de Medicaid terminará el 31 de enero de 2027.\nEstado de Texas")]);
  assert.deepEqual(es.programs, ["medicaid"]);
  assert.equal(es.state, "TX");
});

test("case numbers are read with their label", () => {
  const ids = findCaseIds(buildView("Case Number: 0042-7781\nClient ID 88213456\nNúmero de caso: TX-55120"));
  assert.deepEqual(ids.map((i) => [i.label, i.value]), [["Case Number", "0042-7781"], ["Client ID", "88213456"], ["Número de caso", "TX-55120"]]);
});

test("a number given for asking for a hearing is the hearing line", () => {
  assert.deepEqual(phones("To ask for a hearing, call (217) 555-0170 or write to us.\nQuestions? Call us at (217) 555-0166."),
    [["2175550170", "hearings"], ["2175550166", "office"]]);
});

test("a program name inside a longer one counts once, and never names a state", () => {
  const p = findPrograms([buildView("REQUEST FOR INFORMATION\nSupplemental Nutrition Assistance Program (SNAP)\nPlease send the papers.")]);
  assert.deepEqual(p.programs, ["snap"]);
  assert.equal(p.state, undefined);
  assert.equal(findPrograms([buildView("Arizona Nutrition Assistance\nYour Nutrition Assistance case")]).state, "AZ");
});
