import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

/*
 * The product as a person uses it: check a notice (pasted, uploaded, compared or a sample), read the
 * report, and try the examples. Each test uses the real backend and the synthetic catalog.
 */

const fixture = (name: string) => path.join(__dirname, "fixtures", name);
const region = (page: Page, name: string | RegExp) => page.getByRole("region", { name });
const toFix = (page: Page) => region(page, "To fix");
const review = (page: Page) => region(page, "Check yourself");
const good = (page: Page) => region(page, "Looks good");
const card = (page: Page, title: string | RegExp) => page.locator(".results-main li", { hasText: title });

async function openExample(page: Page, title: RegExp) {
  await page.goto("/?view=examples");
  await page.getByRole("button", { name: title }).click();
  await expect(page.locator("#results-title")).toBeVisible();
}

async function pickExample(page: Page, mode: "compare" | "audit", county: string, first: string, second?: string) {
  await page.goto("/?view=examples");
  await page.getByText("Choose any two versions to compare").click();
  if (mode === "audit") await page.getByRole("button", { name: "Check one version" }).click();
  await page.getByLabel("County").selectOption(county);
  await page.getByLabel(mode === "audit" ? /^Version/ : /^Earlier version/).selectOption(first);
  if (second) await page.getByLabel(/^Later version/).selectOption(second);
  await page.locator(".custom-picker").getByRole("button", { name: mode === "audit" ? "Check this version" : "Compare these versions" }).click();
  await expect(page.locator("#results-title")).toBeVisible();
}

const NOTICE = `COUNTY DEPARTMENT OF SOCIAL SERVICES
NOTICE OF DENIAL OF YOUR SNAP APPLICATION

Your application for SNAP benefits is denied.
Your application is denied because you did not provide the pay stubs we asked for by the due date.
You have the right to request a fair hearing.
You must request a fair hearing within 90 days of the date of this notice.
You may also ask for an agency conference with a supervisor at the SNAP office.
If you have questions, call the SNAP office at (315) 555-0147.`;

test("checks a pasted notice with nothing else filled in", async ({ page }) => {
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST") posts.push(r.url()); });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check a SNAP denial notice");
  await page.getByLabel("Notice", { exact: true }).fill(NOTICE.replace("90 days", "60 days"));
  await page.getByRole("button", { name: "Check notice" }).click();

  await expect(page.locator("#results-title")).toBeFocused();
  await expect(page.locator(".verdict")).toContainText("1 problem to fix before this notice is sent");
  const deadline = card(page, "The hearing deadline is wrong");
  await expect(deadline).toContainText("How to fix: Change the deadline to 90 days");
  await expect(deadline).toContainText("Found by a fixed rule");
  await expect(review(page).getByText("Is the reason specific?")).toBeVisible();
  await expect(review(page)).toContainText("Not checked: whether the reason matches the case file");
  await expect(good(page).getByText("Offers the right to a fair hearing")).toBeVisible();
  // Visitor text goes to NoticeGuard's own server, to the endpoint that never calls an AI service.
  expect(posts.every((url) => url.endsWith("/custom/audit"))).toBe(true);
});

test("reads an uploaded PDF or Word file and lets the reader check the text first", async ({ page }) => {
  await page.goto("/");
  for (const file of ["notice.pdf", "notice.docx"]) {
    await page.getByTestId("current-notice-file").setInputFiles(fixture(file));
    await expect(page.getByText(new RegExp(`${file.replace(".", "\\.")} · \\d+ words`))).toBeVisible();
    await expect(page.getByLabel("Notice", { exact: true })).toHaveValue(/within 60 days of the date of this notice/);
  }
  await page.getByRole("button", { name: "Check notice" }).click();
  await expect(page.locator("#results-title")).toHaveText("notice.docx");
  await expect(card(page, "The hearing deadline is wrong")).toBeVisible();
});

test("explains a file it cannot read", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("current-notice-file").setInputFiles({ name: "scan.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 not really") });
  await expect(page.getByRole("main").getByRole("alert")).toContainText("This PDF could not be read");
  await expect(page.getByRole("button", { name: "Check notice" })).toBeDisabled();
});

test("compares with an earlier version and shows what the revision broke", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Notice", { exact: true }).fill(NOTICE.replace("90 days", "60 days"));
  await page.getByRole("button", { name: /Compare with an earlier version/ }).click();
  await page.getByLabel("Earlier notice").fill(NOTICE);
  await page.getByRole("button", { name: "Compare versions" }).click();

  await expect(page.locator(".verdict")).toContainText("Compared with the earlier version: 1 new problem, 0 fixed.");
  await expect(card(page, "The hearing deadline is wrong")).toContainText("New in this version");
  const documents = region(page, "The notices");
  await expect(documents.locator(".line-revised")).toHaveCount(1);
  await documents.getByRole("button", { name: "Earlier version" }).click();
  await expect(documents.locator(".line-original")).toHaveCount(1);
  await expect(documents).toContainText("within 90 days");
});

test("fills in a sample notice and finds what was cut", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Fill in a sample notice" }).click();
  await expect(page.getByLabel("Notice", { exact: true })).toHaveValue(/MARLOWE RIDGE COUNTY/);
  await expect(page.getByLabel(/Reason on file/)).toHaveValue(/pay stubs/);
  await page.getByRole("button", { name: "Check notice" }).click();
  await expect(card(page, "The agency conference is not offered")).toContainText("anywhere in the mailing");
  await expect(card(page, "No deadline is given to ask for a hearing")).toBeVisible();
});

test("copies the report and returns to the notice with Back", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await page.getByLabel("Notice", { exact: true }).fill(NOTICE.replace("90 days", "60 days"));
  await page.getByRole("button", { name: "Check notice" }).click();
  await page.getByRole("button", { name: "Copy report" }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("Result: 1 problem to fix before this notice is sent.");
  expect(text).toContain("How to fix: Change the deadline to 90 days");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check a SNAP denial notice");
  await expect(page.getByLabel("Notice", { exact: true })).toHaveValue(/within 60 days/);
  await page.goForward();
  await expect(page.locator("#results-title")).toBeVisible();
});

test("finds a contradiction only the AI can see and shows both sentences", async ({ page }) => {
  await openExample(page, /older template is pasted in/);
  await expect(page.locator(".results-note")).toContainText("What was changed:");
  const contradiction = card(page, "The notice contradicts itself");
  await expect(contradiction).toContainText("New in this version");
  await expect(contradiction).toContainText("Found by AI and checked against the text");
  await expect(contradiction).toContainText("The AI's own explanation (not checked)");
  const links = contradiction.getByRole("button", { name: "Show in Notice" });
  await links.nth(0).click();
  await expect(page.locator("mark")).toContainText("has been denied");
  await expect(page.locator("mark")).toBeFocused();
  await links.nth(1).click();
  await expect(page.locator("mark")).toContainText("will be issued on an EBT card");
  await expect(page.locator(".line-revised")).toHaveCount(1);
});

test("rules catch a wrong hearing deadline and cite the state regulation", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openExample(page, /hearing deadline is updated/);
  const deadline = card(page, "The hearing deadline is wrong");
  await expect(deadline).toContainText(/gives 60 days to request a fair hearing; SNAP allows 90/);
  await deadline.getByText("Legal requirement").click();
  await expect(deadline.getByText("18 NYCRR 358-3.5(b)(2)", { exact: true })).toBeVisible();
  await expect(deadline.getByRole("link", { name: /Open NYH source/ })).toHaveAttribute("href", /^https:/);
  await deadline.getByRole("button", { name: /^Show in/ }).last().click();
  await expect(page.locator("mark")).toContainText("60 days");
  const screenshotDir = process.env.NOTICEGUARD_SCREENSHOTS;
  if (screenshotDir) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(screenshotDir, "desktop.png"), fullPage: true, style: "nextjs-portal { display: none; }" });
  }
});

test("a full plain-language rewrite raises no false alarms", async ({ page }) => {
  await openExample(page, /rewritten in plain language/);
  await expect(page.locator(".verdict")).toContainText("No problems found");
  await expect(page.locator(".verdict")).toContainText("0 new problems");
  expect(await page.locator(".line-revised").count()).toBeGreaterThan(10);
});

test("with AI judgments off, the examples show what the fixed rules find alone", async ({ page }) => {
  await openExample(page, /letter is streamlined/);
  await expect(card(page, "The reason is too vague")).toContainText("Found by AI");
  await page.goBack();
  await page.getByRole("switch").focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("switch")).not.toBeChecked();
  await page.getByRole("button", { name: /letter is streamlined/ }).click();
  await expect(page.locator("#results-title")).toBeVisible();
  await expect(toFix(page).getByText("The reason is too vague")).toHaveCount(0);
  await expect(review(page).getByText("Is the reason specific?")).toBeVisible();
  await page.getByText("How this was checked").click();
  await expect(page.locator(".how-checked")).toContainText("AI judgments are turned off for this example");
});

test("will not call something missing when an enclosure is not included", async ({ page }) => {
  await openExample(page, /without its rights enclosure/);
  await expect(region(page, "The notices")).toContainText("Some enclosures are not included");
  await expect(toFix(page).getByText(/missing/)).toHaveCount(0);
  await expect(review(page).getByText("Is the right to a fair hearing offered?")).toBeVisible();
  await expect(review(page)).toContainText(/cannot be proven/);
});

test("keeps the rules' findings when the recorded AI answer is rejected", async ({ page }) => {
  await page.route("**/audit?ai=recorded", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.semantic = { provider: "gemini", status: "invalid", model: "transport-test" };
    body.semantic_checks_used = [];
    body.semantic_outcomes = [];
    await route.fulfill({ response, json: body });
  });
  await pickExample(page, "audit", "F2", "v3");
  await expect(card(page, "The hearing deadline is wrong")).toContainText("Found by a fixed rule");
  await page.getByText("How this was checked").click();
  await expect(page.locator(".how-checked")).toContainText("could not be used here");
});

test("shows an AI answer that the checker rejected", async ({ page }) => {
  await page.route("**/audit?ai=recorded", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.semantic_rejections = [{ check: "QA02", reason: "The cited passage numbers are invalid for this judgment." }];
    const row = body.run.outcomes.find((r: { check: string }) => r.check === "QA02");
    Object.assign(row, { status: "needs_review", reason: "Other contradictions need the AI reviewer or a person.", findings: [] });
    body.semantic_checks_used = body.semantic_checks_used.filter((c: string) => c !== "QA02");
    await route.fulfill({ response, json: body });
  });
  await pickExample(page, "audit", "F1", "v1");
  await expect(card(page, "Does the notice contradict itself?")).toContainText("An AI answer was not used: The cited passage numbers are invalid");
});

test("shows a reason that does not match the case file next to the reason on file", async ({ page }) => {
  await pickExample(page, "audit", "F3", "v3");
  const mismatch = card(page, "The reason does not match the case file");
  await expect(mismatch.getByText("Reason on file", { exact: true })).toBeVisible();
  await mismatch.getByRole("button", { name: "Show in Notice" }).click();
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
  await pickExample(page, "audit", "F3", "v3");
  await card(page, "The reason does not match the case file").getByRole("button", { name: "Show in Notice" }).click();
  await expect(page.locator("mark")).toContainText("gross income is above the SNAP limit");
  await expect(page.locator(".notice-text").first()).toContainText("🧪 KETTERWICK");
});

test("supports keyboard use and reflow at tablet, phone and 320 CSS pixels", async ({ page }) => {
  await page.goto("/?view=examples");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  const scenario = page.getByRole("button", { name: /reason line is copied/ });
  await scenario.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#results-title")).toBeFocused();

  for (const width of [834, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByRole("heading", { name: "The reason does not match the case file" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const screenshotDir = process.env.NOTICEGUARD_SCREENSHOTS;
  if (screenshotDir) {
    await page.screenshot({ path: path.join(screenshotDir, "mobile.png"), fullPage: true, style: "nextjs-portal { display: none; }" });
  }
  const evidence = card(page, "The reason does not match the case file").getByRole("button", { name: "Show in Notice" });
  await evidence.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("mark")).toBeFocused();
  await expect(page.locator("mark")).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Back to the result" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(evidence).toBeFocused();
});

test("tests every version of a template and opens one", async ({ page }) => {
  await page.goto("/?view=examples");
  await page.getByRole("button", { name: /Marlowe Ridge County.*Run every version/ }).click();
  const suite = page.getByRole("region", { name: /Every version of Marlowe Ridge County/ });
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
  await expect(page.locator("#results-title")).toContainText("Reason section removed");
});

test("keeps problems that were already there apart from new ones", async ({ page }) => {
  await pickExample(page, "compare", "F4", "v5", "v7");
  await expect(card(page, "The SNAP office phone number is missing")).toContainText("Also in the earlier version");
  await expect(card(page, "The notice says there is no right to a hearing")).toContainText("New in this version");
});

test("changes an example and checks it again without sending it to AI", async ({ page }) => {
  const posts: { url: string; body: string }[] = [];
  page.on("request", (r) => { if (r.method() === "POST") posts.push({ url: r.url(), body: r.postData() ?? "" }); });
  await openExample(page, /rewritten in plain language/);
  await page.getByRole("button", { name: "Change this example yourself" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check a SNAP denial notice");
  const enclosure = page.getByLabel("Enclosure 1", { exact: true }).first();
  await enclosure.fill((await enclosure.inputValue()).replace("90 days", "60 days"));
  await page.getByRole("button", { name: "Compare versions" }).click();
  await expect(card(page, "The hearing deadline is wrong")).toContainText("New in this version");
  const edited = posts.filter((p) => p.body.includes("60 days"));
  expect(edited).toHaveLength(1);
  expect(edited[0].url).toContain("/custom/compare");
});

test("announces a pending check and recovers after a failure", async ({ page }) => {
  const compareURL = "**/compare?ai=recorded";
  let failRequest!: () => void;
  const pending = new Promise<void>((resolve) => { failRequest = resolve; });
  await page.route(compareURL, async (route) => {
    await pending;
    await route.abort();
  });
  try {
    await page.goto("/?view=examples");
    await page.getByRole("button", { name: /hearing deadline is updated/ }).click();
    await expect(page.getByRole("status").filter({ hasText: "Checking…" }).first()).toBeAttached();
    await expect(page.getByRole("button", { name: /letter is streamlined/ })).toBeDisabled();
  } finally {
    failRequest();
  }
  await expect(page.getByRole("main").getByRole("alert")).toContainText("NoticeGuard could not finish");
  await page.unroute(compareURL);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator("#results-title")).toBeVisible();
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});

// Answers the case-file question the way Gemini Nano did in testing: "different" when the stated
// reason is about income (the reason on file is missing pay stubs), otherwise "same", which no text
// can confirm, so it must go to a person. Like Nano, it lists the decision sentence first.
const STAND_IN_MODEL = `
globalThis.LanguageModel = {
  async availability() { return "available"; },
  async create() {
    const session = {
      async prompt(text, options) {
        const choices = options.responseConstraint.properties.answer.enum;
        const lines = text.split(String.fromCharCode(10)).map((l) => l.match(/^\\[(\\d+)\\] (.*)$/)).filter(Boolean);
        const find = (re) => Number(lines.find((m) => re.test(m[2]))?.[1]);
        const reason = find(/because|did not provide/i), decision = find(/denied\\.$/);
        const income = lines.some((m) => Number(m[1]) === reason && /over the limit/.test(m[2]));
        if (!choices.includes("same")) throw new Error("NoticeGuard asks the on-device model only about the case file");
        return JSON.stringify({ sentences: [decision, reason].filter(Boolean), answer: income ? "different" : "same" });
      },
      async clone() { return session; },
      destroy() {},
    };
    return session;
  },
};`;

async function sampleNotice(page: Page, edit?: (text: string) => string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Fill in a sample notice" }).click();
  const notice = page.getByLabel("Notice", { exact: true });
  await expect(notice).toHaveValue(/MARLOWE RIDGE COUNTY/);
  if (edit) await notice.fill(edit(await notice.inputValue()));
  await page.getByRole("button", { name: "Check notice" }).click();
  await expect(page.locator("#results-title")).toBeVisible();
}

test("without a built-in AI, the reason check stays with the reader and offers nothing to download", async ({ page }) => {
  await page.addInitScript("delete globalThis.LanguageModel");
  await sampleNotice(page);
  await expect(card(page, "Does the reason match the case file?")).toContainText("On file:");
  await expect(page.getByRole("button", { name: /AI on this computer/ })).toHaveCount(0);
});

test("a match from the on-device AI is shown, but a person still decides", async ({ page }) => {
  await page.addInitScript(STAND_IN_MODEL);
  await sampleNotice(page);
  const reason = card(page, "Does the reason match the case file?");
  await reason.getByRole("button", { name: "Compare them with AI on this computer" }).click();
  await expect(card(page, "Does the reason match the case file?")).toContainText("cannot confirm a match");
  await expect(page.locator("#results-title")).toBeFocused();
  await page.getByText("How this was checked").click();
  await expect(page.locator(".how-checked")).toContainText("Chrome's built-in AI on this computer");
  await expect(page.locator(".device-run")).toContainText("Measured in this browser");
});

test("the on-device AI flags a reason that no longer matches the case file", async ({ page }) => {
  await page.addInitScript(STAND_IN_MODEL);
  await sampleNotice(page, (text) => text.replace("you did not provide the verification of earned income",
    "your household's gross monthly income is over the limit, not the verification of earned income"));
  await card(page, "Does the reason match the case file?").getByRole("button", { name: /AI on this computer/ }).click();
  const mismatch = card(page, "The reason does not match the case file");
  await expect(mismatch).toContainText("Found by AI and checked against the text");
  await expect(mismatch.locator("blockquote")).toContainText("gross monthly income is over the limit");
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
