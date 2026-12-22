import { test } from "node:test";
import assert from "node:assert/strict";
import { en } from "./en.ts";
import { es } from "./es.ts";
import { formatDate, formatTime, t } from "./t.ts";
import { fleschKincaidGrade } from "../lib/readability.ts";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("English and Spanish have the same keys, no empty strings, and the same placeholders", () => {
  assert.deepEqual(Object.keys(es).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    assert.ok(en[key].trim().length > 0, `en ${key} is empty`);
    assert.ok(es[key].trim().length > 0, `es ${key} is empty`);
    assert.deepEqual(placeholders(es[key]), placeholders(en[key]), `placeholders differ for ${key}`);
  }
});

test("messages resolve parameters, including nested message references", () => {
  assert.equal(t("en", { key: "headline.documents", params: { program: { key: "program.snap" } } }), "SNAP needs papers from you.");
  assert.equal(t("es", { key: "headline.documents", params: { program: "CalFresh" } }), "CalFresh necesita documentos de usted.");
  assert.equal(t("en", "date.daysLeft.many", { n: 26 }), "26 days left");
});

test("dates and times are formatted for each language without time-zone shifts", () => {
  assert.equal(formatDate("2027-01-08", "en"), "Friday, January 8, 2027");
  assert.equal(formatDate("2027-01-08", "es"), "viernes, 8 de enero de 2027");
  assert.equal(formatDate("2027-01-01", "en", "short"), "Jan 1, 2027");
  assert.match(formatTime("13:30", "en"), /^1:30\sPM$/);
});

test("English text is written for an average reading level of about 6th grade", () => {
  // The hearing request's own lines ("hearing.letter.*") are addressed to the agency and use the
  // standard terms it expects ("continue my benefits"), so they are exempt.
  const grades = Object.entries(en)
    .filter(([key, text]) => text.split(/\s+/).length >= 8 && !key.startsWith("program.") && !key.startsWith("hearing.letter."))
    .map(([key, text]) => ({ key, grade: fleschKincaidGrade(text) }));
  const mean = grades.reduce((sum, g) => sum + g.grade, 0) / grades.length;
  const hard = grades.filter((g) => g.grade > 10).map((g) => `${g.key} (${g.grade.toFixed(1)})`);
  assert.ok(mean <= 7, `mean grade ${mean.toFixed(1)}`);
  assert.deepEqual(hard, [], "no message above grade 10");
});
