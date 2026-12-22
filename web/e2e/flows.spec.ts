import { expect, test } from "@playwright/test";
import {
  BEFORE_LETTER, CONFLICT_LETTER, DOCS_LETTER, expectPrivate, fixClock, makePdf, openExample, pasteLetter, readDownload, watch,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await fixClock(page);
});

test("a pasted letter: check the key date, then the plan, a calendar file and the letter's own words", async ({ page, baseURL }) => {
  const { requests, violations } = watch(page);
  await pasteLetter(page, DOCS_LETTER);
  await expect(page.getByText("SNAP needs papers from you.")).toBeVisible();
  await expect(page.getByText("Monday, January 4, 2027")).toBeVisible();
  await page.getByRole("button", { name: "Yes, show my plan" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "SNAP needs papers from you." })).toBeVisible();
  await expect(page.getByText("21 days left").first()).toBeVisible();
  await expect(page.locator("#papers").getByText("Proof of income for the last 30 days")).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Add to calendar" }).first().click(),
  ]);
  const ics = await readDownload(download);
  expect(ics).toContain("SUMMARY:Letter deadline");
  expect(ics).toContain("DTSTART;VALUE=DATE:20270104");
  expect(ics).not.toMatch(/SNAP|4471/);

  await page.getByRole("button", { name: "See it in your letter" }).first().click();
  await expect(page.locator("mark.flash")).toBeVisible();
  await expect(page.locator("mark.flash")).toContainText("January 4, 2027");

  expectPrivate(requests, baseURL!, ["4471-0932", "Proof of income", "LAKEVIEW"]);
  expect(violations).toEqual([]);
});

test("a corrected 'before' date keeps the day before as the last day, and is marked as checked", async ({ page }) => {
  await pasteLetter(page, BEFORE_LETTER);
  await expect(page.getByText("Friday, January 8, 2027", { exact: true })).toBeVisible();
  await expect(page.getByText('Your letter says "before January 9, 2027", so the last day is Friday, January 8, 2027.')).toBeVisible();
  await page.getByRole("button", { name: "Fix this date" }).click();
  await page.getByLabel("The date in your letter").fill("2027-01-12");
  await page.getByRole("button", { name: "Use this date" }).click();
  await expect(page.getByText("Monday, January 11, 2027").first()).toBeVisible();
  await expect(page.getByText("You checked this date")).toBeVisible();
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.getByText("Monday, January 11, 2027").first()).toBeVisible();
});

test("two dates for one deadline: both are shown and the earlier one is suggested", async ({ page }) => {
  await pasteLetter(page, CONFLICT_LETTER);
  await expect(page.getByText("Your letter gives more than one date for this. Which one is right?")).toBeVisible();
  const radios = page.getByRole("group", { name: /more than one date/ }).getByRole("radio");
  await expect(radios).toHaveCount(2);
  await expect(radios.first()).toBeChecked();
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.getByText("Monday, January 4, 2027").first()).toBeVisible();
  await expect(page.getByText("You chose a different date for this.")).toBeVisible();
});

test("a Medicaid closing: the hearing request never picks the continued-coverage answer for you", async ({ page, baseURL }) => {
  const { requests } = watch(page);
  await openExample(page, "Medicaid: coverage ending");
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your Medicaid is ending because of paperwork. You may still be able to fix this." })).toBeVisible();
  // A closure over paperwork: sending what they asked for comes first; the keep-benefits decision
  // for the same day is the next step, with its date.
  await expect(page.getByText("Send what your letter asks for by this date. That may fix the problem.")).toBeVisible();
  const decide = page.getByRole("listitem").filter({ hasText: "decide if you want your benefits to stay the same" });
  await expect(decide).toBeVisible();
  await expect(decide).toContainText("December 30, 2026");

  await page.getByRole("link", { name: "Make my hearing request" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Ask for a fair hearing" })).toBeVisible();
  for (const name of ["Yes, keep them the same", "No, don't keep them the same", "I'm not sure yet. I'll ask legal aid first."]) {
    await expect(page.getByRole("radio", { name })).not.toBeChecked();
  }
  await expect(page.getByText("If you lose the hearing, you may have to pay back what you got while you waited.")).toBeVisible();
  await page.getByLabel("Your full name").fill("Jordan Rivera");
  await page.getByRole("radio", { name: "Yes, keep them the same" }).check();
  const preview = page.locator("pre");
  await expect(preview).toContainText("Jordan Rivera");
  await expect(preview).toContainText("Please continue my benefits until the hearing decision.");
  await expect(preview).toContainText("Case number: MC-208-3391");
  expectPrivate(requests, baseURL!, ["Jordan", "MC-208-3391"]);
});

test("'Done' clears the letter from this browser", async ({ page }) => {
  await pasteLetter(page, DOCS_LETTER);
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  expect(await page.evaluate(() => sessionStorage.getItem("ng.current"))).not.toBeNull();
  await page.getByRole("button", { name: "Done: clear this letter" }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => sessionStorage.getItem("ng.current"))).toBeNull();
  await page.goto("/plan/");
  await expect(page.getByRole("heading", { level: 1, name: "No letter to show" })).toBeVisible();
});

test("the plan switches to Spanish without reading the letter again", async ({ page }) => {
  await pasteLetter(page, DOCS_LETTER);
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await page.getByRole("button", { name: "Español" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "SNAP necesita documentos de usted." })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "SNAP necesita documentos de usted." })).toBeVisible();
});

test("a PDF is read in the browser", async ({ page, baseURL }) => {
  const { requests, violations } = watch(page);
  await page.goto("/check/#file");
  await page.locator('input[type="file"]').setInputFiles({
    name: "letter.pdf",
    mimeType: "application/pdf",
    buffer: makePdf(DOCS_LETTER.split("\n")),
  });
  await expect(page.getByRole("heading", { level: 1, name: "Check 2 things before we start" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Monday, January 4, 2027")).toBeVisible();
  expectPrivate(requests, baseURL!, ["4471-0932"]);
  expect(violations).toEqual([]);
});

test("an iPhone HEIC photo this browser can't open says why, and what to do instead", async ({ page }) => {
  await page.goto("/check/#photo");
  // A HEIC header with no image behind it: Chromium can't decode it, as on Windows and Android.
  const heic = Buffer.from([0, 0, 0, 24, ..."ftypheic".split("").map((c) => c.charCodeAt(0)), 0, 0, 0, 0, 0, 0, 0, 0]);
  await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "IMG_0412.HEIC", mimeType: "image/heic", buffer: heic });
  await page.getByRole("button", { name: "Read my letter" }).click();
  await expect(page.getByText("HEIC, used by iPhones")).toBeVisible({ timeout: 30_000 });
});

test("the examples all open a plan", async ({ page }) => {
  for (const title of ["SNAP: papers needed", "SNAP: missed interview", "Medicaid: work rule", "SNAP: application denied", "In Spanish: SNAP renewal"]) {
    await openExample(page, title);
    await page.getByRole("button", { name: "Yes, show my plan" }).click();
    await expect(page.getByText("Do this first").first()).toBeVisible();
  }
  await openExample(page, "A suspicious text message");
  await expect(page.getByRole("heading", { level: 1, name: "Be careful: this message may be a scam." })).toBeVisible();
  await expect(page.getByRole("link", { name: /Call/ })).toHaveCount(1); // only 2-1-1, never the scam's number
});

test("every page says it is a test version, also when a plan is printed", async ({ page }) => {
  for (const path of ["/", "/check/", "/examples/", "/about/", "/privacy/"]) {
    await page.goto(path);
    await expect(page.getByText("No lawyer or benefits office has reviewed it."), path).toBeVisible();
  }
  await page.getByRole("link", { name: "About this test" }).click();
  await expect(page.getByRole("heading", { name: "This is a test version" })).toBeVisible();
  await openExample(page, "SNAP: papers needed");
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByText("No lawyer or benefits office has reviewed it.")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  await page.getByRole("button", { name: "Español" }).click();
  await expect(page.getByText("Ningún abogado ni oficina de beneficios la ha revisado.")).toBeVisible();
});

test("a deadline counted from a letter date we can't find: kept in the letter's words, then counted from the date the person types", async ({ page }) => {
  await pasteLetter(page, [
    "GEORGIA DEPARTMENT OF HUMAN SERVICES",
    "NOTICE OF DENIAL",
    "Your application for Medicaid has been denied.",
    "If you disagree with this decision, you have the right to request a hearing.",
    "You must request a hearing within 30 days of the date of this notice.",
  ].join("\n"));
  await expect(page.getByRole("heading", { name: "The date your letter was written" })).toBeVisible();
  // Without the date, the plan keeps the letter's words and offers to enter it.
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.locator("[data-relative-deadline]")).toContainText("within 30 days of the date of this notice");
  await page.getByRole("button", { name: "Enter your letter's date" }).click();
  await page.getByLabel("The date printed on your letter").fill("2026-12-10");
  await page.getByRole("button", { name: "Count from this date" }).click();
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.locator("[data-relative-deadline]")).toHaveCount(0);
  await expect(page.getByText("January 9, 2027").first()).toBeVisible();
});
