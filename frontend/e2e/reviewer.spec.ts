import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

async function openScenario(page: Page, title: RegExp) {
  await page.goto("/");
  await page.getByRole("button", { name: title }).click();
  await expect(page.locator("#result-title")).toBeVisible();
}

async function choose(page: Page, mode: "compare" | "audit", template: string, first: string, second?: string) {
  await page.goto("/");
  await page.getByText("Choose any versions").click();
  if (mode === "audit") await page.getByRole("button", { name: "Check one version" }).click();
  await page.getByLabel("Notice template").selectOption(template);
  await page.getByLabel(mode === "audit" ? /^Version/ : /^Original version/).selectOption(first);
  if (second) await page.getByLabel(/^Revision/).selectOption(second);
  await page.locator(".custom-picker").getByRole("button", { name: mode === "audit" ? "Run check" : "Run comparison" }).click();
  await expect(page.locator("#result-title")).toBeVisible();
}

const findings = (page: Page) => page.getByRole("region", { name: /What changed|Problems found/ });

async function expand(page: Page, name: RegExp) {
  const toggle = findings(page).getByRole("button", { name });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
}

test("finds a contradiction only the AI can see and navigates both passages", async ({ page }) => {
  await openScenario(page, /older template is pasted in/);
  await expect(page.getByText(/AI review included/)).toBeVisible();
  await expect(page.getByText(/What the editor changed:/)).toBeVisible();
  await expect(page.locator(".summary-introduced")).toContainText("1");
  const row = findings(page).getByRole("button", { name: /New in revision.*Found by AI.*contradicts itself/ });
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(findings(page).getByText(/AI's explanation \(not verified\)/).first()).toBeVisible();
  const links = findings(page).getByRole("button", { name: "Show in Decision notice" });
  await links.nth(0).click();
  await expect(page.locator("mark")).toContainText("has been denied");
  await expect(page.locator("mark")).toBeFocused();
  await links.nth(1).click();
  await expect(page.locator("mark")).toContainText("will be issued on an EBT card");
  await expect(page.locator(".line-revised")).toHaveCount(1);
});

test("rules catch a wrong hearing deadline and cite the state regulation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openScenario(page, /hearing deadline is updated/);
  await expand(page, /New in revision.*Found by rules.*hearing deadline is wrong/);
  await expect(findings(page).getByText(/gives 60 days to request a fair hearing; SNAP allows 90/).first()).toBeVisible();
  await findings(page).getByText("Regulation", { exact: false }).first().click();
  await expect(findings(page).getByText("18 NYCRR 358-3.5(b)(2)", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /Open NYH source/ }).first()).toHaveAttribute("href", /^https:/);
  await findings(page).getByRole("button", { name: /^Show in/ }).last().click();
  await expect(page.locator("mark")).toContainText("60 days");

  const screenshotDir = process.env.NOTICEGUARD_SCREENSHOTS;
  if (screenshotDir) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(screenshotDir, "desktop.png"), fullPage: true, style: "nextjs-portal { display: none; }" });
  }

  await findings(page).getByText("Reviewer decision", { exact: true }).click();
  await findings(page).getByRole("combobox", { name: "Decision", exact: true }).selectOption("Confirm");
  await findings(page).getByLabel("Rationale").fill("SNAP allows 90 days; the revision says 60.");
  await findings(page).getByRole("button", { name: "Save decision" }).click();
  await expect(page.getByText("Saved for this session.")).toBeVisible();
  await expect(findings(page).getByRole("button", { name: /decision saved/ })).toBeVisible();
});

test("a full plain-language rewrite raises no false alarms", async ({ page }) => {
  await openScenario(page, /rewritten in plain language/);
  await expect(page.locator(".summary-introduced")).toContainText("0");
  await expect(findings(page).getByText(/No differences in the checks both versions could assess/)).toBeVisible();
  expect(await page.locator(".line-revised").count()).toBeGreaterThan(10);
});

test("turning AI off re-runs the comparison with rules only", async ({ page }) => {
  await openScenario(page, /letter is streamlined/);
  await expect(findings(page).getByRole("button", { name: /Found by AI.*reason is too vague/ })).toBeVisible();
  await page.getByRole("switch").focus();
  await page.keyboard.press("Space");
  await expect(page.locator(".ai-line")).toContainText("AI review off");
  await expect(page.getByRole("switch")).toBeFocused();
  await expect(findings(page).getByRole("button", { name: /reason is too vague/ })).toHaveCount(0);
  const queue = page.getByRole("region", { name: "Needs a person" });
  await expect(queue.getByText("Specific reason for the denial").first()).toBeVisible();
});

test("refuses to prove absence when an enclosure is missing", async ({ page }) => {
  await openScenario(page, /without its rights enclosure/);
  await expect(page.getByText("Incomplete packet")).toBeVisible();
  await expect(findings(page).getByRole("button", { name: /missing/ })).toHaveCount(0);
  const queue = page.getByRole("region", { name: "Needs a person" });
  await expect(queue.getByText("Right to a fair hearing").first()).toBeVisible();
  await expect(queue.getByText(/cannot be proven/).first()).toBeVisible();
});

test("keeps rules findings usable after a rejected AI response", async ({ page }) => {
  await page.route("**/audit?ai=recorded", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.semantic = { provider: "gemini", status: "invalid", model: "transport-test" };
    body.semantic_checks_used = [];
    body.semantic_outcomes = [];
    await route.fulfill({ response, json: body });
  });
  await choose(page, "audit", "F2", "v3");
  await expect(page.getByText(/The AI response was rejected/)).toBeVisible();
  await expand(page, /hearing deadline is wrong/);
  await expect(findings(page).getByText("Rules engine", { exact: true })).toBeVisible();
});

test("shows an AI answer that the validator rejected", async ({ page }) => {
  await page.route("**/audit?ai=recorded", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.semantic_rejections = [{ check: "QA02", reason: "The cited passage numbers are invalid for this judgment." }];
    const row = body.run.outcomes.find((r: { check: string }) => r.check === "QA02");
    Object.assign(row, { status: "needs_review", reason: "Other contradictions need the AI reviewer or a person.", findings: [] });
    body.semantic_checks_used = body.semantic_checks_used.filter((c: string) => c !== "QA02");
    await route.fulfill({ response, json: body });
  });
  await choose(page, "audit", "F1", "v1");
  const queue = page.getByRole("region", { name: "Needs a person" });
  await expect(queue.getByText(/The AI answer was rejected: The cited passage numbers are invalid/)).toBeVisible();
});

test("shows a mismatch with the case record next to the supplied fact", async ({ page }) => {
  await choose(page, "audit", "F3", "v3");
  await expand(page, /does not match the case decision/);
  await expect(findings(page).getByText("Case record: reason", { exact: true })).toBeVisible();
  await findings(page).getByRole("button", { name: "Show in Decision notice" }).click();
  await expect(page.locator("mark")).toContainText("gross income is above the SNAP limit");
});

test("converts supplementary Unicode code points before a span", async ({ page }) => {
  // Extend an actual API response in transit to exercise a surrogate pair absent from the catalog.
  await page.route("**/audit?ai=recorded", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.run.packet.artifacts[0].pages[0] = "🧪 " + body.run.packet.artifacts[0].pages[0];
    for (const row of [...body.run.outcomes, ...body.semantic_outcomes]) {
      for (const evidence of [...row.evidence, ...row.findings.flatMap((f: { evidence: unknown[] }) => f.evidence)]) {
        if (evidence.page?.[0] === 1 && evidence.page?.[1] === 1) {
          evidence.start += 2;
          evidence.end += 2;
        }
      }
    }
    await route.fulfill({ response, json: body });
  });
  await choose(page, "audit", "F3", "v3");
  await expand(page, /does not match the case decision/);
  await findings(page).getByRole("button", { name: "Show in Decision notice" }).click();
  await expect(page.locator("mark")).toContainText("gross income is above the SNAP limit");
  await expect(page.locator(".notice-text").first()).toContainText("🧪 KETTERWICK");
});

test("supports keyboard interaction and reflow at tablet, mobile and 320 CSS pixels", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to workspace" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const card = page.getByRole("button", { name: /reason line is copied/ });
  await card.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#result-title")).toBeFocused();
  const mismatch = findings(page).getByRole("button", { name: /does not match the case decision/ });
  await mismatch.focus();
  await page.keyboard.press("Space");
  await expect(mismatch).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Space");
  await expect(mismatch).toHaveAttribute("aria-expanded", "true");

  for (const width of [834, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByRole("heading", { name: "Original template", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reason line replaced", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const screenshotDir = process.env.NOTICEGUARD_SCREENSHOTS;
  if (screenshotDir) {
    await page.screenshot({ path: path.join(screenshotDir, "mobile.png"), fullPage: true, style: "nextjs-portal { display: none; }" });
  }

  const evidence = findings(page).getByRole("button", { name: "Show in Decision notice" }).first();
  await evidence.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("mark")).toBeFocused();
  await expect(page.locator("mark")).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Return to finding" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(evidence).toBeFocused();
});

test("tests a whole template, reflows on phones and opens a revision", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Test a whole template/ }).click();
  await page.getByRole("button", { name: /Marlowe Ridge County/ }).click();
  const suite = page.getByRole("region", { name: /Template test suite: Marlowe Ridge County/ });
  await expect(suite.getByText("6 of 7 revisions break something")).toBeVisible();
  const row = suite.getByRole("row", { name: /Reason section removed/ });
  await expect(row.getByText("new", { exact: true })).toHaveCount(1);
  const open = row.getByRole("button", { name: /Reason section removed/ });

  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await open.scrollIntoViewIfNeeded();
    await expect(open).toBeInViewport();
  }
  await open.click();
  await expect(page.locator("#result-title")).toContainText("Reason section removed");
});

test("rechecks a visitor's edit with the rules and keeps it away from AI", async ({ page }) => {
  const bodies: { url: string; body: string }[] = [];
  page.on("request", (r) => { if (r.method() === "POST") bodies.push({ url: r.url(), body: r.postData() ?? "" }); });
  await openScenario(page, /rewritten in plain language/);
  await expect(page.locator(".result-summary")).toContainText("0new problems");
  await page.getByRole("button", { name: "Edit the revision" }).click();
  const rights = page.locator(".edit-page", { hasText: "Rights sheet" }).locator("textarea");
  await rights.fill((await rights.inputValue()).replace("90 days", "60 days"));
  await page.getByRole("button", { name: "Recheck edits" }).click();

  await expect(page.locator("#result-title")).toContainText("Your edit of");
  await expect(page.getByText("Your text was not sent to an AI service.")).toBeVisible();
  const finding = findings(page).getByRole("button", { name: /hearing deadline is wrong/ });
  await expect(finding).toBeVisible();
  await expect(findings(page).getByText("Found by rules").first()).toBeVisible();
  const edited = bodies.filter((b) => b.body.includes("60 days"));
  expect(edited).toHaveLength(1);
  expect(edited[0].url).toContain("/compare-edit");

  await page.getByRole("button", { name: "Discard edits" }).click();
  await expect(page.locator("#result-title")).not.toContainText("Your edit of");
  await expect(page.locator(".edit-panel")).toHaveCount(0);
});

test("keeps persistent problems distinct from new ones", async ({ page }) => {
  await choose(page, "compare", "F4", "v5", "v7");
  await expect(findings(page).getByRole("button", { name: /In both versions.*phone number is missing/ })).toBeVisible();
  await expect(findings(page).getByRole("button", { name: /New in revision.*no right to a hearing/ })).toBeVisible();
});

test("announces a pending run and recovers after a comparison failure", async ({ page }) => {
  const compareURL = "**/compare?ai=recorded";
  let failRequest!: () => void;
  const pending = new Promise<void>((resolve) => { failRequest = resolve; });
  await page.route(compareURL, async (route) => {
    await pending;
    await route.abort();
  });
  try {
    await page.goto("/");
    await page.getByRole("button", { name: /hearing deadline is updated/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Running NoticeGuard" })).toBeAttached();
    await expect(page.getByRole("button", { name: /letter is streamlined/ })).toBeDisabled();
  } finally {
    failRequest();
  }
  await expect(page.getByRole("main").getByRole("alert")).toContainText("NoticeGuard could not run");
  await page.unroute(compareURL);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "What changed" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

// Answers the case-record question the way Gemini Nano did in development testing: "different"
// when the stated reason is about income (the case record says missing pay stubs), otherwise
// "same", which no text can confirm, so it must go to a person.
const STAND_IN_MODEL = `
globalThis.LanguageModel = {
  async availability() { return "available"; },
  async create() {
    const session = {
      async prompt(text, options) {
        const choices = options.responseConstraint.properties.answer.enum;
        const lines = text.split(String.fromCharCode(10)).map((l) => l.match(/^\\[(\\d+)\\] (.*)$/)).filter(Boolean);
        const find = (re) => Number(lines.find((m) => re.test(m[2]))?.[1]);
        const reason = find(/because|did not provide/i), decision = find(/^Your application is denied\\.$/);
        const income = lines.some((m) => Number(m[1]) === reason && /over the limit/.test(m[2]));
        if (!choices.includes("same")) throw new Error("NoticeGuard asks the on-device model only about the case record");
        // Like Nano, it lists the decision sentence before the reason.
        return JSON.stringify({ sentences: [decision, reason], answer: income ? "different" : "same" });
      },
      async clone() { return session; },
      destroy() {},
    };
    return session;
  },
};`;

async function ownNoticeFromExample(page: Page, from = "90 days", to = "60 days") {
  await page.goto("/");
  await page.getByRole("button", { name: "Check your own notice" }).click();
  await page.getByLabel("Start from").selectOption({ index: 1 });
  const revision = page.locator(".workbench-version").nth(1).locator("textarea");
  await expect(revision.first()).not.toHaveValue("");
  for (const box of await revision.all()) {
    const text = await box.inputValue();
    if (text.includes(from)) await box.fill(text.replace(from, to));
  }
  await page.getByRole("button", { name: "Compare original and revision" }).click();
  await expect(page.locator("#result-title")).toContainText("Your revision");
}

test("checks a visitor's own notices with the rules", async ({ page }) => {
  await page.addInitScript("delete globalThis.LanguageModel");
  await ownNoticeFromExample(page);
  await expect(page.locator(".result-summary")).toContainText("1new problem");
  await expect(findings(page).getByRole("button", { name: /hearing deadline is wrong/ })).toBeVisible();
  await expect(page.getByText("Checked by rules only.")).toBeVisible();
  await expect(page.locator(".device-ai-off")).toContainText("This browser can't run it");
});

test("an on-device match with the case record goes to a person, not into the result", async ({ page }) => {
  await page.addInitScript(STAND_IN_MODEL);
  await ownNoticeFromExample(page);
  await page.getByRole("button", { name: "Check the reason on this device" }).click();
  await expect(page.locator(".ai-line")).toContainText("Gemini Nano");
  await expect(page.locator("#result-title")).toBeFocused();
  await expect(page.locator(".device-run")).toContainText("Measured in this browser");
  await expect(page.locator(".device-run")).toContainText("Reason matches the case decision");
  const verifier = page.locator(".verifier-summary");
  await expect(verifier).toContainText("2 AI judgments checked against the text, 0 rejected, 0 used");
  await expect(verifier).toContainText("2 left to a person");
  await expect(page.locator(".result-summary")).toContainText("1new problem");
  await expect(page.locator(".result-summary")).toContainText("3need a person");
  await expect(page.locator(".queue-panel")).toContainText("cannot confirm a match");
});

test("on-device AI flags a reason that no longer matches the case record", async ({ page }) => {
  await page.addInitScript(STAND_IN_MODEL);
  await ownNoticeFromExample(page, "you did not provide the verification of earned income",
    "your household's gross monthly income is over the limit, not the verification of earned income");
  await page.getByRole("button", { name: "Check the reason on this device" }).click();
  await expect(findings(page).getByRole("button", { name: /does not match the case decision/ })).toBeVisible();
  // The original's match cannot be confirmed, so the problem is shown but not counted as new.
  await expect(page.locator(".result-summary")).toContainText("+1 in the revision; original unsettled");
  await expect(findings(page)).toContainText("In revision; original unsettled");
  // The finding cites the reason sentence, not the decision sentence listed before it.
  await expect(findings(page).locator(".finding-inspector")).toContainText("gross monthly income is over the limit");
});

test("the on-device check runs real verification over the development notices", async ({ page }) => {
  await page.addInitScript(STAND_IN_MODEL);
  await page.goto("/nano-check");
  await expect(page.locator(".device-ai strong")).toHaveText("available");
  // The sealed tier is offered only when the local backend enables the diagnostic.
  await expect(page.getByLabel("Notices").locator("option", { hasText: "Sealed" })).toHaveCount(0);
  await page.getByLabel("Notices").selectOption({ label: "Marlowe Ridge County (8)" });
  await page.getByRole("button", { name: "Run the check" }).click();
  await expect(page.locator(".nano-summary")).toContainText("8 notices", { timeout: 30_000 });
  await expect(page.locator(".suite-table tbody tr")).toHaveCount(8);
  await expect(page.locator(".nano-summary")).toContainText("0 failed");
});

test("the on-device check runs nothing when the browser has no model", async ({ page }) => {
  await page.addInitScript("delete globalThis.LanguageModel");
  await page.goto("/nano-check");
  await expect(page.locator(".device-ai strong")).toHaveText("unsupported");
  await expect(page.getByRole("button", { name: "Run the check" })).toBeDisabled();
});
