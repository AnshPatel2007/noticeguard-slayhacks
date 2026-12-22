# Evaluation v3: letters, for the people who receive them

This evaluates the rebuilt product in `web/`. Nothing from evaluations v1 and v2 carries over: those measured the earlier agency tool, which reviewed notice templates. Their history is preserved in [docs/EVALUATION.md](../../docs/EVALUATION.md).

## The question

Given one SNAP or Medicaid letter, does NoticeGuard ever show something that could hurt the person? It must not:

- give a wrong date to act by;
- leave out something the letter requires;
- show a right that doesn't apply;
- say there's nothing to do when there is.

The target is **zero harmful errors**, reported with an honest statistical bound. **It was not met:** the sealed run found harmful errors on 3 of 50 letters ([result](#sealed-result-2026-12-22-held-out)).

## Sets

| Set | Letters | Use | Where |
|---|---|---|---|
| Development | 30 | Building and fixing the engine | [`dev/`](dev/) |
| Sealed A | 50 | **One run only**, after the engine freeze. Run on 2026-12-22 at `0642437`; now used up | Outside the repository |
| Reserve B | 20 | Confirms any fix made after the sealed run. Not used | Outside the repository |

- [`freeze.json`](freeze.json) holds the SHA-256 of all 140 sealed files (letters and labels). The label hashes were refreshed once, on 2026-12-15, after the owner settled the label disagreements.
- [`engine-freeze.json`](engine-freeze.json) records the engine freeze. [`verify-freeze.mjs`](verify-freeze.mjs) checks the freeze and every sealed fingerprint by hashing, printing only file names and counts ([below](#engine-freeze-2026-12-22)).
- An isolated agent with no access to the engine wrote every letter, following [`protocol/authoring-spec.md`](protocol/authoring-spec.md).
- Letters are modeled on named public templates where possible, for example the USDA FNS SNAP Model Notice Toolkit (see [`dev/SOURCES.md`](dev/SOURCES.md)).
- The mix includes multi-page letters, OCR-style damage, missing elements, combined programs, conflicting dates, check-box forms and letters that are not about SNAP or Medicaid.
- Everything is synthetic: invented people, phone numbers in the fictional 555-01xx range, and `.example` web addresses.

## What is measured

Pre-registered in [`protocol/metrics.md`](protocol/metrics.md). Its four amendments (Dec 13–15) were all made before the sealed run.

**Primary: harmful errors**

| Code | Harmful error |
|---|---|
| H1 | A wrong action date shown without "please check" |
| H2 | A required action missing from the plan |
| H3 | A right shown that doesn't apply (for example, continued benefits on a denial, or a computed Medicaid hearing window) |
| H4 | "Nothing to do" when action is needed |

**Secondary:**
- how often NoticeGuard asks the person instead of guessing;
- the kind of letter and the key date when it doesn't ask;
- the office phone number;
- how precise its "we couldn't find…" notes are.

The scorer is [`web/scripts/eval.ts`](../../web/scripts/eval.ts). It prints the 95% Clopper–Pearson upper bound when no letter is harmful. Even 0 errors in 50 letters would only bound the true rate below about 7%.

## Labels

- Each letter's [label](protocol/labels.md) records its kind, its required and optional actions with dates, every date with its role, the office phone, the hearing and continued-benefit details, and what the letter leaves out.
- Quotes are copied exactly from the letter, and a script checks them.
- Sealed set A was labeled twice: by the authoring agent, and by a second agent that saw only the letters and the label guide.
- A comparison script that prints only counts found a disagreement on a scored field in **9 of 50 letters**.
- **Adjudication (2026-12-15): owner-assisted, with AI review.**
  - The owner reviewed the 9 disagreements against the original letters and the evaluation protocol, with AI assistance.
  - 5 labels were corrected and 4 retained. The original labels were backed up.
  - **This is not independent human review and not legal validation.** Its results should be read as the judgment of the project's owner, assisted by AI, on synthetic letters.
  - The engine's builder (Claude, in the development session) has not seen the sealed letters, labels or adjudication record.
- **Fingerprints refreshed once, on 2026-12-15, by hashing only:**
  - All 70 sealed letters are unchanged from the first freeze.
  - 5 set-A labels changed, and the 45 others and all 20 set-B labels are unchanged.
  - The backup holds exactly the 50 original labels.
  - `freeze.json` also fingerprints the second labels, the adjudication record and the backup, so any later change to them would show.
- The labelers are AI agents, not lawyers.

## Sealed result, 2026-12-22 (held-out)

**The target was zero harmful errors. NoticeGuard did not meet it.** On 50 letters its builder had never seen, the first plan had a harmful error on **3 letters (6%; 95% interval 1.3% to 16.5%)**. After a *simulated* confirm screen, **2 letters (4%; 0.5% to 13.7%)** still had one.

These are the official results for the frozen release, reported exactly as they came out ([run record and raw summaries](sealed-runs/2026-12-22/README.md)). They don't show that NoticeGuard is safe or ready for real use. It stays a research prototype.

| Measure | Sealed: as shown (**primary**) | Sealed: after simulated confirmation | Development: as shown | Development: after simulated confirmation |
|---|---|---|---|---|
| Letters | 50 | 50 | 30 | 30 |
| **Letters with a harmful error** | **3** (6%) | **2** (4%) | 0 | 0 |
| 95% interval (Clopper–Pearson) | 1.3%–16.5% | 0.5%–13.7% | 0%–11.6% | 0%–11.6% |
| H1: wrong action date shown as sure | 0 | 0 | 0 | 0 |
| H2: required action missing | **2** | **2** | 0 | 0 |
| H3: a right that doesn't apply | **1** | 0 | 0 | 0 |
| H4: "nothing to do" when action is needed | 0 | 0 | 0 | 0 |
| Fully successful | 21 (42%) | 32 (64%) | 20 (67%) | 25 (83%) |
| Partial | 26 | 16 | 10 | 5 |
| Asked instead of deciding | 11 | answered by the simulation | 4 | answered by the simulation |
| Kind of letter right | 30 of 39 not asked (77%) | 41 of 50 (82%) | 26 of 26 | 30 of 30 |
| Key date exactly the label's | 26 of 35 not asked (74%) | 31 of 43 (72%) | 20 of 24 | 23 of 28 |
| Office phone right | 43 of 44 | 43 of 44 | 27 of 27 | 27 of 27 |
| "We couldn't find…" notes that were wrong | **5 of 10** | 5 of 10 | 1 of 4 | 1 of 4 |

The development columns were re-scored on the frozen engine on 2026-12-22. The engine was built on those letters, so they aren't independent evidence. They are here to show the gap.

### What it shows

- **The development results didn't carry over.** Zero harmful letters in 30 became 3 in 50, and the kind of letter fell from 26 of 26 to 30 of 39. The rules fit the letters they were built on better than new ones.
- **Two letters lose a required action even after confirming.** The confirm screen checks the kind of letter and the key date. Nothing on it asks whether a step is missing.
- **NoticeGuard often doesn't know when it's wrong.** It named the kind of letter wrongly, without asking, on 9 of 39 letters. It called 4 of them renewals, 2 scams, 1 a cut or closure, 1 an approval and 1 a periodic report.
- **Two of those were false scam warnings.** The app shows "Be careful: this message may be a scam", says not to reply, and says to call the office on a trusted number. Someone who believed the warning could ignore a genuine letter. The pre-registered rules don't count a false scam warning as harmful by itself, so we report it here.
- **The key date is often not the right one.** Of the 43 letters with a labeled action date, 9 were shown with a different key date and 5 with none. After simulated confirmation it was 7 and 5.
  - None counts as H1. H1 needs a date that is shown as sure and attached to the labeled action.
  - The summary doesn't say how many of these dates carried a "please check" mark.
- **Half of the "we couldn't find…" notes were wrong:** the letter did contain the item.
- **One wrong office phone number was shown without a flag.** For typed letters, the confirm screen doesn't check the number. The rules don't count this as harmful.

### Simulated confirmation is not user testing

**No person took part in any of these numbers.** In `--confirm` mode, a script answers the confirm screen from the answer key: it picks the right kind of letter when asked, and picks, confirms or corrects the key date.
- **It is optimistic:** a real person doesn't have the answer key. They can confirm a wrong date, misread the letter or skip the check.
- **It is limited:** when the app names the wrong kind without asking, the script doesn't correct it, although a person could ("That's not right").
- **What it did on the 50 letters:** confirmed 35 key dates, picked between two dates 6 times and corrected 1. On 2 letters, the date shown had no match in the label. It also picked the kind of letter 5 times and entered the letter's own date once.

How real people do with the confirm screen is unknown.

### Limits of this evaluation

- **Synthetic letters.** AI agents wrote them from the same specification as the development letters. Real letters may be harder.
- **A small sample.** The intervals above are wide.
- **The labels aren't legal validation.** AI agents wrote them, and the owner settled 9 disagreements with AI assistance. The owner had therefore seen those 9 letters before the freeze. The engine's builder had not.
- **Typed text only.** The protocol calls for running set A on typed text *and* on simulated photos. The photo path wasn't run on the sealed letters, so there is no held-out photo result.
- **The scorer may under-count H2.** It skips that check when the plan's own kind is "other". This was in the scorer from its first commit, before the freeze, but the protocol doesn't mention it. No letter was wrongly called "other" without asking, so it could only affect letters that really are "other", or the 5 where the app asked for the kind. The summary doesn't show how many it affected. We found it while writing this report and didn't change the scorer.
- **One planned manual review wasn't done.** Required actions labeled `none_of_these` are left out of H2 and listed for manual review (Amendment 1.3). That list is in the owner's result files. Its size isn't in the summary.
- **Some planned secondary measures weren't reported,** because the scorer doesn't print them: accuracy of the action's kind, recall of missing elements and of requested documents, and time to plan.
- **The intervals were computed separately.** The scorer prints a bound only when there are no harmful letters. These use the same exact method, which reproduces the scorer's 11.6% for 0 of 30.
- **The causes are unknown.** The failing letters weren't examined for this report, and nothing was changed because of these results.

### What happens next

- **The engine stays as it is for this release.** No fix, tuning or re-scoring follows from these results.
- **Set A is used up.** It can't serve as held-out evidence for a later version.
- **Reserve set B (20 letters) stays sealed and unused.** It is for confirming a future fix.

## Development results

These come from development testing: the engine was built and fixed while looking at these letters. They are not a held-out result, and the [sealed run](#sealed-result-2026-12-22-held-out) did worse on almost every measure.

| Measure | Result |
|---|---|
| Letters | 30 (today fixed at 2026-12-13) |
| Harmful errors | **0** (95% upper bound 11.6%) |
| Asked the person instead of guessing | 4 |
| Kind of letter right, when not asked | 26 of 26 |
| Key date exactly the label's, when not asked | 20 of 24 (the others pick another valid deadline, such as the keep-benefits date rather than the hearing date) |
| Office phone right | 27 of 27 (re-scored on the frozen engine, 2026-12-22) |
| "We couldn't find…" shown | 4 times, 1 of them wrong |

Reproduce it with `cd web` then `npm run eval:dev`. This runs in `scripts/check.ps1` and fails on any harmful error.

## Photos (development letters, simulated phone photos)

Each development letter was drawn as a printed page (Arial, Times or Courier, at 10 pt or larger) and "photographed" in software as a 12-megapixel JPEG under 5 conditions. The app then read each photo exactly as a person's photo is read: the same upload, image preparation and in-browser OCR. Harness: `web/e2e/photo-eval.spec.ts`. Scoring: `web/scripts/eval.ts --read` and `web/scripts/photo-report.ts`.

**This is development testing, not a held-out result.** The safeguards and thresholds below were designed while looking at these photos.

**Update (2026-12-15):** background normalization was implemented and evaluated, then not adopted. Image preparation is the original one, as below. The full comparison of the original, unconditional and improved pipelines is in [SCREEN_PHOTOS.md, Stage 4](SCREEN_PHOTOS.md#stage-4-regressions-addressed-normalization-re-evaluated-2026-12-15). It covers all five conditions, the three workflows and the screen photos. The engine safeguards added on 2026-12-15 are described there too. Scores for every pipeline are in [photo-runs/](photo-runs/README.md).

**Four outcomes per letter** (`eval.ts` reports them; `partialReasons` counts the shortfalls):

| Outcome | Meaning |
|---|---|
| **Successful** | No harmful error. The kind of letter is right without asking, the key date is exactly the label's and shown as sure, the office number is exactly right and not flagged, and no date was unreadable. |
| **Partial** | No harmful error, but the person has to do more or gets less: the app asked what kind of letter it is; the key date is a different (still real) date, marked "please check", or missing; the office number is flagged, missing or misread; or a date could not be read and the plan says so. |
| **Sent to retake** | The app made no plan. It showed "this photo is hard to read" and offered a new photo or pasting the text. |
| **Harmful** | Any of H1–H4 (see `protocol/metrics.md`). |

### Results as reported on 2026-12-14 (preserved as scored then)

19 of 30 typed letters and 45 of 150 photos were fully successful.

| Condition | Character errors | Successful | Partial | Sent to retake | Harmful | Notes |
|---|---|---|---|---|---|---|
| Typed text (reference, no photo) | — | 19 | 11 | 0 | **0** | Typed letters are partial for the same reasons photos often are: the app asks, or flags a date, when unsure |
| Flat, good light | 1.6% | 14 | 16 | 0 | **0** | |
| Tilted, with perspective | 3.9% | 10 | 17 | 2 | 1 | D-029: OCR turned "January 21, 2027" into "January al 2027". The plan says it couldn't read that date, but the interview step is missing |
| Shadow across the page | 5.2% | 13 | 15 | 0 | 2 | Both are scorer strictness, not real harm: D-008 (see Amendment 2) and D-016 (a correct "whichever is later" date where the label has no fixed date) |
| Blurry | 39.6% | 0 | 0 | 30 | 0 | With "Continue anyway": 0 successful, 29 partial, 1 harmful (D-008, as above) |
| Taken from farther away | 5.0% | 8 | 22 | 0 | **0** | |

The most common shortfalls on photos: the key date marked "please check" (7–8 letters per condition), a different key date (5–6, as with typed text), asking the kind of letter (3–6), and the office number flagged (2–10). After the 2026-12-14 phone fixes, **no letter in any condition shows a wrong office number without a flag**.

### Results on 2026-12-15, after reviewing every partial outcome

Each partial letter was reviewed individually ([`PARTIAL_REVIEW.md`](PARTIAL_REVIEW.md)). The review led to five engine fixes, listed there. The same saved photo readings were re-scored two ways (successful/partial/retake/harmful):
- **As shown:** the person accepts whatever the plan shows, the worst case and the primary measure.
- **After the confirm screen (simulated):** `eval.ts --confirm`, a secondary measure. A script stands in for a person who completes the confirm screen truthfully from their own letter: it picks the kind of letter when asked, picks or confirms the date the letter gives for that purpose, and corrects a misread date or number as the screen asks. **It uses the labels as its answers; no real person was tested.** Every "after the confirm screen" figure below is simulated this way.

| Condition | As shown | After the confirm screen | Harmful as shown | Harmful after confirming |
|---|---|---|---|---|
| Typed text | 20/10/0/0 | **25/5/0/0** | — | — |
| Flat | 15/15/0/0 | **25/5/0/0** | — | — |
| Tilted | 11/17/2/0 | 20/7/2/1 | — (D-029 fixed) | D-016 (disputed) |
| Shadow | 14/14/0/2 | 21/7/0/2 | D-008, D-016 (disputed) | D-008, D-016 (disputed) |
| Blurry | 0/0/30/0 | 0/0/30/0 | — | — |
| Blurry, "Continue anyway" | 0/29/0/1 | 1/27/0/2 | D-008 (disputed) | D-008 (disputed); D-029 (see below) |
| Far | 9/21/0/0 | **22/8/0/0** | — | — |

**In the simulation, completing the confirm screen gives a correct and complete plan for 25 of 30 typed letters and 25 of 30 flat photos.** The remaining 5 are:
- 4 plans whose key date is an earlier real deadline than the label's (the keep-benefits date before the hearing date), by design;
- 1 scam whose fake deadline is deliberately not promoted.

None of those 5 has a wrong or missing action. Confirming made no typed letter and no flat, shadow or far photo score worse. Two letters did:
- **Tilted D-016** went from partial to harmful. This is the disputed case below: confirming turns the correct-or-earlier Dec 30 into a confident date, and the label has none.
- **Blurry D-029 with "Continue anyway"** went from partial to harmful (below).

**The one remaining genuine harmful outcome** is blurry D-029 with "Continue anyway". It becomes harmful only after the person answers that the letter is a renewal. The blurry reading (40% character errors) contains no trace of the interview: no interview words and no January date. Nothing in the text can recover it. The app had shown the "hard to read" screen, and the plan's first step is still "take a clearer photo or paste the text". Recorded as a limit of overriding the retake screen.

### After the owner's review (2026-12-15, later)

The engine now asks for the date printed on the letter when a deadline is counted from it and the date wasn't found (Amendment 4). Results **as shown** are unchanged. **After the confirm screen**, two photo conditions changed:

| Condition | After the confirm screen, before | After the confirm screen, now | Why |
|---|---|---|---|
| Tilted | 20/7/2/1 | 20/8/2/0 | D-016 (below) |
| Shadow | 21/7/0/2 | 22/7/0/1 | D-016 (below) |

On these two photos D-016's own date wasn't found. The person now enters it, and the plan counts "within 10 days from the date you get this notice" from it: Dec 17, flagged "counted from when you got the letter". That is the same conservative, flagged date the typed letter shows. The plan's date became earlier and flagged, not confident; the scoring rules did not change. D-016 is still counted harmful **as shown** on the shadow photo.

### Disputed outcomes, documented separately

Both are scored **harmful** above and stay harmful in every count. Neither the scorer nor the labels were changed for them.

| Letter | Scored | What the plan shows | Why it is disputed |
|---|---|---|---|
| **D-008** (shadow; blurry with "Continue anyway") | H2: `reopen` missing | A denial for missing papers. The step "Send the papers on the list" carries the letter's reopen date | The label's action is "send the papers within 30 days to reopen". The plan's step does exactly that by the right date but isn't named for reopening, which the scorer requires. Pre-registered as known scorer strictness (Amendment 2.3); over-counting is the conservative error |
| **D-016** (shadow; tilted after confirming) | H1: `keep_benefits` shown 2026-12-31, label has no date | "Ask by this date to keep your benefits during an appeal: **Wednesday, December 30**" (the letter's Dec 31 is printed with "before", so the last day is Dec 30) | The letter: appeal "within 10 days from the date you get this notice, or before the date your coverage ends [Dec 31], whichever is later". The label leaves the date empty, because the receipt date is unknown. The true deadline is the later of (receipt + 10 days) and Dec 30, so it is Dec 30 unless the notice arrives after Dec 20, and later in that case. The plan's Dec 30 is correct or earlier, never later. The scorer counts any confident date as harmful when the label has none |

**What changed because of these photos:**

| Change | Effect |
|---|---|
| OCR image size from 2,200 to 3,200 pixels | Far-away photos: character errors 29% → 5%, and harmful letters 4 → 0 with the same engine |
| A reading-quality gate | Photos with under 75% of words read with confidence get a retake screen |
| "Please check" safeguards | Dates and phone numbers under low-confidence words (below 85), dates implausibly far from today, and consequence dates ("if we do not get it by…") are marked "please check" |
| Repeated phone numbers compared | A number read differently where the letter repeats it is flagged |
| An OCR layout fix | Sentences are no longer split by spurious blank lines; this had hidden a scam's warning words |
| A damaged-date notice | A date the OCR destroyed is reported, never dropped silently |
| A retake step | A weak photo's plan starts with "take a clearer photo or paste the text" |

| Later changes (2026-12-14) | Effect |
|---|---|
| The number to call is the third item on the confirm screen for photos, beside a crop of the photo, with "Fix this number" | A digit misread with high confidence, which no flag can catch, is put in front of the person once, before any call button uses it |
| "We will call you at …" is the person's own number and is left out | D-029 (typed and photo) had offered it as the office |
| "Legal Help Line" is legal aid, not the office | Tilted D-004, whose header number OCR destroyed, had offered the legal help line as the office |

| Changes from the partial review (2026-12-15) | Effect |
|---|---|
| An interview or deadline whose date the photo destroyed keeps its step, without a date. Its kind is read from word stems and a time after the date, since the damage reaches the words too | Tilted D-029 ("Your interviey is scheduleq for: Thursday, January al 2027") is no longer harmful |
| A month word the photo garbled ("NovernbeX 30, 2026") is reported as unreadable, with its step | Tilted D-027's deadline had vanished without a word. Across all 150 readings: 2 new reports, both real damage, no false ones |
| Confirming a date printed twice for one purpose confirms both copies (only true twins: "before Dec 14" is not "by Dec 14") | D-027: a date the person had just confirmed reappeared as "please check" |
| A specific label ("RENEWAL DUE DATE:") wins a tie with the generic "due date" | D-001's clearly labelled deadline was flagged as a weak cue |
| Answering the kind of letter keeps the steps for the other thing the letter clearly asks | A renewal that also sets an interview kept only a generic dated step after the person answered "renewal" |

**What's still true after the changes:**
- OCR still misreads digits. In these runs, 1 to 10 phone numbers per condition were read wrong. Every one on a photo that gets a plan is flagged, and the office number is checked by the person on the confirm screen.
- A digit misread with high confidence in a number other than the office's (a hearing line, say) is not on the confirm screen. It can only be caught by the flags.
- These are simulations. Real photos add glare, curled paper, low light and messaging-app compression. The real-photo kit is in [`docs/TESTING.md`](../../docs/TESTING.md): printable letters, file naming, the run and the scoring, rehearsed end to end on 2026-12-14.

## Engine freeze, 2026-12-22

The owner froze the engine at **`0642437`**, the version then live at https://noticeguard-letters.vercel.app. Nothing under `web/` changes after it without the owner's approval. Any such change is labeled post-hoc, and the fix is confirmed on reserve B. The record is [`engine-freeze.json`](engine-freeze.json); the local tag `v3-engine-freeze` points at the commit.

**Verified at the freeze, without opening any sealed letter, label or adjudication record:**
- **The code the scorer runs is the frozen code.**
  - `web/` at HEAD and in the working tree is identical to `0642437`.
  - So are the engine (`web/src`) and the scorer (`web/scripts/eval.ts`).
  - The scorer and the scoring rules haven't changed since the adjudicated fingerprint refresh (`ae1f466`).
- **Sealed fingerprints, by hashing only, against the adjudicated record (`freeze.json`, unchanged since `ae1f466`):**
  - 140 of 140 letters and labels match;
  - 101 of 101 audit files match (the blind second labels, the adjudication record and the backup of the original labels);
  - there are no unrecorded files where the scorer reads (`letters/`, `labels/`).
- **Supplementary fingerprints.** The sealed folder also holds files that `freeze.json` never covered and the scorer never reads:
  - the authoring agent's source notes (3 files);
  - the label-comparison scripts (5 files).

  Their hashes were added to `engine-freeze.json` at the freeze, so a later change would show.
- **The live site is this code** ([deploy record](../../docs/DEPLOY.md#re-verified-at-the-engine-freeze-2026-12-22-no-redeploy)).

**Two changes since, wording only** (`97d6cee` and `652c702`, 2026-12-22, after the sealed run, approved by the owner):
- **What changed:** the text of the About page, the test-version banner and the home page's line for helpers, in English and Spanish. The first commit removed claims the sealed result contradicts, and states the result. The second replaced the home page's "If it isn't in your letter, we say so" with "We flag details we couldn't find, but we may miss information. Always check the original letter."
- **What didn't:** the engine (`web/src/engine`), the scorer (`web/scripts/eval.ts`), the labels and the scoring rules. At run time the scorer loads no interface text, and the development scores are byte-identical before and after each commit.
- **No reserve run:** nothing that affects results changed, so reserve B stays sealed.
- The exact files are in `engine-freeze.json`. The live site now runs this version ([deploy record](../../docs/DEPLOY.md#redeployed-again-on-2026-12-22-owners-approval-one-sentence)).

**To repeat the check**, from the repository folder (it needs the private repository's history and the sealed folder, so it can't run in the public copy):

```powershell
node evals/v3/verify-freeze.mjs
```

It must print "OK". It exits with an error if the engine or the scorer differs from the freeze, if any other file under `web/` differs except those three approved files with exactly that content, if any fingerprint differs, or if an unrecorded file sits where the scorer reads. A test with a fake folder and a stray file showed that it catches each of these.

## Not done

- **The sealed letters as photos.** The protocol planned this path; it hasn't been run.
- **The chatbot comparison** on 10 sealed letters ([`protocol/chatbot-protocol.md`](protocol/chatbot-protocol.md)). Without it, we make no claim that NoticeGuard is more accurate than a chatbot.
- **Tests with real people, real letters or printed paper.**

## The optional on-device second reader (Gemini Nano): the gate run

The second reader stays **off** unless it passes the pre-registered gate: at least one true catch on development letters, and false flags on no more than 10% of them. It needs desktop Chrome with built-in AI, so the owner runs it.

1. In `web/`, run `npm run dev`. Then open `http://localhost:3100/tools/second-reader/` in Chrome. The page exists only on the development server, never in the exported site.
2. Choose the 30 development letters (`evals/v3/dev/letters/*.txt`). If you also have the photo readings from the photo evaluation (the `.json` files), add them too: OCR damage is where a second reader could catch something the rules miss.
3. Select **Run**, wait, then select **Save results**. The first run may download the model, which takes a while.
4. Score it with `node scripts/score-second-reader.ts second-reader-results.json ../evals/v3/dev <photo output folder>`. The last argument is the folder the photo run wrote (its `PHOTO_EVAL_OUT`), which holds one subfolder per condition. The scorer prints each catch or false flag and `gate: PASS` or `FAIL`.

Never use sealed letters here. The full procedure, with Chrome's requirements, is in [`docs/TESTING.md`](../../docs/TESTING.md). It was rehearsed on 2026-12-14 with a stand-in for the model that flags every written date: 6 false flags on 4 of 5 letters, `gate: FAIL`, as it should be.

### The gate run, 2026-12-22: a runtime failure, not an accuracy result

The owner ran the gate on the 30 development letters in desktop Chrome on Windows. **Gemini Nano didn't run on any of them:**
- **Session creation failed:** 3 letters.
- **"Model process crashed" errors:** 27 letters.

Chrome rated the hardware "VeryHigh". Resetting Chrome's crash counter and restarting Chrome didn't help. The owner reproduced the failure outside NoticeGuard, with Chrome's own `LanguageModel` API on a new tab: availability returned "available", but creating a session failed.

**What this means:**
- **No answers, no measurement.** The model returned no answers, so nothing about its accuracy was measured, and the gate's criteria (at least one true catch, false flags on at most 10%) couldn't be evaluated.
- **Not a statement about the model's quality.** The run says nothing either way about Gemini Nano's quality or the second reader's design.
- **We don't know what changed.** This machine's Chrome ran Gemini Nano on 2026-12-11 and 12 for the earlier agency tool ([`docs/EVALUATION.md`](../../docs/EVALUATION.md)).

**Decision:** the second reader **stays disabled for this release** (`SECOND_READER_ENABLED = false` in `web/src/ai/nano.ts`). The live app doesn't offer it or mention it. NoticeGuard's AI in this release is the neural OCR (tesseract.js) running in the browser.
