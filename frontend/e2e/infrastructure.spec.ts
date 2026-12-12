import { expect, test } from "@playwright/test";

const catalogURL = "http://127.0.0.1:8000/catalog";

test("loads the actual synthetic catalog as named examples", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("notice revision");
  await expect(page.getByRole("heading", { name: "Try a template revision" })).toBeVisible();
  await expect(page.getByRole("button", { name: /older template is pasted in/ })).toBeVisible();
  await page.getByText("Choose any versions").click();
  await expect(page.getByLabel("Notice template").locator("option", { hasText: "Ketterwick County" })).toHaveCount(1);
  await expect(page.locator(".custom-picker").getByRole("button", { name: "Run comparison" })).toBeDisabled();
});

test("handles catalog failure and recovers without reloading", async ({ page }) => {
  await page.route(catalogURL, (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Examples unavailable");
  await page.unroute(catalogURL);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("button", { name: /older template is pasted in/ })).toBeEnabled();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

test("rejects an invalid catalog response", async ({ page }) => {
  await page.route(catalogURL, (route) => route.fulfill({
    json: { status: "invalid" },
    headers: { "access-control-allow-origin": "http://127.0.0.1:3000" },
  }));
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("unexpected response");
  await expect(page.locator(".scenario-card")).toHaveCount(0);
});
