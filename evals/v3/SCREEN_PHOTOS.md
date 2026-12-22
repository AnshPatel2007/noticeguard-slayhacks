# Screen-photo evaluation: baseline and root-cause investigation (2026-12-15)

**What this is.**
- The owner photographed 10 synthetic **development** letters with an iPhone while they were **displayed on a laptop screen**: 32 photos.
- There was no printer, so this is **screen-photo testing, not printed-paper testing**. A photographed screen adds problems paper doesn't have, such as moiré and backlight.
- The photos are original camera photos, not generated images.
- Photos: `web/screen-photos/`. The app's readings: `web/screen-photos/results/real/`.
- The investigation used copies in a scratch folder. No application code, photo, label or scoring rule was changed. The sealed sets were not opened.
- **Update:** the owner then approved R1, R2 and R4–R7, and declined R3 and any lower cutoff. Their results are in [Stage 3](#stage-3-results-after-the-approved-changes-2026-12-15) at the end. The baseline and investigation sections below are kept as they were.

## Baseline results (as reported by the owner, reproduced exactly)

| Situation | Letters |
|---|---|
| Clear and straight | D-001, D-003 |
| Angled | D-008, D-011 |
| Low brightness | D-013, D-016 |
| Slightly blurry | D-018, D-025 |
| Sent through WhatsApp | D-026, D-027 |

| Workflow | Successful | Partial | Harmful | Sent to retake |
|---|---|---|---|---|
| Normal | 1 | 1 | 0 | 8 |
| "Continue anyway" | 1 | 9 | 0 | 0 |
| Confirm screen | 2 | 0 | 0 | 8 |

With "Continue anyway":
- the kind of letter was right 4 of 8 times when not asked;
- the key deadline was right 3 of 8 times when not asked;
- the office number was right 6 of 10 times;
- five key dates were missing, and four office numbers;
- D-018's key date was wrong but flagged "please check".

The two accepted letters were fully correct after the confirm screen.

**Limits of this baseline:**
- **10 letters, one phone, one screen, one person.** Zero harmful in 10 bounds the harmful rate only below about 31% (two-sided 95%), and zero in the 2 accepted only below about 84%. **It does not establish safety.**
- These are development letters, already used to build and tune the engine. This is not a held-out test.
- **The photos are 1152×1536 pixels (1.8 megapixels)**, or 1200×1600 for WhatsApp. An iPhone photo is normally 12 megapixels or more. They were downsized somewhere between the phone and the computer (see below).
- Every frame also shows extra content:
  - the PDF viewer's toolbar ("2 / 33", "77%", "Summarize");
  - the browser's print header ("12/15/26, 12:44 AM  NoticeGuard practice letters for photo testing");
  - a footer with the local file path;
  - the laptop bezel and the room behind it.
- Some sheets are near-empty leftovers of a long letter page that the print script split (D-003.p4 has two lines).

## Where the failures come from

Each letter's key facts were traced from the photo text to the plan. **Recall** below is the share of the letter's own words found in the reading.

| Letter | Recall | Label dates read | Office number read | Failure origin |
|---|---|---|---|---|
| D-001 (clear) | 98% | 3/3 | yes | None: correct plan |
| D-027 (WhatsApp) | 97% | 3/3 | yes | None: correct plan (date flagged) |
| D-013 (low light) | 93% | 4/4 | yes | **Gate**: rejected at 0.71 (< 0.75), though the plan was correct |
| D-016 (low light) | 82% | 1/2 | yes | **OCR**: the letter's date was lost |
| D-003 (clear) | 63% | 3/4 | yes | **Gate** (0.70; one near-empty sheet). Key date and number correct |
| D-011 (angled) | 35% | 2/6 | yes | **OCR** |
| D-018 (blurry, Spanish) | 29% | 1/4 | no | **OCR**, plus an **engine** weakness: the print header "12/15/26, 12:44 AM" became the "appointment" (flagged) |
| D-025 (blurry) | 12% | 0/3 | no | **OCR** |
| D-026 (WhatsApp) | 11% | 0/3 | no | **OCR** |
| D-008 (angled) | 2% | 0/3 | no | **OCR** |

**Almost every failure starts in OCR.** When OCR read the letter well, the engine produced correct plans. Two engine weaknesses showed up, both on damaged or extra text (R5 and R6 below).

## Root causes, checked one by one

| Factor | Finding | Evidence |
|---|---|---|
| **Image size** | The photos were downsized to 1.8 MP before reaching the app. Text was about half the pixel height of the simulated photos: median word box 9–17 px, against 18–22 px. The app never upscales. | JPEG headers; OCR word boxes |
| **Upscaling** | **Not the main problem.** Upscaling 2× before reading changed recall from 52% to 53%. | Experiment 1 |
| **Brightness and contrast** | **The main problem.** A photographed screen has uneven backlight and moiré (rainbow interference bands). The app's one global contrast stretch can't fix uneven brightness. | Experiment 2: background normalization raised recall from **52% to 85%** (90% with 2× upscaling) and office numbers read from **6/10 to 10/10** |
| **Perspective** | No perspective correction in the app. The angled photos improved most with normalization (D-008 2% → 79%, D-011 35% → 88%), so perspective was not the main obstacle at these angles. | Experiment 2 |
| **Compression** | WhatsApp recompressed to 1200×1600, about 180 KB a page. D-027 read well (97%), and D-026 badly (11%) until normalized (98%). Compression wasn't decisive; lighting and moiré were. | Experiment 2 |
| **OCR confidence** | **Confidence is not reliable on screen photos.** Tesseract reads moiré texture as fluent-looking words with high confidence. A text-only gate I tested let through a reading with 11% recall. | Gate candidate test |
| **The rejection gate** | It measures confidence over every word in the frame, including the bezel, toolbar and room. After normalization, words matching the letter were 93% high-confidence, but junk words rose from 626 to 4,029 (half at the frame edge). So the gate rejected excellent readings. Before normalization it correctly rejected the poor ones, plus two usable readings (D-013, D-003). | Word-level analysis |
| **Language** | D-018 (Spanish) used the Spanish model. Its failure was the photo, not the language: recall 29% → 88% normalized. | Harness setting; experiment |
| **Several pages** | Photos and pages match 32/32 and stay in order. The gate is computed over the whole letter. A single near-empty or bad page (D-003.p4: quality 0.00) pulls a letter down, and the person isn't told which page. | Per-page quality |
| **Extra text in the frame** | The print header's "12/15/26, 12:44 AM" (a date with a time) became an appointment in D-018. A fax or print header on a real letter is the same pattern. | Plan trace |
| **Lost topic words** | In normalized D-008, OCR lost the reopen sentence ("…within 30 days of the date of this notice") and the word "hearing" in "…you must request it by April 14". That date then attached to "send the papers by April 14", later than the real Feb 13 deadline. It was flagged only because the whole photo was weak. | Plan trace |

## Experiments

All experiments ran on **copies** in a scratch folder, through the app's own upload, preparation and OCR, and were scored with the unchanged scorer.

| Set | Recall | Office number in text | Passes today's gate | Outcomes as shown (successful/partial/harmful/retake) |
|---|---|---|---|---|
| Screen, original | 52% | 6/10 | 2/10 | 1/1/0/8 |
| Screen, upscaled 2× | 53% | 6/10 | 2/10 | — |
| Screen, normalized | 85% | 10/10 | 1/10 | 1/0/0/9 |
| Screen, normalized + 2× | 90% | 10/10 | 0/10 | With "Continue anyway", after confirming: 6/3/1/0 (the 1 is the D-008 case above) |
| Simulated shadow, original | 96% | 26/27 | 30/30 | 14/14/2/0 |
| Simulated shadow, normalized | 99% | 27/27 | 30/30 | **16/14/0/0** |
| Simulated blurry, original | 38% | 2/27 | 0/30 | 0/0/0/30 |
| Simulated blurry, normalized | 80% | 16/27 | 4/30 | 0/4/0/26 |

## Recommended changes, with expected trade-offs

None of these lowers a threshold. Each needs the owner's approval, and each must be re-checked on the full simulated photo evaluation (5 conditions × 30 letters), the confirm measure and the unit and browser tests.

| # | Change | Expected effect | Trade-offs and risks |
|---|---|---|---|
| **R1** | **Test procedure** (no app change): send photos at full resolution (AirDrop, USB or iCloud originals; check they're 3000+ px); turn off "Headers and footers" in the print dialog; show each page at 100% or more, filling the screen; record screen photos as their own condition; add `screen-photos/` to `.gitignore`. | A fairer test. No risk to the app. | Doesn't change the app's behavior for real users who send downsized photos. |
| **R2** | **Background normalization** (flat-field correction) in image preparation, before the existing contrast stretch. | The largest gain measured: screen recall 52% → 85%, office numbers 6/10 → 10/10, simulated shadow harmful 2 → 0, no regression seen. | Changes every photo reading, so the whole photo evaluation must be re-run. Some blurry photos that were sent to retake will get plans (4/30 here, all partial, 0 harmful), so more reliance on per-fact flags. Slightly more processing time. On screen photos it adds junk words, so the gate rejects even more (R3). |
| **R3** | **Measure the gate over the page, not the whole frame**: find the bright document region and compute confidence only for words inside it. | Would stop the bezel and background from causing rejections, especially after R2. | **Unproven and the riskiest change.** A simpler text-only filter let through a reading with 11% recall. Any new gate must still reject the simulated blurry set, and must be tested against confident garbage. Until it is proven, keep the current gate. |
| **R4** | **Retake guidance by page**: when one page is weak and the others are fine, name the page to retake. | Fewer whole-letter rejections; clearer instructions. | A small interface change. The gate's decision rule is unchanged. |
| **R5** | **Engine: a date followed by a clock time on a header line with no appointment or deadline words** (a print or fax header) is not an appointment. | Fixes D-018's wrong, flagged key date, and the real-world fax-header case. | Could miss a real appointment written only as a date and time with no cue words. Limit the rule to the top or bottom margin of a page. |
| **R6** | **Engine, photos only: a deadline whose sentence lost its topic words** (garbled, low-confidence words before the date) is marked "please check" and not attached to the main step. | Prevents a wrong step date like D-008's. | More "please check" flags on photos. |
| **R7** | **Advice in the app**: for a letter shown on a screen (a portal letter), download and upload the PDF instead of photographing the screen. PDFs skip OCR entirely. | Avoids the hardest photo condition. | Wording only. |

**Not recommended:**
- **Lowering the 0.75 gate:** screen photos produce confident garbage.
- **Upscaling alone:** no gain measured.
- **Perspective correction now:** it's heavy work, and normalization recovered most angled text at these angles.

**Suggested order, if approved:**
1. R1, for the next round of photos.
2. R5, R7 and R4, which are small and low-risk.
3. R2, with a full re-run of the photo evaluation.
4. R6.
5. R3, only with a dedicated validation of confident-garbage cases.

## Stage 3: results after the approved changes (2026-12-15)

### What changed

All on `sprint`, not deployed:

| Commit | What |
|---|---|
| `c55c1b3` stage 1 | Screen photos kept out of git (R1). A print or fax header's date and time is no longer an appointment (R5). Retake by page (R4). PDF advice, and text PDFs told apart from scanned ones (R7). |
| `9c889f9` stage 2 | Background normalization before the contrast stretch (R2). A deadline whose words don't say what it is for is flagged "please check" (R6). |
| `280af6e` correction | The first stage 2 version also left very dark areas unchanged, a rule the experiment had not measured. Stage 3 showed it broke OCR's page layout: simulated blurry recall fell 38% → 9%, far 96% → 86%, and first letters were lost near the page edge. It was removed, so every area is normalized, as measured. |
| `cde9ebb` stage 3 fixes | Regressions the approved changes caused, each fixed in general form with a test that fails without the fix. (1) OCR's page-edge bar ("Apple gift \|" + "cards") had split "gift cards", turning a scam text into a "benefits stopping" letter. (2) The R6 check flagged a correct overpayment deadline whose list-introducing colon OCR had lost. (3) "Gift card" now also matches OCR's thin-letter misreads ("git cards"); this one was prompted by a single development photo. |

**Unchanged:**
- the 0.75 quality cutoff and every safeguard;
- labels and scoring rules;
- the 32 photos and the owner's original results (nothing in `web/screen-photos/` was modified).

The sealed sets were not opened.

### What these results are

**Development results, not independent evidence.** The simulated photos are drawn from development letters that were used to build the engine. The 32 screen photos have now been used to choose and debug normalization. The first independent check of these changes will be new photos of letters the engine hasn't seen (the owner's printed-paper test), then the sealed run.

**How it was measured:**
- **Recorded baseline:** the readings from before the changes (the 150 simulated photos and the owner's screen-photo readings), scored with the engine as it was before stage 1. Kept as recorded.
- **Final:** new readings through the current app (all 150 simulated photos; all 32 screen photos, read-only), scored with the current engine and the unchanged scorer.

**Two controls separate the effects:**
- **(a) Engine changes alone:** the old readings, scored with the current engine.
- **(b) Same day, normalization off:** a re-read with normalization switched off by an evaluation-only switch (`PHOTO_EVAL_NO_NORMALIZE=1`). It reproduced the recorded baseline's simulated-photo outcomes exactly. So the differences below come from normalization, and this run gives the same-day timing.

**Engine changes alone (control a):**
- No outcome changed in any set or workflow.
- Typed letters are unchanged: 20/10/0/0 as shown, 25/5/0/0 after confirming.
- One improvement: on screen photos with "Continue anyway", the key date was right 4 of 8 times, up from 3 of 8, because the print header's timestamp is no longer the appointment.

### Outcomes

Successful / partial / harmful / sent to retake, recorded baseline → final:

| Set | As shown | "Continue anyway" | After the confirm screen |
|---|---|---|---|
| Typed (30) | 20/10/0/0 → same | — | 25/5/0/0 → same |
| Flat (30) | 15/15/0/0 → 18/12/0/0 | 15/15/0/0 → 18/12/0/0 | 25/5/0/0 → same |
| Tilted (30) | 11/17/0/2 → 10/18/0/2 | 11/19/0/0 → 10/20/0/0 | 20/8/0/2 → 21/7/0/2 |
| Shadow (30) | 14/14/2/0 → 15/14/1/0 | 14/14/2/0 → 15/14/1/0 | 22/7/1/0 → 22/8/0/0 |
| Blurry (30) | 0/0/0/30 → 0/3/0/27 | 0/29/1/0 → 1/27/2/0 | 0/0/0/30 → 2/1/0/27 |
| Far (30) | 9/21/0/0 → 9/19/0/2 | 9/21/0/0 → same | 22/8/0/0 → 23/5/0/2 |
| **Simulated, all 150** | **49/67/2/32 → 52/66/1/31** | **49/98/3/0 → 53/94/3/0** | **89/28/1/32 → 93/26/0/31** |
| Screen (10 letters, 32 photos) | 1/1/0/8 → 1/0/0/9 | 1/9/0/0 → 1/8/1/0 | 2/0/0/8 → 1/0/0/9 |

**Harmful outcomes, one by one:**

| Letter | Workflow | Change | Detail |
|---|---|---|---|
| Shadow D-008 | All three | **Removed** | A required reopen action had been missing. Normalization read the reopen sentence. |
| Shadow D-016 | As shown; "Continue anyway" | Unchanged | The disputed keep-benefits date ([PARTIAL_REVIEW.md](PARTIAL_REVIEW.md)) |
| Blurry D-008 | "Continue anyway" | Unchanged | — |
| Blurry D-002 | "Continue anyway" | **New** | OCR read the scam text's "gift cards" as "oft cards". The app had rejected the photo as unclear, and the person continued. The headline says the letter couldn't be read well and every date is "please check", but the status isn't "caution", so the scoring rules count it as harmful. |
| Screen D-008 | "Continue anyway" | **New** | OCR turned the reopen sentence into "i 1¢ You do ati 30 days of helm 3", so the reopen action is missing. Before, the reading was so poor that the letter came out as "other", which the scorer exempts. The April 14 hearing date attached to "send the papers" is flagged "please check": R6 is working, and the weak-photo flag also applies. Retaking is step 1, and the headline says the letter couldn't be read well. |

In total, harmful outcomes:
- as shown: 2 → 1 (the disputed one);
- after the confirm screen: 1 → 0;
- with "Continue anyway": 3 → 3 on simulated photos, and 0 → 1 on screen photos.

**Exact when the app didn't ask** (as shown; screen with "Continue anyway"):

| Set | Key date | Office phone | Kind of letter | False "we couldn't find…" claims |
|---|---|---|---|---|
| Typed | 20/24 → same | 27/27 → same | 26/26 → same | 1 → 1 |
| Flat | 20/24 → 20/24 | 25/27 → 26/27 | 26/26 → 26/26 | 1 → 1 |
| Tilted | 17/23 → 15/21 | 22/25 → 23/25 | 24/25 → 23/23 | 3 → 2 |
| Shadow | 16/22 → 18/24 | 26/27 → 27/27 | 24/24 → 26/26 | 3 → 2 |
| Blurry | none accepted → 1/3 | none → 2/3 | none → 3/3 | 0 → 1 |
| Far | 20/25 → 18/23 | 25/27 → 23/25 | 26/27 → 25/25 | 2 → 1 |
| Screen, "Continue anyway" | 3/8 → 4/6 | 6/10 → 8/10 | 4/8 → 6/6 | 0 → 0 |

### Text recognition and time

| Set | Share of the letter's words read | Seconds per letter (median): recorded baseline / same day, normalization off / final |
|---|---|---|
| Flat | 99% → 99% | 6.8 / 4.3 / 4.1 |
| Tilted | 96% → 96% | 7.3 / 5.7 / 4.1 |
| Shadow | 96% → 98% | 6.3 / 5.7 / 4.1 |
| Blurry | 38% → 80% | 7.1 / 6.1 / 4.6 |
| Far | 96% → 96% | 6.3 / 5.3 / 3.8 |
| Screen | 52% → 87% | 4.7 / 5.3 / **11.9** |

**How the seconds were measured:**
- End to end, in desktop Chromium on the development laptop: upload, preparation, OCR of every page, and the plan.
- A phone will be slower.
- The recorded baseline ran at another time, under different machine load. The same-day column is the fair comparison.

**Why screen photos are slower and rejected more:**
- Normalization also brightens the bezel, the desk and the room, and OCR reads them as junk words.
- D-027 is an example. It had 1,351 tokens that aren't the letter's words, mostly outside the letter, against 314 before.
- The quality gate counts every word in the frame. D-027's score fell from 0.85 to 0.39, even though 97% of the letter's own words were read with high confidence.
- This is the R2 trade-off predicted above. R3, which would address it, was not approved.

### Every regression (final against the recorded baseline)

**Newly sent to retake.** This is safe, but it means more retakes:
- **Far D-019 and D-023** (as shown, and after confirming). Their quality scores fell from 0.91 to 0.65 and from 0.78 to 0.62. On far photos, normalization lowered OCR's confidence in the letter's own small text: for D-019, the share of its words read with high confidence fell from 95% to 73%.
- **Screen D-027** (as shown, and after confirming): the junk words described above.

**Newly accepted photos.** These are blurry photos, all of which were rejected before:

| Letter | What the plan shows | After confirming |
|---|---|---|
| D-018 (missed interview, Spanish) | The interview date is flagged "please check". The office phone is misread but flagged. **The application date shows as December 22, 2036, with no flag**: OCR read 2026 as 2036. The right shown uses no date. This is an unreliable detail, though not a harmful outcome under the scoring rules. | Successful |
| D-021 (approval; one person denied) | No hearing date, because the letter's date was unreadable. The office phone is flagged. | Successful |
| D-030 (denial) | No hearing date. **It says it couldn't find the office phone, which the letter does have.** | Partial |

**Successful → partial.** In every one of these, the correct fact is flagged "please check", the app asks, or a fact is missing. None shows a confident wrong fact.
- Tilted, as shown and with "Continue anyway":
  - D-001: key date "please check";
  - D-004: asked the kind of letter, no key date, and the office phone misread but flagged;
  - D-018: asked which of two dates;
  - D-019 and D-023: office phone "please check".
- Shadow, as shown and with "Continue anyway":
  - D-006 and D-018: office phone "please check";
  - D-023: no key date.
- Shadow, after confirming: D-022, D-023 and D-027.
- Far, as shown and with "Continue anyway":
  - D-008, D-010 and D-012: key date "please check";
  - D-024: office phone "please check".
- Far, after confirming: D-004.

**Partial → harmful:** blurry D-002 and screen D-008, both with "Continue anyway" (described above).

**Improvements:**
- 41 photo outcomes improved against 40 that got worse.
- Partial → successful: flat D-005, D-017 and D-023; tilted D-003, D-009, D-010 and D-026; shadow D-010, D-014 and D-021; far D-003, D-007, D-014 and D-018.
- Shadow D-008 went from harmful to successful.

### Assessment

- **Safety:**
  - Harmful outcomes fell as shown (2 → 1, the disputed D-016) and after confirming (1 → 0).
  - With "Continue anyway", they rose by one in total (3 → 4 with screen photos), in each case after the app had said the photo was unclear.
- **Reading:** large gains in the hardest conditions (blurry 38% → 80%, screen 52% → 87%, shadow 96% → 98%), with no loss elsewhere.
- **Costs:**
  - Far and tilted photos got slightly worse: 2 far photos newly sent to retake, and more correct dates flagged "please check".
  - Screen photos take about 2.2 times as long, and more are rejected.
  - The blurry photos now accepted give incomplete plans, and one of them shows a wrong date without a flag.
- **Coverage of the earlier experiment:** its "no regression seen" covered only screen, shadow and blurry photos. This full re-run is what found the far and tilted costs.

### Possible next steps (not implemented; each needs approval)

- **N1, engine, small:** mark any date more than about five years in the future "please check", whatever its role (D-018's 2036). It only adds a flag.
- **N2, image preparation:** estimate the background so dense, small text doesn't darken it (for example, from each block's brighter pixels rather than its average). This might recover the far and tilted confidence. Not measured.
- **N3, image preparation:** flatten areas far darker than the page (a bezel, a table) to plain white, with a gradual edge, so they stop producing junk words. This might fix the screen-photo rejections and processing time without touching the gate.
  - Risk: a very deep shadow on the page itself could be flattened.
  - Not measured. It is an alternative to R3, which stays unimplemented, as decided.

## Stage 4: regressions addressed; normalization re-evaluated (2026-12-15)

### What the owner asked

The owner held deployment after stage 3 and approved five items:
1. N1, flagging implausible dates, never correcting them.
2. N2 and N3 evaluated in scratch copies first.
3. Adaptive normalization or a fallback to the original preparation, never choosing an OCR result by its confidence.
4. The new harmful outcomes fixed in general form, with no lists of misspellings.
5. Incomplete OCR must never produce a sure but unsupported deadline or a misleading action.

The owner also set the rule: if normalization can't show a meaningful net improvement without unacceptable safety regressions, recommend releasing without it.

### Engine (`d83d59b`), measured on both pipelines' readings

Every rule below is general. Each one only adds a "please check" or keeps a step without a date, and each has a test that fails without it.

| Rule | Prompted by |
|---|---|
| A date more than five years ahead is "please check". On a photo, so is a year five or more years from the letter's that differs from it in one digit. | Blurry D-018: "2036" |
| On a photo, a deadline counted from a non-standard day count (not 10, 30, 60, 90 or 120) is "please check". | Shadow D-017: "within 90 days" read as "within 50 days" with confidence 88, giving a sure, wrong hearing date in the **original** pipeline |
| On a photo, a date whose leading words were mostly read with low confidence is "please check". | Far D-004: "1 yow ask for fie easing by 12/17/2026" became a sure generic deadline |
| Scams are recognised from several independent tactics: app-store card payment, card codes, card number with PIN, and unlock fees. This replaces `cde9ebb`'s "git cards" pattern. | D-002 lost "gift" in two photos. Now all 13 D-002 readings are scams, and the 407 other readings gain no scam score. |
| Unmarked or unreadable check boxes ("[ ] You did not provide…") are not evidence. | D-022: an income denial got a paperwork flag and interview steps |
| On a photo, a paperwork denial without readable reopen wording keeps an undated step: "your letter may let you reopen". An adverse action with a keep-benefits right but no readable date keeps its decision step. | Screen and shadow D-008: reopen lost. Tilted and far D-004 and D-024: keep-benefits step lost. |

**Measured against the previous engine on the same readings:**
- Nothing got worse, in either pipeline.
- **Original pipeline:** shadow D-008 went from harmful to partial as shown, and to successful after confirming.
- **Normalized pipeline:** the two new stage 3 harms, blurry D-002 and screen D-008 with "Continue anyway", are no longer harmful.
- **Typed letters:** unchanged.

The scorer doesn't count dates shown as sure that aren't in the letter. So a further check (`photo-runs/.../tools/support.mts`) compares every photo plan with the plan made from the letter's clean text. With the new engine there are none, in either pipeline, in any workflow. The original pipeline had one, D-017.

### Normalization variants (scratch copy of the app, final engine, all 150 simulated and 32 screen photos)

**The variants:**
- **N2:** the background is estimated from the brighter pixels of each block.
- **N3:** areas far darker than the paper are flattened: below 30% of the paper level they become flat, and up to 50% they are blended.
- **N3b:** the same, with a wide margin: 20–30%.
- **Adaptive:** a page is normalized only when its light is uneven. The measure is the share of paper-bright area that is dim, at a threshold of 0.25. It uses only the image's own lighting, never the OCR result. On these photos, only the shadow condition and the screen photos qualify.

**The fidelity check:** the copy reproduced the app's readings exactly, with normalization both on and off.

Simulated photos (150) and screen photos (10 letters), successful / partial / harmful / sent to retake:

| Pipeline | As shown | "Continue anyway" | After confirming | Screen, as shown | Screen, after confirming |
|---|---|---|---|---|---|
| **Original** | 49/68/1/32 | 49/99/2/0 | 90/28/0/32 | 1/1/0/8 | 2/0/0/8 |
| Unconditional (stage 3) | 52/66/1/31 | 53/95/2/0 | 93/26/0/31 | 1/0/0/9 | 1/0/0/9 |
| N2 | 50/71/0/29 | 51/97/2/0 | 90/31/0/29 | 1/0/0/9 | 1/0/0/9 |
| N2 + N3 | 52/67/0/31 | 54/95/1/0 | 88/31/0/31 | 1/6/0/3 | 6/1/0/3 |
| N3 | 55/65/0/30 | 56/93/1/0 | 93/27/0/30 | 1/6/0/3 | 6/1/0/3 |
| N3b (wide margin) | 52/66/1/31 | 53/95/2/0 | 91/28/0/31 | 1/6/0/3 | 6/1/0/3 |
| Adaptive, N3 | 51/67/0/32 | 51/98/1/0 | 90/28/0/32 | 1/6/0/3 | 6/1/0/3 |
| Adaptive, N3b | 49/68/1/32 | 49/99/2/0 | 89/29/0/32 | 1/6/0/3 | 6/1/0/3 |

**Accuracy when the app didn't ask** (simulated, as shown):

| Pipeline | Key date | Office phone | Kind of letter |
|---|---|---|---|
| Original | 73/94 | 98/106 | 100/102 |
| Unconditional | 72/95 | 101/107 | 103/103 |
| N3 | 72/98 | 101/108 | 105/106 |
| N3b | 71/96 | 100/107 | 104/104 |
| Adaptive, N3b | 74/95 | 99/106 | 101/103 |

**Harmful outcomes, all workflows:**
- **Original, unconditional and N3b:** 3. These are the disputed D-016 twice, and blurry D-008 with "Continue anyway", which predates this work.
- **N3:** 2, with screen D-008 with "Continue anyway" in place of D-016.
- **N2:** 3, including a new one: blurry D-013 with "Continue anyway".

**Text read:** blurry 38% → 80% and screen 52% → 86–87% with any normalization. Shadow 96% → 98–99%. Flat, tilted and far are unchanged.

**Median seconds per letter:** original 4.3–6.1 on simulated photos and 5.3 on screen. With N3, 3.4–4.1 and 3.3. With unconditional normalization, screen photos took 11.9. N3b's timings were taken under machine load and are not comparable.

**Safety findings that decide it:**
- **N3 flattens real letter text.** On the low-light screen photos, letter words read with high confidence sat at 42–49% of the paper level, inside N3's 30–50% zone. Examples: D-013's heading "PROOF TO SEND WITH YOUR APPLICATION", and D-016's instructions ("Send us your renewal form…"). On the shadow photos, the dimmest letter words sat at 52%.
  - Flattened text produces no low-confidence words, so the quality gate can't notice that it is gone.
  - A scene slightly darker than these photos would lose text silently.
- **The screen-photo gains of N3, N3b and both adaptive variants come from removing junk the gate counted.** Junk tokens fell from 8,724 to 2,932, so more screen photos pass. This works much like R3, which was declined.
  - The newly accepted plans include a confidently misread notice date: D-026, "January 29" read as "January 28" with confidence 94, under N3b.
  - They also include the browser's print-header date shown as a sure "other" date (D-018).
- **N2 and N2+N3 produced a sure wrong notice date** on a tilted photo (D-009).
- **On photos of paper, the variants with a safe margin equal the original.** That holds for N3b and adaptive N3b. The variant with gains, N3, is the one with the thin margin. Unconditional normalization costs two far photos and slows screen photos to 2.2 times the time.

### Decision: release without normalization (`0642437`)

Following the owner's rule, photo preparation returns to the original, as live: rotation, size, grayscale, contrast stretch. `normalize.ts` is removed and kept in history.

**The release candidate against the recorded baseline (every change):**
- Typed letters, and simulated flat, tilted, blurry and far photos: identical in all three workflows.
- Simulated shadow: D-008 goes from harmful to partial as shown (14/14/2/0 → 14/15/1/0) and with "Continue anyway", and to successful after confirming (22/7/1/0 → 23/7/0/0).
- Screen photos: unchanged as shown and after confirming. With "Continue anyway", the key date is right 4 of 8 times, up from 3 of 8 (the print-header timestamp is no longer the appointment).
- Text read and photo time: as the original.
- Worse: none.
- False "we couldn't find…" claims: unchanged (9 on simulated photos as shown, 1 typed).
- Sure dates not in the letter: 0, down from 1 (D-017).

**Verification run of the committed build:**
- It read all 150 simulated photos and the 32 screen photos.
- All 160 readings have the same text as the original-pipeline readings, so its outcomes are exactly those above.
- Median seconds per letter, end to end on a quiet machine: 4.3–5.7 on simulated photos and 3.4 on screen photos.
- Earlier same-day runs measured 4.3–6.1 and 5.3. The difference is machine load.

**Kept from stages 1–3 (the interface and engine changes):**
- print and fax headers are not appointments;
- retake by page;
- PDF advice, and text PDFs told apart from scanned ones;
- the unclear-purpose flag;
- the page-edge bar and lost-colon fixes;
- everything above.

**To revisit only with independent evidence:** adaptive normalization with the wide margin, tested on real printed-paper photos that were not used to design it. Its threshold and margin were chosen on these development photos.

### The owner's decision and the deployment (2026-12-15)

**The owner's decision:** deploy `0642437` without normalization. Normalization is excluded because **its benefits did not justify its safety risks**. It was deployed and verified on 2026-12-16 at 04:11 UTC ([DEPLOY.md](../../docs/DEPLOY.md)). The OCR optimization phase is complete for this hackathon release. There will be no further OCR experiments unless testing finds a critical issue.

**Remaining harmful outcomes, retained.** These are the release candidate's, under the unchanged labels and scoring rules, across 30 typed letters, 150 simulated photos and 10 screen letters in every workflow:
- **Shadow D-016,** as shown and with "Continue anyway". The plan shows a sure keep-benefits date (December 31, 2026). The label gives none, because the letter's rule is "whichever is later". Disputed, and still counted as harmful.
- **Blurry D-008, with "Continue anyway"** (after the app said the photo was unclear). The reopen action is missing because the damaged reading is classed as a request for papers.
- **None** as shown or after confirming apart from D-016, and none in typed letters.

**These are not independent evidence of safety.**
- All results here come from the 30 synthetic development letters, which were used to build the engine.
- The 32 screen photos were used to design and debug the variants.
- Zero harmful in a small development sample does not establish safety. The sealed set and the owner's printed-paper photos are the independent checks still to come. (Update, 2026-12-22: the sealed set was run on typed text, with [harmful errors on 3 of 50 letters](README.md#sealed-result-2026-12-22-held-out). It wasn't run on photos.)

**Kept for future research:**
- **Scores:** for every pipeline, including the recorded baseline, in [photo-runs/2026-12-15/](photo-runs/README.md).
- **Readings:** local, in `web/photo-runs/` (not in git).
- **Variant code:** `photo-runs/2026-12-15/tools/variants.ts`, which covers N2, N3, N3b and the lighting statistics.
- **The app's unconditional version:** `git show 280af6e:web/src/ingest/normalize.ts`, with its integration in `cde9ebb:web/src/ingest/image.ts`.
