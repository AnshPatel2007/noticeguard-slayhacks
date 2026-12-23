<div align="center">

<img src="docs/images/logo.svg" width="76" alt="">

# NoticeGuard

**A confusing SNAP or Medicaid letter in. A clear plan out: what to do, by when, and who to call.**

[**Try the demo**](https://noticeguard-letters.vercel.app) &nbsp;·&nbsp; [**Watch the video**](https://www.youtube.com/watch?v=_aGirgQSmDQ) &nbsp;·&nbsp; [**Devpost**](https://devpost.com/software/noticeguard-yp0lxi) &nbsp;·&nbsp; [**Test results**](#evaluation) &nbsp;·&nbsp; [**Limitations**](#limitations)

[![CI](https://github.com/AnshPatel2007/noticeguard-slayhacks/actions/workflows/ci.yml/badge.svg)](https://github.com/AnshPatel2007/noticeguard-slayhacks/actions/workflows/ci.yml) [![Status: research prototype](https://img.shields.io/badge/status-research_prototype-b7791f)](#limitations) [![License: MIT](https://img.shields.io/badge/license-MIT-0e6b5c)](LICENSE) [![Built for SLAY HACKS 2026](https://img.shields.io/badge/built_for-SLAY_HACKS_2026-5b4bb7)](https://devpost.com/software/noticeguard-yp0lxi)

</div>

> [!WARNING]
> **This is a research prototype, for made-up letters only. Don't use it for decisions about real benefits.**
> - In its one held-out test, it made a harmful mistake on **3 of 50** synthetic letters ([results](#evaluation)). The target was zero.
> - It hasn't been tested with people who receive these letters, and no lawyer or benefits agency has reviewed it.
> - It is general information, not legal advice. See [Limitations](#limitations).

<p align="center">
<a href="https://www.youtube.com/watch?v=_aGirgQSmDQ"><img src="docs/images/demo-video.jpg" width="720" alt="Watch the 2:50 demo video. A letter says 'before December 31, 2026'. What's the last day to act: December 30 or December 31?"></a>
</p>

A benefits letter says: *"If you send the proof of income **before** December 31, 2026, we will look at your case again."* It's easy to read that as December 31. The last day is December 30.

NoticeGuard reads a letter like this in your browser, asks you to check the key facts, and turns it into a plan. It is designed for people who get **SNAP** (food stamps) or **Medicaid** letters, and for the navigators, caseworkers and library staff who help them. It isn't ready for them yet.

| 1. Add a letter | 2. Check the date | 3. Get a plan | 4. See your rights |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/screen-home.png" width="195" alt="Home screen: take a photo, upload a file or paste the text. A banner says it is a test version for made-up letters only."> | <img src="docs/images/screen-check.png" width="195" alt="Check screen: 'Send or answer by Wednesday, December 30, 2026', above the letter's own words, 'before December 31, 2026'."> | <img src="docs/images/screen-plan.png" width="195" alt="Plan screen: 'Your Medicaid is ending because of paperwork. You may still be able to fix this.' and a 'Do this first' box with the date."> | <img src="docs/images/screen-rights.png" width="195" alt="Rights screen: 'You may be able to keep your coverage while you appeal', with the text of 42 CFR 431.230(a)."> |

<p align="center"><sub>The live site with a built-in, made-up letter.</sub></p>

**Contents:** [What it does](#what-it-does) · [Try it in two minutes](#try-it-in-two-minutes) · [How it works](#how-it-works) · [Evaluation](#evaluation) · [Limitations](#limitations) · [Privacy](#privacy-precisely) · [Why it matters](#why-it-matters) · [Run it locally](#run-it-locally) · [Find your way around](#find-your-way-around)

## What it does

- **Reads the letter in your browser.** Take a photo, add a PDF, or paste the text. The site is only static files, with no server code that could receive the letter.
- **Stops and asks you to check.** You confirm what the letter is about and the date that matters most, shown beside the letter's own words.
- **Gives you a plan.** What to do first, the next steps, the papers they want, who to call and what to say, and calendar reminders that say only "Letter deadline".
- **Shows rights with the rule behind them,** such as keeping benefits during an appeal (and the risk of paying them back), each with the federal rule's own words.
- **Helps you ask for a fair hearing** with a request you can print. It never picks the risky choice for you.

It works in English and Spanish, and opens without internet after a first visit.

## Try it in two minutes

No account or install needed. Please use the built-in examples or a made-up letter, not a real one.

1. Open **[noticeguard-letters.vercel.app](https://noticeguard-letters.vercel.app)** and choose **Try an example**.
2. Under **Medicaid: coverage ending**, choose **Check this letter**.
3. Look at the date. The letter says *before* a date, so the last day to act is the day before it. (The examples are dated around today, so your dates may differ from the pictures.) Choose **Yes, show my plan**.
4. Open **Show the rule** under a right, try **Make my hearing request**, or switch to **Español**.

## How it works

**AI reads. Rules decide. You confirm.**

```mermaid
flowchart LR
    photo["Photo"] --> ocr["AI reads:<br/>Tesseract OCR"]
    pdf["PDF"] --> text["Letter text"]
    paste["Pasted text"] --> text
    ocr --> text
    ocr -. "too unclear" .-> retake["Take it again,<br/>or paste the text"]
    text --> rules["Rules decide:<br/>dates, steps, rights"]
    rules --> confirm["You confirm:<br/>kind of letter, key date"]
    confirm --> plan["Your plan"]
```

- **AI reads.** Tesseract, a trained text-recognition (OCR) model, runs in the browser and scores how sure it is of every word. Weak dates and phone numbers are marked "please check".
- **Rules decide.** A TypeScript rules engine ([`web/src/engine`](web/src/engine)) finds the dates, works out what each one means, and matches steps and rights. No AI model makes those decisions.
- **You confirm.** The key facts go past a person before they become a plan.

**No language model runs in this app.** A made-up deadline could cost someone their coverage. We built an optional second reader with Chrome's on-device Gemini Nano that could only add warnings, but it is disabled: Chrome's model crashed on our test machine, so we couldn't measure it.

**Safety rules built in:**
- **The letter comes first.** The only computed deadline is SNAP's 90-day hearing window, shown as an estimate when the letter gives none. Medicaid hearing windows differ by state and are never computed.
- **Continued benefits are explained neutrally**, with their conditions and the repayment risk. The hearing request never picks an answer for you.
- **NoticeGuard never says a notice was late or invalid**, and points overpayment, fraud and other high-stakes letters to free legal aid.
- **Every legal statement** restates a verbatim excerpt of the federal rule (7 CFR 273 for SNAP, 42 CFR 431, 435 and 438 for Medicaid), pinned to eCFR text and checked by a test.

<details>
<summary><b>More detail: reading, the photo safeguards, the engine and the plan</b></summary>

1. **Reading.**
   - Photos are read by OCR (tesseract.js) running in the browser, PDFs by pdf.js, and pasted text as is.
   - The reading tools are served from this site, never a third-party CDN.
   - Every word keeps its confidence and position, so a weak reading becomes "please check this". The confirm screen is also meant to show a crop of your own photo, but the crop is currently in the wrong place ([known defect](#limitations)).
   - **Photo safeguards:**
     - A photo too unclear to trust gets a "take it again or paste the text" screen instead of a plan.
     - A date or phone number under a weakly read word is marked "please check".
     - A date implausibly far from today, or a year one digit away from the letter's (2036 for 2026), is marked "please check". A year is never corrected.
     - A deadline counted from an unusual number of days read from a photo ("within 50 days" where the rules use 10, 30, 60, 90 or 120) is marked "please check".
     - A date after badly read words is marked "please check", and an unmarked check box is never evidence.
     - When a photo loses a "reopen your case" or "keep your benefits" sentence, the step stays, without a date.
     - A phone number read two different ways where the letter repeats it is marked "please check".
     - The reading image is up to 3,200 pixels, enough for a phone photo of a whole page.
2. **Rules, not a language model** (`web/src/engine`, pure TypeScript). The engine:
   - finds dates (including OCR-damaged ones), phone numbers, case numbers and the papers requested;
   - gives each date a role from the words around it: send by, interview, change starts, last day to ask for a hearing, and so on;
   - asks when it isn't sure of the kind of letter or a date, and when a letter gives two dates for one thing, shows both and suggests the earlier. It can also be wrong without knowing it ([results](#evaluation)).
3. **Confirm.** "Check 2 things": what the letter is about, and the key date beside the letter's words. A correction is the date as printed, so "before March 9" still means act by March 8.
4. **The plan.**
   - "Do this first", then numbered steps.
   - The dates it finds in the letter, the letter's own requests word for word, and the papers as a checklist. It can miss a date.
   - Rights, each tied to coded conditions. If the letter is misread, a right can still be shown wrongly.
   - What the letter seems to leave out (only after you confirm you have every page).
   - People who can help: your office from the letter, a call script, legal aid and 2-1-1.

</details>

## Evaluation

The evaluation is in [evals/v3](evals/v3/README.md), and its protocol was pre-registered:
- an isolated agent wrote 100 synthetic letters, many modeled on public templates such as the USDA FNS SNAP Model Notice Toolkit;
- 30 were for development, 50 were sealed for a single run, and 20 are still sealed in reserve;
- the sealed set was labeled twice, the second time blind. The owner settled the 9 disagreements with AI assistance.

The primary measure is **harmful errors**:
- a wrong action date shown without "please check";
- a required action left out;
- a right that doesn't apply;
- "nothing to do" when action is needed.

### Held-out result (2026-12-22)

The engine was frozen at `0642437`. Then the owner ran the 50 sealed letters once, as typed text. **The target was zero harmful errors, and NoticeGuard missed it.** These are the results exactly as they came out ([full report](evals/v3/README.md#sealed-result-2026-12-22-held-out)):

| | Sealed, as first shown (**primary**) | Sealed, after *simulated* confirmation | Development, as first shown |
|---|---|---|---|
| Letters | 50 | 50 | 30 |
| **Letters with a harmful error** | **3** (6%; 95% interval 1.3–16.5%) | **2** (4%; 0.5–13.7%) | 0 (0–11.6%) |
| What went wrong | 2 missing a required action, 1 showing a right that doesn't apply | 2 missing a required action | — |
| Fully successful | 21 (42%) | 32 (64%) | 20 (67%) |
| Partial | 26 | 16 | 10 |
| Kind of letter right, when it didn't ask | 30 of 39 | 41 of 50 (all letters) | 26 of 26 |
| Key date exactly right, when it didn't ask | 26 of 35 | 31 of 43 (all letters with a labeled date) | 20 of 24 |

- **"Simulated confirmation" is not user testing.** A script answered the confirm screen from the answer key. No real person took part, and real people may do worse.
- **The development result didn't carry over.** The engine was built on the 30 development letters, so their zero was never independent evidence.
- **It can be wrong without saying so.** It named the wrong kind of letter on 9 letters without asking. On 2 of those it wrongly warned of a scam.
- **The harm count may be too low.** The scorer skips the missing-action check when the plan's own kind is "other". The protocol didn't say so. We found this while writing up the results, and disclosed it instead of changing the scorer.
- **Nothing was tuned afterwards.** The engine, labels and scoring are unchanged. After the test, only the site's wording changed, to state these results and say it is for made-up letters only. So the live site runs the engine that was tested.

### Photos (development letters only)

Each development letter was drawn as a printed page and photographed in software under 5 conditions: flat, tilted, shadowed, blurry and far away. That makes 150 photos, read by the real app ([details](evals/v3/SCREEN_PHOTOS.md)):

| 150 simulated photos | Successful | Partial | Harmful | Sent to retake |
|---|---|---|---|---|
| As shown | 49 | 68 | 1 (disputed) | 32 (all 30 blurry, 2 tilted) |
| After a *simulated* confirm screen | 90 | 28 | 0 | 32 |

The sealed letters weren't tested as photos, so there is no held-out photo result.

The owner also photographed 10 letters on a laptop screen with an iPhone (32 photos). Most were sent to retake, and the app suggests uploading the PDF instead. Background normalization was tried and not adopted: it could fade real text in dim light without the quality gate noticing.

**The on-device AI second reader (Gemini Nano) is disabled in this release.** Chrome's model failed to start or crashed on all 30 development letters (a runtime failure, so its accuracy was never measured).

## Limitations

- **It makes harmful mistakes.** On 3 of 50 held-out letters, the first plan left out a required step (2) or showed a right that didn't apply (1). After simulated confirmation, 2 of 50 still had a missing step: the confirm screen doesn't check for those. For letters like these, the true rate could be as high as about 17%.
- **It can misname a letter without asking,** on 9 of the 39 held-out letters where it didn't ask. On 2 of those it showed a **false scam warning**, which tells people not to reply. The scoring rules don't count that as harmful, but on a real letter it could be.
- **Half of its "we couldn't find…" notes were wrong** (5 of 10 on the held-out letters).
- **It is often incomplete or unsure.** Only 21 of 50 held-out plans were fully right as first shown, and 32 of 50 after simulated confirmation.
- **Not reviewed by a lawyer or a benefits agency.** The rules were checked against the federal regulation text with AI assistance.
- **Synthetic letters only,** written and labeled by AI agents. Real letters may be harder.
- **No tests with people who receive these letters, or with navigators.** The confirmation results are simulated. The Spanish text was checked with AI assistance, not by a native speaker.
- **Known defect: the photo crops on the confirm screen are in the wrong place.** We found this on 2026-12-22, after the engine freeze, while filming the demo.
  - Each crop shows a part of the page above the right line, so it can be blank, cut off, or show a different line. On the one simulated photo we measured, the crops were about 52 pixels off. The shift grows toward the bottom of the page.
  - Don't rely on the crop. Compare the date and phone number with the letter itself.
  - It is a display error. It doesn't change the text the app reads, the plan, or the typed-text results above. It is not fixed, because the app is frozen for this submission.
- **Photos:**
  - So far only simulated photos and photos of a laptop screen, all of development letters. No printed paper yet.
  - OCR can misread a digit with high confidence, so always check the key date against the letter on the confirm screen.
- **Remaining harmful outcomes in the development photos, kept in the record:**
  - one disputed keep-benefits date, for a letter that says "whichever is later";
  - one missing "reopen" step, on a blurry photo read anyway after the retake warning.
- **Federal rules only.** State rules differ, so the letter's dates always come first. SNAP and Medicaid letters only; other letters get a general plan.
- **Tested on:** desktop Chrome, a phone emulation, and an iPhone with Safari (by hand).

## Privacy, precisely

- The letter is read in the browser and kept only in that browser tab (session storage), so a reload doesn't lose it. Closing the tab clears it, and **Done: clear this letter** clears it at once. Photos are never stored.
- There are no accounts, analytics, ads or tracking cookies, and no AI service is called.
- Like any website, the host sees standard request details: IP address, path and time. NoticeGuard never puts letter text, case numbers or answers in a web address. Which files load can reveal which feature was used; for example, loading the Spanish OCR model shows that a Spanish photo was read.

<details>
<summary><b>More detail: what the tests check, offline use, and what is outside our control</b></summary>

- **Tested on every build:**
  - no request to another site;
  - no request that sends data (only GET and HEAD);
  - no letter text in any URL;
  - the Content-Security-Policy (`connect-src 'self'`, `form-action 'none'`) on every page;
  - no policy violations.
- **Same-origin requests are checked too.** Every request the app makes, even to its own site, must be a GET or HEAD for an allowlisted static file (pages, hashed build files, Next.js navigation data, the reading tools). It may carry no query except Next.js's route hash, and no piece of the letter or of anything typed in any URL or header. A whole-session test checks this, and another proves the check catches a smuggled case number.
- **Offline:** after a first visit, a service worker keeps the app's own files so it opens without internet. The reading tools are kept after their first use online. It stores nothing from a letter; a test checks what is stored.
- **Spell check is off** in the boxes where you paste a letter or type your details, because Chrome's enhanced spell check sends typed text to Google.
- **Outside our control, and said so on the Privacy page:** browser page translation, calendar and clipboard sync, browser extensions, and phones that save photos.

</details>

## Why it matters

Many people who lose SNAP or Medicaid lose it over paperwork (a missed interview, a form, a deadline), not because someone found they no longer qualify.

- **SNAP:** in one state's records, 56% of denials at application and 81% of denials at renewal were procedural ([CBPP, 2026](https://www.cbpp.org/research/food-assistance/administrative-burden-and-procedural-denials-in-the-supplemental-nutrition)).
- **Medicaid:** in the 2023–24 unwinding, 69% of people disenrolled lost coverage for procedural reasons ([KFF](https://www.kff.org/medicaid/issue-brief/an-examination-of-medicaid-renewal-outcomes-and-enrollment-changes-at-the-end-of-the-unwinding)).
- **New Medicaid work rules** start by January 1, 2027, with 30-day response windows ([CMS](https://www.medicaid.gov/resources-for-states/working-families-tax-cut-legislation/community-engagement)).

## Why not just ask a chatbot?

A chatbot can explain a letter well. But the person has to know what to ask, the answer can include details the letter never said, and using it means uploading a case number and personal details to an AI company. Many helpers aren't allowed to do that with a client's letter.

NoticeGuard instead:
- answers the questions that matter first;
- marks the facts it finds in the letter itself, so you can check them;
- works deadlines out by tested rules and asks you to confirm them;
- says "we couldn't find…" when it finds nothing (in the held-out test, 5 of 10 of these notes were wrong);
- keeps the letter on your device.

We haven't compared NoticeGuard's accuracy with a chatbot's, so we don't claim it is more accurate.

## Who else works on this

- **[Propel](https://www.propel.app/)** serves millions of SNAP households. Since April 2026 its app summarizes benefit notices for its users, and it tracks work requirements and renewals. NoticeGuard is not first, and doesn't compete with Propel's reach. It differs in approach:
  - any paper or digital letter from any state, with no account;
  - Medicaid as well as SNAP;
  - rights and appeals with their conditions;
  - asking the person to confirm the key facts against the letter;
  - privacy by architecture;
  - open, tested rules that others, including Propel, legal aid or agencies, could reuse.
- **General chatbots:** see above.

## Run it locally

You need Node.js 22 or later.

```
cd web
npm ci
npm run dev            # http://localhost:3100
npm run test:unit      # engine, i18n, readability and examples (node:test)
npm run eval:dev       # the development letters; fails on any harmful error
npm run build          # static export to web/out
npm run test:e2e       # Playwright on desktop and phone, against out/ with production headers
```

The full gate for the whole repository (Windows) is `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\check.ps1`. GitHub Actions runs it on every push to `main`.

**Built with:** TypeScript, Next.js 16 (static export), React 19, Tailwind CSS 4, tesseract.js, pdf.js, zod, a service worker, Playwright and axe-core. Hosted on Vercel as static files.

## Find your way around

**Start here:** the app is in [`web/`](web), its letter engine in [`web/src/engine/`](web/src/engine), and its test results in [`evals/v3/`](evals/v3/README.md).

| Path | What it is |
|---|---|
| [`web/`](web) | **The app.** A Next.js 16 static export. `src/engine/` is the pure-TypeScript letter engine, `src/components/` holds the screens, `src/i18n/` holds English and Spanish, and `e2e/` the browser tests. |
| [`evals/v3/`](evals/v3/README.md) | **The evaluation of this app:** protocol, development letters, freeze hashes and the held-out result. |
| [`docs/`](docs) | Decisions, deployment, testing and the user-testing guide. |
| `frontend/`, `backend/`, `policies/`, `data/`, `evals/v1`, `evals/v2` | **The earlier NoticeGuard**, a regression-testing tool for agency notice templates. Its application code is preserved unchanged. See [docs/AGENCY_TOOL.md](docs/AGENCY_TOOL.md). |

| To learn about | Read |
|---|---|
| The held-out test, in full | [evals/v3/README.md](evals/v3/README.md) |
| How photos were tested | [evals/v3/SCREEN_PHOTOS.md](evals/v3/SCREEN_PHOTOS.md) |
| Every right the app can show, when it shows it, and its source | [docs/RIGHTS_REVIEW.md](docs/RIGHTS_REVIEW.md) |
| Why things are the way they are | [docs/DECISIONS.md](docs/DECISIONS.md) |
| How it is deployed and checked | [docs/DEPLOY.md](docs/DEPLOY.md) |
| The plan for testing with real people (not done yet) | [docs/USABILITY.md](docs/USABILITY.md) |
| How to report a problem or reuse the rules | [CONTRIBUTING.md](CONTRIBUTING.md) |

## How it was built

NoticeGuard was built for SLAY HACKS 2026 by its author working with AI coding agents. Anthropic's Claude, used through Claude Code, wrote most of the code, tests and documentation under the author's direction and review. Separate, isolated AI agents wrote and labeled the evaluation letters, as described in [evals/v3](evals/v3/README.md). [docs/DECISIONS.md](docs/DECISIONS.md) records the decisions, including the pivot from the earlier tool.

## License

The original project code and documentation are released under the [MIT License](LICENSE). Dependencies keep their own licenses, which are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The font is Atkinson Hyperlegible Next (SIL Open Font License). Rule excerpts are quoted from public federal regulations.
