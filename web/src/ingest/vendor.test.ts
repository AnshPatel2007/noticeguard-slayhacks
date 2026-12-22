import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VENDOR } from "./vendor.ts";

const version = (pkg: string) => JSON.parse(readFileSync(new URL(`../../node_modules/${pkg}/package.json`, import.meta.url), "utf8")).version as string;

test("the vendored reading-tool paths match the installed package versions", () => {
  assert.equal(VENDOR.tesseract, version("tesseract.js"));
  assert.equal(VENDOR.tesseractCore, version("tesseract.js-core"));
  assert.equal(VENDOR.tessdata, version("@tesseract.js-data/eng"));
  assert.equal(VENDOR.tessdata, version("@tesseract.js-data/spa"));
  assert.equal(VENDOR.pdfjs, version("pdfjs-dist"));
});
