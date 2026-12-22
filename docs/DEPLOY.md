# Deployment

## The rebuilt app (`web/`): deployed for controlled testing

**Live at https://noticeguard-letters.vercel.app**, deployed by the owner on 2026-12-14.

- **Approved for controlled testing with synthetic letters only.** It is not the final release.
- It is a separate Vercel project. The existing public deployment and link are untouched, and nothing is merged into `main`.
- It is a static site with no server and no API.

### How it is set up

| Setting | Value | Where it is enforced |
|---|---|---|
| Framework preset | **Other** | `web/vercel.json` `"framework": null`, so the dashboard can't switch it back to Next.js |
| Build | `npm run build` (vendors the reading tools, exports the site, fixes segment file names, writes the service worker) | `web/vercel.json` `buildCommand` |
| Output | `out` | `web/vercel.json` `outputDirectory` |
| Git | **Disconnected** (by the owner). `"git": { "deploymentEnabled": false }` stops commits from deploying even if a repository is connected again | `web/vercel.json` |
| How it deploys | Only by the owner, from this computer, with the Vercel CLI (`web/.vercel/` is the local link and is git-ignored) | Owner's approval |
| Vercel Toolbar | Off, for preview and production | Dashboard (owner) |
| Deployment Protection | Standard: preview URLs need a Vercel login; the production domain is public | Dashboard default |
| Analytics, Speed Insights | Off. They would add requests the Privacy page says don't happen | Dashboard |
| Environment variables | None. There are no keys or secrets | — |
| Security headers | Content-Security-Policy, no-referrer, nosniff, frame denial, permissions, `sw.js` uncached | `web/vercel.json` `headers` |

### Verified after the 2026-12-14 deploy

- **By the owner:** `node web/scripts/check-deploy.mjs https://noticeguard-letters.vercel.app` passed: security headers on all 8 paths, no cookies, no third-party scripts.
- **By Claude:** an end-to-end run against the live site (functionality, privacy, offline), recorded in the private progress log.
- **Which code was live:** strings from commit `18f6046` and earlier, and none from `d6318bc` onward. This was checked by searching the live site's files, read-only.

### Redeployed on 2026-12-15 (owner's approval)

The owner approved redeploying the latest committed `sprint` version.

**Deployment:**
- Deployed: commit **`108dcfa`**, via `npx vercel deploy --prod` from `web/`.
- The working tree was clean at that commit: an uncommitted script change was set aside and restored afterwards.
- Result: deployment `noticeguard-letters-97guhl141`, status Ready, aliased to https://noticeguard-letters.vercel.app.

**Checked before deploying:**
- The linked project is `noticeguard-letters`.
- The original public app is a separate project (`noticeguard-slayhacks`) and was not touched.
- The full gate passed on `108dcfa`.
- `.vercelignore` keeps the testing printouts and real photos from being uploaded.

**Checked after deploying:**
- `vercel project inspect` still shows **Git Repository: Not connected**, preset Other, output `out`. The CLI suggested `vercel git connect`; it was not run.
- `check-deploy.mjs` passed: headers on 8 paths, no cookies, no third-party scripts.
- The live files contain the new code: managed-care strings, the photo number check, the closure fix, the keep-the-care right and the test-version notice.
- The development-only tool route returns 404.
- The **full live browser suite passed: 36 passed, 2 skipped by design** (privacy, offline, OCR, PDF, accessibility and flows, on desktop and phone).

### Redeployed again on 2026-12-15 (owner's approval, after the owner's rule review)

The owner approved redeploying the corrected version once the checks passed.

**Deployment:**
- Deployed: commit **`524599c`**, from a clean tree, after the full gate passed on that exact commit.
- Result: deployment `noticeguard-letters-m2nbs1j50`, Ready, production, aliased to https://noticeguard-letters.vercel.app.
- **Exact commit verified:** all 24 content-hashed JavaScript files on the live site have the same names as the local build of `524599c`. Strings found only in this commit are live: the letter-date question, the unreadable-photo rights note, the Medicare-plan card and the plan-appeal-decision steps. The CLI recorded no git metadata, so this content match is the check.

**Checked after deploying:**
- Git is still **not connected**, the preset is Other and the output is `out`.
- `check-deploy.mjs` passed: headers on 8 paths, no cookies, no third-party scripts.
- The development-only tool returns 404.
- The **full live browser suite passed: 39 passed, 3 skipped by design.**
- The original public app's project, `noticeguard-slayhacks`, was last updated 2026-12-12: untouched.

### Redeployed on 2026-12-15, third time (owner's approval, after the preliminary rights review)

The owner approved redeploying commit `6c32beb`.

**Deployment:**
- Deployed: commit **`6c32beb`**, from a clean tree. The full gate had passed on identical content.
- Result: deployment `noticeguard-letters-89c9ibzoh`, Ready, production, aliased to https://noticeguard-letters.vercel.app.
- **Exact commit verified:** all 24 content-hashed JavaScript files on the live site match a local build of `6c32beb`, and none differ. Strings found only in this commit are live: the favorable-decision headline, the inclusive Spanish deadline, the 90–120 calendar-day window, the SNAP repayment and the Medicaid exception wording.

**Checked after deploying:**
- Git is still **not connected**, the preset is Other and the output is `out`.
- `check-deploy.mjs` passed: headers on 8 paths, no cookies, no third-party scripts.
- The development-only tool returns 404.
- The **full live browser suite passed: 39 passed, 3 skipped by design.**
- The original public app's project, `noticeguard-slayhacks`, was last updated 2026-12-12: untouched.

### Redeployed on 2026-12-15, fourth time (owner's approval, after the final AI-assisted rights review)

The owner approved redeploying commit `8fc4e8d`.

**Deployment:**
- Deployed: commit **`8fc4e8d`**, from a clean tree. The full gate had passed on identical content.
- Result: deployment `noticeguard-letters-i7k41p55k`, Ready, production, aliased to https://noticeguard-letters.vercel.app.
- **Exact commit verified:** all 25 content-hashed JavaScript files on the live site match a local build of `8fc4e8d`, with none extra on either side. Strings found only in this commit are live: the SNAP renewal timing, mandatory Medicaid reinstatement, the missing-proof reopening, repayment limited to kept care, the inclusive Spanish deadline and the work-rule coverage.

**Checked after deploying:**
- Git is still **not connected**, the preset is Other and the output is `out`.
- `check-deploy.mjs` passed: headers on 8 paths, no cookies, no third-party scripts.
- The development-only tool returns 404.
- The **full live browser suite passed: 39 passed, 3 skipped by design.**
- The original public app's project, `noticeguard-slayhacks`, was last updated 2026-12-12: untouched.

### Redeployed on 2026-12-15, fifth time (owner's approval: the release candidate without normalization)

The owner approved deploying release candidate `0642437`. It contains the approved photo-interface changes, the stage 4 engine safeguards and the original photo preparation, without background normalization ([SCREEN_PHOTOS.md, stage 4](../evals/v3/SCREEN_PHOTOS.md#stage-4-regressions-addressed-normalization-re-evaluated-2026-12-15)).

**Deployment:**
- Deployed: commit **`0642437`**, from a clean tree at its docs commit `9ae578d`. `web/` is byte-identical between the two. The full gate had passed on this content.
- Result: deployment `noticeguard-letters-2cthoo4dq`, Ready, production, aliased to https://noticeguard-letters.vercel.app (2026-12-16 04:11 UTC).
- **Exact commit verified:**
  - All 25 content-hashed JavaScript files of a local build of this tree are live, and the live pages reference no other file.
  - Strings found only in this release are live, in English and Spanish: the "your letter may let you reopen" step, the unusual day-count flag and the new scam signs.
  - The removed evaluation switch and the "git cards" misspelling pattern are absent.
- **Stylesheet:** one CSS file differs. The live one has 6 extra Tailwind rules (`.inline`, `.truncate`, `.italic`, `.overline`, `.outline`, `.backdrop-filter`).
  - **Cause:** Vercel's build scans the vendored pdf.js and Tesseract files, which contain those words. The local build skips them because they are git-ignored.
  - **Effect:** none. None of the six classes is used by the app.
  - The service worker differs only by this file's name and the random build ID. Earlier deploy records compared only JavaScript.

**Checked after deploying:**
- Git is still **not connected**, the preset is Other and the output is `out`.
- `check-deploy.mjs` passed: headers on 8 paths, no cookies, no third-party scripts.
- The development-only tool returns 404.
- The **full live browser suite passed: 42 passed, 4 skipped by design.** The skips are desktop-only keyboard and OCR checks on the phone profile.
- The original public app's project, `noticeguard-slayhacks`, was last updated 2026-12-12 16:36 UTC: untouched.

**Not claimed:** the photo results behind this release are development results on synthetic development letters. They are not independent evidence of safety.

### Re-verified at the engine freeze, 2026-12-22 (no redeploy)

The owner froze the engine at `0642437` ([evals/v3](../evals/v3/README.md#engine-freeze-2026-12-22)). Nothing was deployed; this re-checks that the live site is the frozen code.

- **Same deployment:** the alias https://noticeguard-letters.vercel.app still serves `noticeguard-letters-2cthoo4dq` (created 2026-12-16 04:11 UTC), the project's newest production deployment.
- **Clean local build of the frozen tree** (build cache deleted first):
  - All 25 content-hashed JavaScript files are live and **byte-identical**.
  - The live pages reference no JavaScript file the local build lacks.
  - All 10 HTML pages and 27 data and build-manifest files are identical once the per-build random ID and the stylesheet name are normalized.
  - The service worker has the same code and the same 58 entries; only the sort position of those two names differs.
- **Stylesheet:** the same known difference as at deploy. The live file has the 6 unused classes from Vercel scanning the vendored files, plus the `@property` declarations those classes bring with them.
- **Settings:** Git **not connected**, preset Other, output `out`.
- **Checks:** `check-deploy.mjs` passed (headers on 8 paths, no cookies, no third-party scripts). The **full live browser suite passed: 42 passed, 4 skipped by design.**
- **Original public app:** `noticeguard-slayhacks`'s newest deployment is 10 days old: untouched.

### Redeployed on 2026-12-22 (owner's approval: wording only)

After the sealed evaluation, the owner approved correcting the site's text and redeploying. Commit **`97d6cee`** changes words only, in three files: the About page, the test-version banner and the home page's line for helpers, in English and Spanish. The engine and the scorer are identical to the freeze at `0642437`.

- **Before deploying:** the full gate passed (backend 180 tests, earlier frontend 28, engine and interface unit tests, development letters with 0 harmful errors, build, typecheck, 44 browser tests).
- **Deployed** from a clean tree at `e0a7859`, whose `web/` is identical to `97d6cee`. Result: deployment `noticeguard-letters-da3u8m3kf`, Ready, production, aliased to https://noticeguard-letters.vercel.app.
- **Exact code verified** against a clean local build:
  - Every JavaScript file the live pages load is byte-identical.
  - All 10 HTML pages are identical once the per-build random ID and the stylesheet name are normalized, and so are the data and build-manifest files.
  - The service worker has the same content; only the sort position of those two names differs.
  - The stylesheet has the same 6 unused extra classes as before, from Vercel scanning the vendored files.
- **Text verified live** in English and Spanish: the new statements are there, and the removed claims are gone.
- **Security:** `check-deploy.mjs` passed (headers on 8 paths, no cookies, no third-party scripts). The development-only tool returns 404.
- **The full live browser suite passed: 42 passed, 4 skipped by design.**
- **Settings:** Git **not connected**, preset Other, output `out`.
- **Original public app:** `noticeguard-slayhacks`'s newest deployment is still the one from 2026-12-12: untouched.

**Not claimed:** this deployment makes the site's text honest about the results. It doesn't make the engine any safer.

### Redeployed again on 2026-12-22 (owner's approval: one sentence)

The owner asked to replace the home page's "If it isn't in your letter, we say so" with "We flag details we couldn't find, but we may miss information. Always check the original letter.", in English and Spanish. Commit **`652c702`** changes that sentence and nothing else. The engine and the scorer are identical to the freeze at `0642437`.

- **Before deploying:** the full gate passed, and the development scores are byte-identical.
- **Deployed** from a clean tree at `8ba45d8`, whose `web/` is identical to `652c702`. Result: deployment `noticeguard-letters-85h91bptn`, Ready, production, aliased to https://noticeguard-letters.vercel.app.
- **Verified live, with the same checks as the previous deployment and the same results:** exact code against a clean local build, the new sentence present and the old one gone in both languages, security headers, and the browser suite (**42 passed, 4 skipped by design**).
- **Settings:** Git **not connected**, output `out`. The original public app's newest deployment is still the one from 2026-12-12: untouched.

### Keeping GitHub disconnected

Two independent guards:
1. **`"git": { "deploymentEnabled": false }`** in `web/vercel.json`. Even if a repository were connected again, pushing commits would not deploy.
2. **Only Git-specific commands connect a repository, so don't use them.** `npx vercel deploy --prod` uploads the folder; it doesn't connect Git.
   - The CLI commands that do connect Git are `vercel git connect` ([`vercel git`](https://vercel.com/docs/cli/git)) and the repository-link forms `vercel link --repo` and `vercel link add` ([`vercel link`](https://vercel.com/docs/cli/link)). Plain `vercel link` only links the folder to a project.
   - `web/.vercel/project.json` already links this folder, so no link command is needed.
   - If a repository is ever connected by mistake, disconnect it under **Settings → Git**, or with `npx vercel git disconnect` (it asks for confirmation).

After any redeploy, **Settings → Git** should still show no connected repository.

### Redeploying (owner only, and only with the owner's approval)

1. Commit on `sprint`, and run the full gate: `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\check.ps1`.
2. From `web/`, run `npx vercel deploy --prod`. The folder is already linked to the project.
3. Run `node scripts/check-deploy.mjs https://noticeguard-letters.vercel.app` from `web/`.
   - If it fails, roll back in the Vercel dashboard (**Deployments → the previous one → Promote**) and don't share the link.
4. Optionally, run the live end-to-end check: `npx playwright test -c playwright.live.config.ts` from `web/`. It uses synthetic letters only.
5. In the dashboard, confirm **Settings → Git** still shows no connected repository, and the Vercel Toolbar is still off.

**What the host sees:** standard request logs (IP address, path, time, browser). The app never sends letter content.

---

## The earlier agency tool

**Deployed by the owner on 2026-12-12 and left as it was since.** The source is public at https://github.com/AnshPatel2007/noticeguard-slayhacks, and both services deploy from that repository. The rest of this section is the record from when the deployment was prepared.

**A push to the public repository must not redeploy it** (found 2026-12-22):
- **What happened before:** the Vercel project `noticeguard-slayhacks` is connected to that repository, so each push to `main` redeployed the frontend. Render also recorded a deployment within a minute of the last push, although `render.yaml` says `autoDeploy: false`. The service's own dashboard setting may differ.
- **Guard for Vercel:** `frontend/vercel.json` sets `"git": { "deploymentEnabled": false }`, which [turns off deployments from Git](https://vercel.com/docs/project-configuration/git-configuration). It changes nothing else.
- **Guard for Render:** the commit message contains `[skip render]`, which [skips the automatic deploy](https://render.com/docs/deploys).
- **If a guard failed,** the redeployed application would have the same code: `frontend/` (apart from that one settings file), `backend/`, `data/`, `policies/` and the recorded judgments are byte-identical to the version already public.

The frontend is a static Next.js site on **Vercel Hobby**. The API is a FastAPI service on **Render's free web service**. This configuration was prepared and tested locally on 2026-12-11 and again on 2026-12-12 (see "Verified locally" below).

## What the public deployment can and cannot do

- **It cannot spend the Gemini budget.** It has no Gemini API key, `AI_PROVIDER=mock` and `AI_ENABLE_LIVE=false`. Live AI is impossible there by construction.
- **Examples** play back recorded Gemini judgments from `evals/replays/semantic-requests.jsonl`, re-verified on every request.
- **Visitor text** (edits and "Check your own notice") is checked by the rules in memory. It is not stored and never sent to an AI service.
- **AI on visitor text** runs only in the visitor's own browser, through Chrome's built-in model. The server verifies the reply.
- **Request bodies** are capped at 512 KB, and each notice field has its own size limit.

## Free-tier facts that matter for judges

These were checked against the official docs on 2026-12-11.

- **Render free web service:**
  - 0.1 CPU and 512 MB RAM. NoticeGuard measured about 80 MB resident.
  - It spins down after 15 minutes without traffic and takes about a minute to wake. The frontend waits up to 90 s and tells the visitor why after 4 s.
  - There are 750 free instance hours per workspace per month, enough for one always-on service.
  - Render says free instances should not be used for production. This is a hackathon demo.
- **Vercel Hobby:**
  - Its fair-use guidelines allow personal, non-commercial use.
  - Node 26 is the default build runtime.
- **Not used: Hugging Face Spaces.** Its docs now require a paid plan to create Docker Spaces.

**For the judging window (Dec 26–30):** consider a keep-warm ping so judges never hit a cold start, for example an external uptime monitor that requests `/health` every 10 minutes. One always-on service uses about 744 of the 750 monthly hours. It needs an external account, so it is the owner's choice.

## Steps

1. **Render (API).** Create a new Blueprint from the repository; Render reads `render.yaml`.
   - The service runs from the repository root, because the API reads `data/`, `evals/replays/` and `policies/` there. It installs `backend/requirements.txt`, starts from `backend/`, and uses Python 3.13, pinned by the root `.python-version`. Render's default is now 3.14, so check that the build log shows 3.13.
   - Leave `ALLOWED_ORIGINS` empty for now. Deploy and note the URL, for example `https://noticeguard-api.onrender.com`.
   - Check that `https://<render-url>/health` returns `{"status":"healthy",...}`.
2. **Vercel (frontend).** Import the repository.
   - Set **Root Directory** to `frontend`; the framework is detected as Next.js.
   - Set the environment variable `NEXT_PUBLIC_API_BASE_URL=https://<render-url>`. It is read at build time.
   - Deploy and note the production URL.
3. **Connect them.** In Render, set `ALLOWED_ORIGINS=https://<vercel-production-url>`, the exact origin with no trailing slash, then redeploy.
   - Preview deployments use other origins, so they will be refused unless added.
4. **Smoke test** in a private window, using the production URL:
   - Upload `frontend/e2e/fixtures/notice.pdf` and select **Check notice**: one problem to fix, the hearing deadline. After a cold start, expect a short "waking" note first.
   - **Print or save as PDF** shows the report without the controls.
   - **Examples**: the examples load. Open "The hearing deadline is updated", then **Run every version** for one county.
   - **Change this example yourself**: edit "90 days" to "60 days", then **Compare versions**.
   - **On-device check:** use desktop Chrome 148 or later with the model already downloaded.
     - Select **Fill in a sample notice** and replace its reason with an income reason, then **Check notice**.
     - Under "Does the reason match the case file?", select **Compare them with AI on this computer**. It should report that the reason does not match the case file.
     - This also confirms that Chrome allows the on-device model on the deployed origin, which local testing could not show.
     - In other browsers no button appears.
5. **Link it.** Put the production URL at the top of the README (`**Live demo:** <url>`) and in the Devpost submission.

`autoDeploy` is off in `render.yaml`. In practice, pushes did start deployments; see the guards at the top of this section.

## Verified locally (2026-12-11)

The API ran with the deployment environment on a separate port, with `ALLOWED_ORIGINS` set to the frontend's origin. A production frontend build pointed at it from another origin, as Vercel will.

- **CORS:** preflight succeeds for the configured origin and is refused for others.
- **Health:** `/health` responds.
- **Memory:** about 80 MB resident.
- **App import:** 1.2 s.
- **Request times:**
  - catalog 3 ms
  - comparison 12 ms
  - an eight-version suite 41 ms
  - a worst-case 60,000-character comparison 129 ms
- **Not yet observed:** behavior on Render's actual 0.1 CPU, and the real cold start.

## Verified locally again (2026-12-12), from the public repository

The public snapshot was set up from scratch:
- A new Python 3.13 virtual environment was created from `backend/requirements.txt`, and `npm ci` was run.
- `scripts/check.ps1` passed: 168 backend tests at 91% coverage, lint, a production build, the type-check and 22 browser tests.

The API was then started exactly as `render.yaml` starts it, with no `.env` and no Gemini key, and a production frontend was built against it from another origin:
- **Health:** `/health` responds.
- **CORS:** the configured origin is accepted and other origins are refused.
- **Sealed diagnostic:** returns 404.
- **Security headers:** present.
- **Recorded judgments:** all 40 catalog versions play back verified Gemini judgments from committed files alone.
- **Walkthrough:** a curated example, the template suite and a visitor's own comparison all completed, at 1440 and 390 px, with no console errors and no horizontal scrolling.
