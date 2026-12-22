import { expect, test } from "@playwright/test";
import { DOCS_LETTER, fixClock, openExample } from "./helpers";

// The Privacy page says the app can open without internet after a first visit. This proves it.
test("after one visit, the app opens and checks a letter with no internet", async ({ page, context }) => {
  await fixClock(page);
  await page.goto("/");
  // The service worker stores the app's files when it installs; "ready" means that finished.
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.goto("/check/");
  await page.getByRole("button", { name: /Paste the text/ }).click();
  await page.getByLabel("The words of your letter").fill(DOCS_LETTER);
  await page.getByRole("button", { name: "Read my letter" }).click();
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "SNAP needs papers from you." })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "SNAP needs papers from you." })).toBeVisible();

  await openExample(page, "Medicaid: coverage ending");
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await expect(page.getByText("Do this first").first()).toBeVisible();
  await context.setOffline(false);
});

test("the stored files are the app's own, never anything from a letter", async ({ page }) => {
  await fixClock(page);
  await page.goto("/");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await page.goto("/check/");
  await page.getByRole("button", { name: /Paste the text/ }).click();
  await page.getByLabel("The words of your letter").fill(DOCS_LETTER);
  await page.getByRole("button", { name: "Read my letter" }).click();
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  const stored = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) urls.push(new URL(r.url).pathname);
    return urls;
  });
  expect(stored.length).toBeGreaterThan(10);
  for (const path of stored) expect(path).toMatch(/^\/($|(check|plan|plan\/hearing|examples|about|privacy)\/$|_next\/static\/|vendor\/|.*\.txt$)/);
  expect(stored.join(" ")).not.toMatch(/4471|LAKEVIEW|Proof/i);
});
