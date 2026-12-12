import { expect, test } from "@playwright/test";

const catalogURL = "http://127.0.0.1:8000/catalog";

test("opens on checking a notice and loads the examples", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check a SNAP denial notice");
  await expect(page.getByRole("button", { name: "Check notice" })).toBeDisabled();
  await page.getByRole("link", { name: "Examples" }).click();
  await expect(page).toHaveURL(/view=examples/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Examples");
  await expect(page.getByRole("button", { name: /older template is pasted in/ })).toBeVisible();
  await page.getByText("Choose any two versions to compare").click();
  await expect(page.getByLabel("County").locator("option", { hasText: "Ketterwick County" })).toHaveCount(1);
  await expect(page.locator(".custom-picker").getByRole("button", { name: "Compare these versions" })).toBeDisabled();
});

test("handles a catalog failure and recovers without reloading", async ({ page }) => {
  await page.route(catalogURL, (route) => route.abort());
  await page.goto("/?view=examples");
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
  await page.goto("/?view=examples");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("unexpected response");
  await expect(page.locator(".scenario-card")).toHaveCount(0);
});
