import { test } from "node:test";
import assert from "node:assert/strict";
import { headlineFor, isDescriptiveName } from "./program.ts";
import type { Plan } from "../engine/plan/types.ts";

test("generic English program names are told apart from brand names", () => {
  for (const n of ["Food Assistance Program", "Food and Nutrition Services", "Medical Assistance", "Basic Food"]) assert.ok(isDescriptiveName(n), n);
  for (const n of ["CalFresh", "Apple Health", "Healthy Michigan Plan", "BadgerCare Plus", "MassHealth"]) assert.ok(!isDescriptiveName(n), n);
});

test("Spanish shows SNAP instead of an English descriptive name; English keeps the letter's name", () => {
  const plan = { program: "snap", headline: { key: "headline.documents", params: { program: "Food Assistance Program" } } } as unknown as Plan;
  assert.deepEqual(headlineFor(plan, "es").params?.program, { key: "program.snap" });
  assert.equal(headlineFor(plan, "en").params?.program, "Food Assistance Program");
  const brand = { program: "snap", headline: { key: "headline.documents", params: { program: "CalFresh" } } } as unknown as Plan;
  assert.equal(headlineFor(brand, "es").params?.program, "CalFresh");
});
