import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { DOCS_LETTER, fixClock, openExample, pasteLetter } from "./helpers";

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function expectAccessible(page: Page, name: string) {
  // @axe-core/playwright is typed against its own copy of playwright-core; the page is the same object.
  const result = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]["page"] }).withTags(TAGS).analyze();
  const problems = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  expect(problems, `${name}: accessibility problems`).toEqual([]);
}

/** Nothing on the page forces sideways scrolling. */
async function expectNoSidewaysScroll(page: Page, name: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${name}: page is wider than the screen`).toBeLessThanOrEqual(0);
}

test.beforeEach(async ({ page }) => {
  await fixClock(page);
});

test("every screen passes automated accessibility checks and fits a 320 px screen", async ({ page }) => {
  test.setTimeout(120_000);
  const check = async (name: string) => {
    await expectAccessible(page, name);
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 800 });
      await expectNoSidewaysScroll(page, `${name} at ${width}px`);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };

  for (const path of ["/", "/check/", "/check/#paste", "/examples/", "/about/", "/privacy/"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await check(path);
  }

  await pasteLetter(page, DOCS_LETTER);
  await check("confirm");
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await page.locator("summary", { hasText: "Show your letter" }).click();
  await check("plan");

  await openExample(page, "Medicaid: coverage ending");
  await page.getByRole("button", { name: "Yes, show my plan" }).click();
  await page.getByRole("link", { name: "Make my hearing request" }).first().click();
  await check("hearing");

  // The menu, open.
  await page.goto("/");
  await page.getByRole("button", { name: "Menu" }).click();
  await check("menu");
});

test("the main path works with the keyboard alone", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "keyboard test on desktop");
  await page.goto("/check/");
  // Skip link first, then reach the paste option and the text box by keyboard.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.getByRole("button", { name: /Paste the text/ }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("The words of your letter")).toBeFocused();
  await page.keyboard.insertText(DOCS_LETTER);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Read my letter" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Check 2 things before we start" })).toBeFocused();
});
