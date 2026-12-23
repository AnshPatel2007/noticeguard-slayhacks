# NoticeGuard

**Know what your benefits letter means, what to do, and by when.**

> **Status: a research prototype, not ready for real use.** It was built for SLAY HACKS 2026 and is live as a test version at https://noticeguard-letters.vercel.app.
> - **It is for testing with made-up letters only. Don't use it for decisions about real benefits.** In its one held-out test, it made a harmful mistake on **3 of 50** synthetic letters ([results](#evaluation)). The target was zero.
> - It hasn't been tested with people who receive these letters, and no lawyer or benefits agency has reviewed it.
> - It is general information, not legal advice. See [Limitations](#limitations).

NoticeGuard is a prototype web app, designed for people who get **SNAP** (food stamps) or **Medicaid** letters, and for the navigators, caseworkers and library staff who help them. For now, try it with its built-in example letters. Give it a photo of a letter, a PDF, or pasted text. It aims to show:

- what the letter means, in plain English or Spanish;
- **the date you can't miss**, worked out from your letter. You check it against the letter's own words before anything uses it;
- your steps, the papers they want, who to call and what to say;
- the rights that fit your letter, such as keeping your benefits during an appeal (with the risk of paying them back), each shown with the federal rule's own words;
- a fair-hearing request you can print, and calendar reminders that say only "Letter deadline".

**Your letter is read in your browser.** The site is only static files, with no server code that could receive it. Its security policy lets the page connect only to the site itself, and automated tests check that nothing is sent.

## Why not just ask a chatbot?

A chatbot can explain a letter well. But the person has to know what to ask, the answer can include details the letter never said, and using it means uploading a case number and personal details to an AI company. Many helpers aren't allowed to do that with a client's letter.

NoticeGuard instead:
- answers the questions that matter first;
- marks the facts it finds in the letter itself, so you can check them;
- works deadlines out by tested rules and asks you to confirm them;
- says "we couldn't find…" when it finds nothing (in the held-out test, 5 of 10 of these notes were wrong);
- keeps the letter on your device.

We haven't compared NoticeGuard's accuracy with a chatbot's, so we don't claim it is more accurate.

## Why it matters

Most people who lose SNAP or Medicaid don't lose it because they stopped qualifying. They lose it over paperwork: a missed interview, a form, a deadline.

- **SNAP:** in one state's records, 56% of denials at application and 81% of denials at renewal were procedural ([CBPP, 2026](https://www.cbpp.org/research/food-assistance/administrative-burden-and-procedural-denials-in-the-supplemental-nutrition)).
- **Medicaid:** in the 2023–24 unwinding, 69% of people disenrolled lost coverage for procedural reasons ([KFF](https://www.kff.org/medicaid/issue-brief/an-examination-of-medicaid-renewal-outcomes-and-enrollment-changes-at-the-end-of-the-unwinding)).
- **New Medicaid work rules** start by January 1, 2027, with 30-day response windows ([CMS](https://www.medicaid.gov/resources-for-states/working-families-tax-cut-legislation/community-engagement)).

## How it works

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

**Safety rules built in:**
- **The letter comes first.** The only computed deadline is SNAP's 90-day hearing window, shown as an estimate when the letter gives none. Medicaid hearing windows differ by state and are never computed.
- **Continued benefits are explained neutrally**, with their conditions and the repayment risk. The hearing request never picks an answer for you.
- **NoticeGuard never says a notice was late or invalid**, and points overpayment, fraud and other high-stakes letters to free legal aid.
- **Every legal statement** restates a verbatim excerpt of the federal rule (7 CFR 273 for SNAP, 42 CFR 431, 435 and 438 for Medicaid), pinned to eCFR text and checked by a test.

## Privacy, precisely

- The letter is read in the browser and kept only in that browser tab (session storage), so a reload doesn't lose it. Closing the tab clears it, and **Done: clear this letter** clears it at once. Photos are never stored.
- There are no accounts, analytics, ads or tracking cookies, and no AI service is called.
- Like any website, the host sees standard request details: IP address, path and time. NoticeGuard never puts letter text, case numbers or answers in a web address. Which files load can reveal which feature was used; for example, loading the Spanish OCR model shows that a Spanish photo was read.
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

The full gate for the whole repository (Windows) is `powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\check.ps1`.

## Repository

| Path | What it is |
|---|---|
| `web/` | **The app.** A Next.js 16 static export. `src/engine/` is the pure-TypeScript letter engine, `src/components/` holds the screens, `src/i18n/` holds English and Spanish, and `e2e/` the browser tests. |
| `evals/v3/` | The evaluation for this app: protocol, development letters, freeze hashes and the held-out result. |
| `frontend/`, `backend/`, `policies/`, `evals/v1`, `evals/v2` | **The earlier NoticeGuard**, a regression-testing tool for agency notice templates. Its application code is preserved unchanged. See [docs/AGENCY_TOOL.md](docs/AGENCY_TOOL.md). |
| `docs/` | Decisions, progress, deployment and the user-testing guide. |

## How it was built

NoticeGuard was built for SLAY HACKS 2026 by its author working with AI coding agents. Anthropic's Claude, used through Claude Code, wrote most of the code, tests and documentation under the author's direction and review. Separate, isolated AI agents wrote and labeled the evaluation letters, as described in [evals/v3](evals/v3/README.md). [docs/DECISIONS.md](docs/DECISIONS.md) records the decisions, including the pivot from the earlier tool.

## License

The original project code and documentation are released under the [MIT License](LICENSE). Dependencies keep their own licenses, which are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The font is Atkinson Hyperlegible Next (SIL Open Font License). Rule excerpts are quoted from public federal regulations.
