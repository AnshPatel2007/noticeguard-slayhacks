import { test, type Page } from "@playwright/test";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

// Photo evaluation harness (runs only when PHOTO_EVAL_SET is set).
//
// Each letter is drawn as a printed page, "photographed" under a simulated condition (angle,
// shadow, blur, distance, JPEG compression, sensor noise), and then read by the real app: the
// same file input, image preparation and in-browser OCR a person uses. What the app read is
// saved for scripts/eval.ts --read and scripts/photo-report.ts.
//
// These are simulations. Real phone photos (glare, curled paper, low light, messaging-app
// compression) are harder; see docs/USABILITY.md for collecting real ones.
//
//   PHOTO_EVAL_SET=../evals/v3/dev PHOTO_EVAL_OUT=<dir> [PHOTO_EVAL_CONDITIONS=flat,tilted]
//   npx playwright test e2e/photo-eval.spec.ts --project=desktop --workers=4
//
// For a sealed set, point PHOTO_EVAL_OUT inside the sealed folder and look only at the summary.

const SET = process.env.PHOTO_EVAL_SET;
/** Real phone photos instead of simulated ones: a folder of <ID>.p1.jpg, <ID>.p2.jpg, … */
const REAL = process.env.PHOTO_EVAL_REAL;
const OUT = process.env.PHOTO_EVAL_OUT;
const SAVE_IMAGES = process.env.PHOTO_EVAL_IMAGES !== "0";

interface Condition { rotate: [number, number]; tiltX: [number, number]; tiltY: [number, number]; scale: number; shadow: number; blur: number; quality: number; dsf: number; noise: number; warm: boolean }
const CONDITIONS: Record<string, Condition> = {
  flat: { rotate: [-1, 1], tiltX: [0, 2], tiltY: [-1, 1], scale: 1, shadow: 0, blur: 0, quality: 90, dsf: 2.5, noise: 0.04, warm: false },
  tilted: { rotate: [-6, 6], tiltX: [10, 20], tiltY: [-8, 8], scale: 0.95, shadow: 0.15, blur: 0.3, quality: 85, dsf: 2.5, noise: 0.06, warm: false },
  shadow: { rotate: [-3, 3], tiltX: [4, 10], tiltY: [-4, 4], scale: 0.97, shadow: 0.55, blur: 0.4, quality: 80, dsf: 2.5, noise: 0.08, warm: true },
  blurry: { rotate: [-2, 2], tiltX: [2, 6], tiltY: [-3, 3], scale: 0.97, shadow: 0.1, blur: 1.3, quality: 70, dsf: 2, noise: 0.08, warm: false },
  far: { rotate: [-3, 3], tiltX: [3, 8], tiltY: [-3, 3], scale: 0.62, shadow: 0.1, blur: 0.5, quality: 80, dsf: 2.5, noise: 0.06, warm: true },
};
const FONTS = ["Arial, Helvetica, sans-serif", "'Times New Roman', Times, serif", "'Courier New', Courier, monospace"];

/** A small deterministic random generator, so every run photographs a letter the same way. */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

function scene(text: string, c: Condition, rand: () => number, font: string): string {
  const pick = ([a, b]: [number, number]) => a + (b - a) * rand();
  const esc = text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const angle = Math.round(rand() * 360);
  const noise = `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`)}")`;
  return `<!doctype html><html><body style="margin:0;background:#000">
<div id="scene" style="width:1200px;height:1600px;position:relative;overflow:hidden;background:radial-gradient(circle at 30% 20%,#8a7560,#4d3f33 70%);filter:blur(${c.blur}px)">
  <div id="paper" style="position:absolute;left:192px;top:272px;width:816px;height:1056px;box-sizing:border-box;padding:64px 72px;background:${c.warm ? "#fbf6ea" : "#fbfaf8"};color:#1d1d1f;font-family:${font};font-size:15px;line-height:1.32;white-space:pre-wrap;overflow:hidden;
    transform:perspective(1600px) rotateX(${pick(c.tiltX).toFixed(1)}deg) rotateY(${pick(c.tiltY).toFixed(1)}deg) rotateZ(${pick(c.rotate).toFixed(1)}deg) scale(${c.scale});box-shadow:0 18px 50px rgba(0,0,0,.45)">${esc}</div>
  <div style="position:absolute;inset:0;background:linear-gradient(${angle}deg,rgba(0,0,0,0) 35%,rgba(20,15,10,${c.shadow}) 80%);pointer-events:none"></div>
  <div style="position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(0,0,0,.25));pointer-events:none"></div>
  <div style="position:absolute;inset:0;opacity:${c.noise};background-image:${noise};mix-blend-mode:multiply;pointer-events:none"></div>
</div>
<script>
  // Shrink the type to fit the page, but never below 13.5 px (about 10 pt), as real letters are printed.
  const p = document.getElementById("paper"); let size = 15;
  while (p.scrollHeight > p.clientHeight + 1 && size > 13.5) { size -= 0.5; p.style.fontSize = size + "px"; }
</script></body></html>`;
}

/** Splits text that won't fit one printed page (at 10 pt or larger) at a paragraph break. */
async function fitPages(page: Page, text: string, font: string): Promise<string[]> {
  await page.setViewportSize({ width: 1200, height: 1600 });
  await page.setContent(scene(text, CONDITIONS.flat!, () => 0.5, font));
  const fits = await page.evaluate(() => { const p = document.getElementById("paper")!; return p.scrollHeight <= p.clientHeight + 1; });
  if (fits) return [text];
  const paragraphs = text.split(/\n\s*\n/);
  if (paragraphs.length < 2) return [text];
  const half = Math.ceil(paragraphs.length / 2);
  return [...await fitPages(page, paragraphs.slice(0, half).join("\n\n"), font), ...await fitPages(page, paragraphs.slice(half).join("\n\n"), font)];
}

async function photograph(page: Page, text: string, c: Condition, rand: () => number, font: string): Promise<Buffer> {
  await page.setViewportSize({ width: 1200, height: 1600 });
  await page.setContent(scene(text, c, rand, font));
  return page.locator("#scene").screenshot({ type: "jpeg", quality: c.quality, scale: "device" });
}

if (SET && OUT) {
  const setDir = resolve(SET);
  const outDir = resolve(OUT);
  const ids = readdirSync(join(setDir, "letters")).filter((f) => f.endsWith(".txt")).map((f) => f.replace(/\.txt$/, "")).sort();
  const realPhotos = (id: string) => REAL
    ? readdirSync(resolve(REAL)).filter((f) => f.toLowerCase().startsWith(`${id.toLowerCase()}.p`) && /\.p\d+\.(jpe?g|png)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    : [];
  const conditions = REAL ? ["real"] : (process.env.PHOTO_EVAL_CONDITIONS ?? Object.keys(CONDITIONS).join(",")).split(",").filter((c) => CONDITIONS[c]);
  test.describe.configure({ mode: "parallel" });

  for (const condition of conditions) {
    for (const id of REAL ? ids.filter((x) => realPhotos(x).length) : ids) {
      test(`photo ${condition} ${id}`, async ({ browser }, info) => {
        test.skip(info.project.name !== "desktop", "desktop only");
        test.setTimeout(240_000);
        const c = CONDITIONS[condition] ?? CONDITIONS.flat!;
        const dir = join(outDir, condition);
        mkdirSync(dir, { recursive: true });
        const text = readFileSync(join(setDir, "letters", `${id}.txt`), "utf8").replace(/\r\n/g, "\n");
        const label = JSON.parse(readFileSync(join(setDir, "labels", `${id}.json`), "utf8")) as { language?: string };
        const rand = seeded(`${condition}:${id}`);
        const font = FONTS[Math.floor(seeded(id)() * FONTS.length)]!;

        const photos: Buffer[] = [];
        if (REAL) {
          for (const f of realPhotos(id)) photos.push(readFileSync(join(resolve(REAL), f)));
        } else {
          // Render the photos in their own context, so nothing about them reaches the app's page.
          const studio = await browser.newContext({ deviceScaleFactor: c.dsf });
          const shooter = await studio.newPage();
          for (const printed of text.split(/\n=== PAGE BREAK ===\n/)) {
            for (const sheet of await fitPages(shooter, printed, font)) photos.push(await photograph(shooter, sheet, c, rand, font));
          }
          await studio.close();
          if (SAVE_IMAGES) photos.forEach((p, i) => writeFileSync(join(dir, `${id}.p${i + 1}.jpg`), p));
        }

        const context = await browser.newContext();
        const page = await context.newPage();
        await page.clock.setFixedTime(new Date("2026-12-13T15:00:00"));
        // PHOTO_EVAL_MAX_SIDE tries a different OCR image size than the app's default.
        if (process.env.PHOTO_EVAL_MAX_SIDE) await page.addInitScript((n) => { (globalThis as { __ngOcrMaxSide?: number }).__ngOcrMaxSide = n; }, Number(process.env.PHOTO_EVAL_MAX_SIDE));
        const started = Date.now();
        await page.goto("/check/#photo");
        if (label.language === "es") await page.getByLabel("My letter is in Spanish").check();
        const input = page.locator('input[type="file"][accept="image/*"]');
        for (const [i, p] of photos.entries()) await input.setInputFiles({ name: `page${i + 1}.jpg`, mimeType: "image/jpeg", buffer: p });
        await page.getByRole("button", { name: "Read my letter" }).click();
        const done = () => Boolean(sessionStorage.getItem("ng.current")) || Boolean(document.querySelector("[data-check-error]")) || Boolean(document.querySelector("[data-unclear-photo]"));
        await page.waitForFunction(done, undefined, { timeout: 200_000 });
        // The app's "this photo is hard to read" screen: note it, then continue as a person could.
        const unclearScreen = await page.locator("[data-unclear-photo]").isVisible();
        if (unclearScreen) {
          await page.getByRole("button", { name: "Continue anyway" }).click();
          await page.waitForFunction(() => Boolean(sessionStorage.getItem("ng.current")), undefined, { timeout: 30_000 });
        }
        const seconds = (Date.now() - started) / 1000;
        const stored = await page.evaluate(() => sessionStorage.getItem("ng.current"));
        const result = stored
          ? { id, condition, font, seconds, unclearScreen, pages: (JSON.parse(stored) as { letter: { pages: unknown[] } }).letter.pages }
          : { id, condition, font, seconds, unclearScreen, error: await page.locator("[data-check-error]").innerText() };
        writeFileSync(join(dir, `${id}.json`), JSON.stringify(result));
        await context.close();
      });
    }
  }
} else {
  test("photo evaluation (set PHOTO_EVAL_SET and PHOTO_EVAL_OUT to run)", () => {
    test.skip(true, "photo evaluation runs only on request");
  });
}

