import { expect, test } from "@playwright/test";
import { DOCS_LETTER, expectNoCookies, expectPrivate, fixClock, makePdf, openExample, pasteLetter, watch } from "./helpers";

/** Every distinctive word and number in a text: what must never appear in any request. */
function pieces(text: string): string[] {
  return [...new Set(text.match(/[\p{L}\p{N}][\p{L}\p{N}-]{4,}/gu) ?? [])];
}

test("a whole session sends no piece of the letter or of what the person typed, even to our own site", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await fixClock(page);
  const { requests, violations, failures } = watch(page);
  const typed = "Jordan Quintanilla-Herrera";

  await pasteLetter(page, DOCS_LETTER);
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await page.locator("summary", { hasText: "Show your letter" }).click();
  await page.getByRole("button", { name: "Español" }).first().click();
  await page.getByRole("button", { name: "English" }).first().click();
  await page.getByRole("link", { name: "How it works" }).first().click();
  await expect(page).toHaveURL(/\/about\/$/);
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "SNAP needs papers from you." })).toBeVisible();

  await openExample(page, "Medicaid: coverage ending");
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await page.getByRole("link", { name: "Make my hearing request" }).first().click();
  // Chrome's enhanced spell check would send typed text to Google, so it is off where it matters.
  await expect(page.getByLabel("Your full name")).toHaveAttribute("spellcheck", "false");
  await page.getByLabel("Your full name").fill(typed);
  await page.getByLabel("Your phone number (optional)").fill("2175550111");
  await page.getByRole("link", { name: "Back to your plan" }).click();

  await page.goto("/check/#file");
  await page.locator('input[type="file"]').setInputFiles({ name: "my-letter.pdf", mimeType: "application/pdf", buffer: makePdf(DOCS_LETTER.split("\n")) });
  await expect(page.getByRole("heading", { level: 1, name: "Check 2 things before we start" })).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState("networkidle");

  const exampleText = await page.evaluate(() => sessionStorage.getItem("ng.current") ?? "");
  expect(exampleText).toContain("4471-0932"); // the letter is in this tab's storage, and only there
  expectPrivate(requests, baseURL!, [...pieces(DOCS_LETTER), ...pieces(typed), "2175550111", "MC-208-3391", "my-letter"]);
  await expectNoCookies(page);
  expect(violations).toEqual([]);
  expect(failures, "missing files").toEqual([]);
});

test("the privacy check itself catches a leak to our own site", async ({ page, baseURL }) => {
  const { requests } = watch(page);
  await page.goto("/");
  // A same-origin GET that smuggles a case number in the query, and one in an unlisted path.
  await page.evaluate(async () => {
    await fetch("/vendor/manifest.json?c=4471-0932").catch(() => undefined);
    await fetch("/check/4471-0932/").catch(() => undefined);
  });
  expect(() => expectPrivate(requests, baseURL!, ["4471-0932"])).toThrow(/query string|allowlist|4471-0932/);
});

test("the home page sends nothing to any other site and is served with the privacy policy headers", async ({ page, baseURL }) => {
  const { requests, violations } = watch(page);
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("connect-src 'self'");
  expect(headers["content-security-policy"]).toContain("form-action 'none'");
  expect(headers["referrer-policy"]).toBe("no-referrer");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForLoadState("networkidle");

  // Link prefetching makes same-origin GET and HEAD requests for our own pages; nothing else.
  expectPrivate(requests, baseURL!, []);
  expect(violations).toEqual([]);
});

test("every page is served with the privacy headers", async ({ request }) => {
  for (const path of ["/", "/check/", "/plan/", "/plan/hearing/", "/examples/", "/about/", "/privacy/", "/vendor/manifest.json"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    const csp = response.headers()["content-security-policy"] ?? "";
    expect(csp, path).toContain("connect-src 'self'");
    expect(csp, path).toContain("form-action 'none'");
    expect(response.headers()["referrer-policy"], path).toBe("no-referrer");
  }
});

test("an unknown address shows a friendly page with a way forward", async ({ page }) => {
  const response = await page.goto("/no-such-page/");
  expect(response?.status()).toBe(404);
  await expect(page.locator("#main").getByRole("link", { name: "Check a letter" })).toBeVisible();
});
