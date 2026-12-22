import { expect, test } from "@playwright/test";
import { DOCS_LETTER, expectPrivate, fixClock, watch } from "./helpers";

// A real photo read: the letter is drawn as an image, then read by tesseract.js in the browser,
// with the engine and language model served from this site.
test("a photo of a letter is read on the device", async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== "desktop", "one OCR run is enough");
  test.setTimeout(180_000);
  await fixClock(page);

  await page.setViewportSize({ width: 900, height: 1200 });
  await page.setContent(`<div id="sheet" style="background:#fff;color:#111;padding:48px;width:780px;font:22px/1.5 Arial,sans-serif;white-space:pre-wrap">${DOCS_LETTER.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</div>`);
  const photo = await page.locator("#sheet").screenshot({ type: "png" });

  const { requests, violations } = watch(page);
  await page.goto("/check/#photo");
  await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "letter.png", mimeType: "image/png", buffer: photo });
  await page.getByRole("button", { name: "Read my letter" }).click();
  // A photo adds a third check: the number to call, beside a crop of the photo.
  await expect(page.getByRole("heading", { level: 1, name: "Check 3 things before we start" })).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText("Monday, January 4, 2027")).toBeVisible();
  await expect(page.locator('figure img[src^="blob:"]').first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "The number to call" })).toBeVisible();
  await expect(page.getByText("(217) 555-0142").first()).toBeVisible();
  // Correcting it changes the number everywhere in the plan.
  await page.getByRole("button", { name: "Fix this number" }).click();
  await page.getByLabel("The number in your letter, with the area code").fill("217-555-0149");
  await page.getByRole("button", { name: "Use this number" }).click();
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.getByRole("link", { name: /Call \(217\) 555-0149/ }).first()).toBeVisible();

  const vendor = requests.map((r) => new URL(r.url()).pathname).filter((p) => p.startsWith("/vendor/"));
  expect(vendor.some((p) => p.includes("eng.traineddata"))).toBe(true);
  expect(vendor.some((p) => p.includes("spa.traineddata")), "the Spanish model is only loaded for Spanish letters").toBe(false);
  expectPrivate(requests, baseURL!, ["4471-0932"]);
  expect(violations).toEqual([]);
});

// "Continue anyway" on a photo the app found hard to read: the plan must say parts may be missing,
// and must not show rights or sure dates from a guessed reading.
test("continuing with an unclear photo never gives a plan that looks complete", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one OCR run is enough");
  test.setTimeout(180_000);
  await fixClock(page);
  await page.setViewportSize({ width: 900, height: 1200 });
  await page.setContent(`<div id="sheet" style="background:#fff;color:#111;padding:48px;width:780px;font:15px/1.4 Arial,sans-serif;white-space:pre-wrap;filter:blur(1.9px)">${DOCS_LETTER.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</div>`);
  const photo = await page.locator("#sheet").screenshot({ type: "png" });
  await page.goto("/check/#photo");
  await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "letter.png", mimeType: "image/png", buffer: photo });
  await page.getByRole("button", { name: "Read my letter" }).click();
  await expect(page.getByRole("heading", { name: "This photo is hard to read" })).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText("parts of your letter may be missing from the plan")).toBeVisible();
  await page.getByRole("button", { name: "Continue anyway" }).click();
  await expect(page.getByText("Parts of your letter may be missing", { exact: false }).first()).toBeVisible({ timeout: 30_000 });
  const yes = page.getByRole("button", { name: "Yes, show my plan" });
  if (await yes.isEnabled()) await yes.click();
  else { await page.getByRole("radio").first().check(); await yes.click(); }
  await expect(page.getByRole("heading", { level: 1, name: "We couldn't read this photo clearly." })).toBeVisible();
  await expect(page.getByText("parts of your letter may be missing from this plan")).toBeVisible();
  await expect(page.getByText("We can't tell which rights apply from a photo this hard to read.")).toBeVisible();
});

test("when only one page of a photo letter is unclear, it is named and can be retaken on its own", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one OCR run is enough");
  test.setTimeout(240_000);
  await fixClock(page);
  await page.setViewportSize({ width: 900, height: 1200 });
  const sheet = (style: string) => `<div id="sheet" style="background:#fff;color:#111;padding:48px;width:780px;white-space:pre-wrap;${style}">${DOCS_LETTER.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</div>`;
  await page.setContent(sheet("font:22px/1.5 Arial,sans-serif"));
  const clear = await page.locator("#sheet").screenshot({ type: "png" });
  await page.setContent(sheet("font:15px/1.4 Arial,sans-serif;filter:blur(1.9px)"));
  const blurred = await page.locator("#sheet").screenshot({ type: "png" });
  await page.goto("/check/#photo");
  await expect(page.locator("[data-pdf-tip]")).toContainText("upload the PDF");
  const input = page.locator('input[type="file"][accept="image/*"]');
  await input.setInputFiles({ name: "p1.png", mimeType: "image/png", buffer: clear });
  await input.setInputFiles({ name: "p2.png", mimeType: "image/png", buffer: blurred });
  await page.getByRole("button", { name: "Read my letter" }).click();
  await expect(page.getByRole("heading", { name: "This photo is hard to read" })).toBeVisible({ timeout: 200_000 });
  await expect(page.locator("[data-weak-pages]")).toHaveText("Page 2 is hard to read. The other pages look clear.");
  await page.getByRole("button", { name: "Take those pages again" }).click();
  // Page 1 is kept; page 2 is marked, with its own retake button.
  await expect(page.getByRole("img", { name: "Page 1" })).toBeVisible();
  await expect(page.locator("[data-weak-shot]")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Take page 2 again" })).toBeVisible();
  await page.getByRole("button", { name: "Take page 2 again" }).click();
  await input.setInputFiles({ name: "p2-again.png", mimeType: "image/png", buffer: clear });
  await expect(page.locator("[data-weak-shot]")).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Page 2" })).toBeVisible();
});

test("the upload screen tells text PDFs from scanned ones", async ({ page }) => {
  await page.goto("/check/#file");
  await expect(page.locator("[data-pdf-kinds]")).toContainText("A scanned PDF is only a picture of the paper");
});
