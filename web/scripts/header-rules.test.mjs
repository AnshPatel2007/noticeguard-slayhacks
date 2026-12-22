import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compileRules, headersFor, sourceToRegExp } from "./header-rules.mjs";

test("a (.*) wildcard matches every path, and other characters are literal", () => {
  const all = sourceToRegExp("/(.*)");
  for (const p of ["/", "/check/", "/plan/hearing/", "/vendor/tessdata@1.0.0/eng.traineddata.gz", "/404.html"]) assert.ok(all.test(p), p);
  const vendor = sourceToRegExp("/vendor/(.*)");
  assert.ok(vendor.test("/vendor/manifest.json"));
  assert.ok(!vendor.test("/check/"));
  assert.ok(!sourceToRegExp("/a.b").test("/axb"));
});

test("every path the app serves gets the security headers from vercel.json", () => {
  const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const rules = compileRules(vercel.headers);
  for (const p of ["/", "/check/", "/plan/", "/plan/hearing/", "/privacy/", "/vendor/tesseract.js@7.0.0/worker.min.js", "/_next/static/chunks/x.js"]) {
    const h = headersFor(rules, p);
    assert.match(h["Content-Security-Policy"] ?? "", /connect-src 'self'/, p);
    assert.equal(h["Referrer-Policy"], "no-referrer", p);
  }
  assert.match(headersFor(rules, "/vendor/manifest.json")["Cache-Control"] ?? "", /immutable/);
  assert.match(headersFor(rules, "/sw.js")["Cache-Control"] ?? "", /no-cache/);
  assert.match(headersFor(rules, "/sw.js")["Content-Security-Policy"] ?? "", /connect-src 'self'/);
});
