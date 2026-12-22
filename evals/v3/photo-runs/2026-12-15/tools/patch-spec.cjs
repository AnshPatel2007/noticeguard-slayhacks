const fs = require("fs");
const p = "e2e/photo-eval.spec.ts";
let s = fs.readFileSync(p, "utf8");
const sub = (a, b) => { if (s.split(a).length !== 2) throw new Error("anchor: " + a.slice(0, 60)); s = s.replace(a, b); };
sub(`        const started = Date.now();`,
`        if (process.env.PHOTO_EVAL_VARIANT) await page.addInitScript((v) => { (globalThis as { __ngVariant?: string }).__ngVariant = v; }, process.env.PHOTO_EVAL_VARIANT);
        const started = Date.now();`);
sub(`        const result = stored
          ? { id, condition, font, seconds, unclearScreen, pages: (JSON.parse(stored) as { letter: { pages: unknown[] } }).letter.pages }
          : { id, condition, font, seconds, unclearScreen, error: await page.locator("[data-check-error]").innerText() };`,
`        const pagesRead = stored ? (JSON.parse(stored) as { letter: { pages: { ocr?: { words: { box: number[] }[] } }[] } }).letter.pages : [];
        const prep = await page.evaluate((boxes) => {
          const S = (globalThis as { __ngPrepStats?: { w: number; h: number; f: number; sw: number; sh: number; P: number; U: number; small: Float32Array; variant: string }[] }).__ngPrepStats ?? [];
          return S.map((s, i) => ({ variant: s.variant, w: s.w, h: s.h, P: Math.round(s.P), U: Math.round(s.U * 1000) / 1000, r: (boxes[i] ?? []).map((b) => {
            const x = (b[0]! + b[2]!) / 2, y = (b[1]! + b[3]!) / 2;
            const sx = Math.min(s.sw - 1, Math.max(0, x / s.f - 0.5)), sy = Math.min(s.sh - 1, Math.max(0, y / s.f - 0.5));
            const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(s.sw - 1, x0 + 1), y1 = Math.min(s.sh - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
            const bg = (s.small[y0 * s.sw + x0]! * (1 - fx) + s.small[y0 * s.sw + x1]! * fx) * (1 - fy) + (s.small[y1 * s.sw + x0]! * (1 - fx) + s.small[y1 * s.sw + x1]! * fx) * fy;
            return Math.round((bg / s.P) * 100) / 100;
          }) }));
        }, pagesRead.map((p) => (p.ocr?.words ?? []).map((w) => w.box)));
        const result = stored
          ? { id, condition, font, seconds, unclearScreen, prep, pages: pagesRead }
          : { id, condition, font, seconds, unclearScreen, prep, error: await page.locator("[data-check-error]").innerText() };`);
fs.writeFileSync(p, s);
console.log("spec ok");
