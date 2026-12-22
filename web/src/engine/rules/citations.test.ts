import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CITATIONS } from "./citations.data.ts";

const pinned = (file: string) => readFileSync(new URL(`./ecfr/${file}`, import.meta.url), "utf8");

test("every regulation excerpt appears word for word in its pinned eCFR text", () => {
  for (const c of CITATIONS.filter((x) => x.kind === "regulation")) {
    assert.ok(c.pinned, `${c.id} has no pinned file`);
    assert.ok(pinned(c.pinned).includes(c.excerpt), `${c.id}: excerpt not found verbatim in ${c.pinned}`);
  }
});

test("every citation has a source link, a verbatim excerpt and a retrieval date", () => {
  const ids = new Set<string>();
  for (const c of CITATIONS) {
    assert.ok(!ids.has(c.id), `duplicate citation id ${c.id}`);
    ids.add(c.id);
    assert.match(c.url, /^https:\/\//, `${c.id} url`);
    assert.ok(c.excerpt.length >= 20, `${c.id} excerpt`);
    assert.match(c.retrieved, /^\d{4}-\d{2}-\d{2}$/, `${c.id} retrieved`);
    assert.ok(c.title.length > 3, `${c.id} title`);
  }
});

test("the pinned eCFR manifest lists every pinned file", () => {
  const manifest = JSON.parse(pinned("manifest.json")) as { sections: Record<string, { file: string }> };
  const files = new Set(Object.values(manifest.sections).map((s) => s.file));
  for (const c of CITATIONS.filter((x) => x.pinned)) assert.ok(files.has(c.pinned!), `${c.pinned} missing from manifest`);
});
