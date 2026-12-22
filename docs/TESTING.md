# Owner testing kits

Step-by-step instructions for the tests only the owner can run: real phone photos, the Gemini Nano gate, user testing and checks on real phones. Every command below was rehearsed on 2026-12-14. The rehearsals used software-made photos and a stand-in for the AI model, so the procedures are known to work. The results are what remains to be seen.

**Ground rules for every kit:**
- **Synthetic letters only.** Use the printed development or sample letters. Never a real person's letter, and never a sealed letter (`NoticeGuard-sealed`).
- Photos and results go in `web\real-photos\` or `web\print\`. Both are git-ignored, so they are never committed.
- Nothing here deploys, pushes or changes the live site.
- Send back ids and counts (for example "D-016 harmful"), not letter text or photos, unless you choose to share a photo.

**Which version testers see.** The live site (https://noticeguard-letters.vercel.app) runs commit `8fc4e8d`, deployed on 2026-12-15 with your approval. That is the current `sprint` code, verified file by file ([DEPLOY.md](DEPLOY.md)).

---

## 1. Real-photo test (about 1 to 1.5 hours)

**Question:** How does the app handle actual phone photos of paper, rather than software-made ones?

**You need:**
- a printer;
- at least one phone (ideally an iPhone and an Android);
- this computer, with the repository.

### Step 1: print the letters

In PowerShell:

```powershell
cd web
node scripts/print-letters.mjs
start print\real-photo-letters.html
```

- Print all pages from the browser at **100% scale** (not "fit to page"). That is 1 cover page plus 32 sheets for 10 letters.
- The 10 letters cover renewal, a missed interview (3 pages), a denial, combined programs, a check-box closure, Spanish, an appointment with a checklist, the work rule and a document request.
- `node scripts/print-letters.mjs --all` prints all 30 (77 sheets).
- `--ids D-001,D-018` prints only the letters you list.

Each sheet's small gray mark (for example `D-003.p2`) is its photo's file name. Leave the mark in the photo: a check on all 30 letters found it changes no plan.

### Step 2: take the photos

Photograph every sheet the way a person at home would. Use a different situation for each letter, and note it:

| Letters | Situation |
|---|---|
| 2 | Flat on a table, daylight or a bright room, phone held straight above |
| 2 | Handheld, at a slight angle, in normal room light |
| 2 | Evening, one lamp, your hand or the phone casting a shadow |
| 2 | Folded in thirds and unfolded (creases), or slightly curled |
| 2 | Sent to yourself through WhatsApp or a text message, then saved from there (this compresses the photo, as when a family member sends it) |

Name each photo by its sheet's mark: `D-003.p1.jpg`, `D-003.p2.jpg`, and so on.
- **iPhone:** photos are HEIC by default, and the test can't read HEIC. Do one of these:
  - Before you start, set **Settings → Camera → Formats → Most Compatible**.
  - Send the photos by email or WhatsApp, which converts them to JPEG.
- Copy all photos into `web\real-photos\`. Only the `D-xxx.pN.jpg` files are used. Any other files there are ignored.

### Step 3: run the app on the photos

The app reads each letter's photos exactly as it would on a phone: the same upload, image preparation and in-browser text reading, from the current code.

```powershell
cd web
npm run build
$env:PHOTO_EVAL_SET = "..\evals\v3\dev"
$env:PHOTO_EVAL_REAL = "real-photos"
$env:PHOTO_EVAL_OUT = "real-photos\results"
npx playwright test e2e/photo-eval.spec.ts --project=desktop --reporter=line
```

It takes a few seconds a letter (about 6 seconds for a two-page letter in the rehearsal), and only letters that have photos are run. When it's done, close PowerShell or clear the settings with `Remove-Item Env:PHOTO_EVAL_*`, so later test runs are normal.

### Step 4: score it

```powershell
node scripts/eval.ts ..\evals\v3\dev --read real-photos\results\real --only-read
node scripts/eval.ts ..\evals\v3\dev --read real-photos\results\real --only-read --continue-anyway
node scripts/photo-report.ts ..\evals\v3\dev real-photos\results
```

**The first command** prints one line per letter (`ok`, or the problem), then a summary:
- `outcomes`: **successful**, **partial**, **harmful** and **rejected** (the app said the photo was too hard to read and asked for a new one). These are defined in [evals/v3/README.md](../evals/v3/README.md).
- `harmful.byKind`: the kind of each harmful error (H1–H4).
- `partialReasons`: what fell short on partial letters.

**The second command** scores the rejected photos too, as if the person pressed "Continue anyway".

**The third command** shows the reading quality:
- the character error rate;
- dates and phone numbers that were misread, and whether they were flagged.

**What to send back:**
- the `outcomes` numbers from both runs;
- the ids of any harmful letters, with their `H` kind;
- the character error rate;
- which situation each letter's photos were in.

I'll compare them with the simulated results (flat 14/16/0/0, tilted 10/17/2/1, shadow 13/15/0/2; successful/partial/rejected/harmful). Any harmful letter gets investigated with a regression test. The development photos are not sealed, so looking at them is allowed.

### Step 5: the same photos in the app on the phone (15 minutes)

Steps 3 and 4 score the app's reading. This step checks what a person actually sees. On the phone, open the site, choose **Take a photo of your letter**, and photograph 3 of the printed letters directly. For each one, note:
- Did it read the letter, or say the photo was hard to read?
- On "Check … things before we start", is the date right? Is the photo crop beside it the right part of the page?
- (Current code only.) Is the number to call right?
- Does "Add to calendar" open your phone's calendar with the right day?

---

## 2. Gemini Nano gate (about 30 minutes, plus a first-time model download)

**Result, 2026-12-22: a runtime failure.** Session creation failed or the model process crashed on all 30 letters, and the failure reproduced in Chrome's own new-tab test. Nothing was measured, and the second reader stays disabled for this release ([evals/v3](../evals/v3/README.md)).

**Question:** Does the optional on-device second reader catch real reading mistakes without crying wolf?

The pre-registered gate requires both:
- at least one true catch on development letters;
- false flags on no more than 10% of them.

The second reader **stays off unless it passes**, so a FAIL needs no action.

**You need:**
- **Desktop Chrome 148 or later**, the setup you used for the earlier on-device run (Dec 11 and 12);
- a computer that meets Chrome's requirements for built-in AI ([Chrome's list](https://developer.chrome.com/docs/ai/get-started)). At the time of writing that is:
  - about 22 GB of free disk space;
  - a GPU with more than 4 GB of memory, or 16 GB of RAM and 4 CPU cores;
  - an unmetered connection for the download.

`chrome://on-device-internals` shows whether the model is ready.

### Steps

1. Start the development server, which is the only place the gate page exists:
   ```powershell
   cd web
   npm run dev
   ```
2. In Chrome, open `http://localhost:3100/tools/second-reader/`.
   - The page should say **Chrome built-in AI: available**, or **downloadable** (the first run then downloads the model).
   - **unavailable** or **unsupported** means this Chrome or computer can't run it. Note it, and stop here.
3. Select **Choose files**, then pick:
   - all 30 files in `evals\v3\dev\letters\` (`D-001.txt` to `D-030.txt`);
   - if you did kit 1, also every `.json` file in `web\real-photos\results\real\`. Photo damage is where a second reader could catch something the rules miss.

   The page shows "N letters loaded".
4. Select **Run** and wait until "N done". Then select **Save results**. Chrome saves `second-reader-results.json` to your Downloads folder.
5. Stop the server with Ctrl+C, then score:
   ```powershell
   node scripts/score-second-reader.ts $HOME\Downloads\second-reader-results.json ..\evals\v3\dev real-photos\results
   ```
   It lists each true catch (`CATCH`) and false flag (`FALSE`), then a summary ending in `"gate": "PASS"` or `"FAIL"`.

**Send back:**
- the summary block;
- the Chrome version (from `chrome://version`);
- the time the run took.

**If it passes,** turning it on is a separate decision for you. It would then also need the Wi-Fi-off check: turn Wi-Fi off after the model is downloaded, then confirm the check still runs. Google says the model runs on the device, but the browser can't prove it to us.

**Rehearsal:** on 2026-12-14 the whole procedure ran with a stand-in model that flags every written date. It produced 6 false flags on 4 of 5 letters and `gate: FAIL`, as it should.

---

## 3. User testing (about 20 minutes a person)

The full script, consent wording and observation sheet are in [USABILITY.md](USABILITY.md).

To print the sample letters, dated for the day you test:

```powershell
cd web
node scripts/print-letters.mjs --examples --day 2026-12-20
start print\user-test-letters.html
```

Replace the date with your test day. The four letters are:
- SNAP papers needed;
- Medicaid coverage ending;
- a SNAP renewal in Spanish;
- a SNAP missed interview.

Each fits on one page.

---

## 4. Checks on real phones (about 20 minutes a phone)

Automated tests run Chrome on a computer, with a simulated phone screen. These checks need a real iPhone (Safari) and a real Android phone (Chrome). Use the sample letters from kit 3, and mark each check **yes**, **no** or **n/a**.

| # | Check | iPhone | Android |
|---|---|---|---|
| 1 | The home page fits the screen, with no sideways scrolling, and the text is readable without zooming | | |
| 2 | **Take a photo of your letter** opens the camera, and a photo of a printed letter gives "Check … things before we start" | | |
| 3 | The photo crop next to the date shows the right part of the page | | |
| 4 | **Add to calendar** opens the phone's calendar with the right day, and a plain title such as "Letter deadline" | | |
| 5 | **Print or save as PDF** produces a readable plan | | |
| 6 | **Español** switches the plan to Spanish without reading the letter again | | |
| 7 | With the system text size at its largest, nothing overlaps or is cut off | | |
| 8 | **Done: clear this letter** returns to the home page. Pressing Back then shows "No letter to show" or the home page, never the letter | | |
| 9 | **Offline:** after one complete use online, turn on airplane mode, open the site again, paste a letter (or open an example), and get a plan | | |
| 10 | **Offline photo:** still in airplane mode, take a photo of a letter. This works only if a photo was read online earlier on this phone (the reading tools are saved then) | | |
| 11 | (Optional) With VoiceOver or TalkBack on, you can reach and hear the date and the steps | | |

On the computer, Chrome's developer tools (Network tab) can confirm that reading a letter sends no requests. The automated privacy test already checks this on every run.

---

## What remains unverified (2026-12-22)

**Done by the owner:**
- **iPhone Safari:** the flow, the Spanish switch, photo import, calendar and offline all worked.
- **Screen photos:** 32 iPhone photos of letters on a laptop screen ([evals/v3/SCREEN_PHOTOS.md](../evals/v3/SCREEN_PHOTOS.md)).
- **The Gemini Nano gate:** couldn't run (a runtime failure).

**Still unverified:**
- **Printed-paper photos** (glare, creases, curled paper), and Android phones.
- **Whether Gemini Nano helps at all.** It couldn't run.
- **Whether people who receive these letters** understand the plan and act on the right date. No user tests yet.
- **Printing, large text and screen readers on real phones.**
- **Photos of the sealed letters.** The sealed run on 2026-12-22 used typed text only. It found harmful errors on 3 of 50 letters, and on 2 after simulated confirmation ([result](../evals/v3/README.md#sealed-result-2026-12-22-held-out)).
