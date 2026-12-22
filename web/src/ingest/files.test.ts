import { test } from "node:test";
import assert from "node:assert/strict";
import { isHeic, sniff } from "./files.ts";

const box = (brand: string) => new Uint8Array([0, 0, 0, 24, ...[..."ftyp" + brand].map((c) => c.charCodeAt(0)), 0, 0, 0, 0]);

test("an iPhone HEIC photo is recognized, so the person can be told why it won't open", async () => {
  assert.equal(await isHeic(new Blob([box("heic")])), true);
  assert.equal(await isHeic(new Blob([box("mif1")])), true);
  assert.equal(await isHeic(new Blob([box("isom")])), false, "an MP4 video is not a HEIC photo");
  assert.equal(await isHeic(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])])), false);
});

test("files are identified by their first bytes, not their names", async () => {
  assert.equal(await sniff(new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "letter.txt")), "image");
  assert.equal(await sniff(new File(["%PDF-1.7"], "photo.jpg")), "pdf");
  assert.equal(await sniff(new File([box("heic")], "IMG_0001.HEIC", { type: "image/heic" })), "image");
  assert.equal(await sniff(new File(["hello"], "notes.txt")), "text");
  assert.equal(await sniff(new File([new Uint8Array([1, 2, 3])], "x.bin")), "unknown");
});
