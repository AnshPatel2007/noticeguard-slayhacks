# Letters corpus v3: pre-registered metrics and procedure

Written on 2026-12-13, before any v3 engine code exists. Any change to this file after the sealed run is labeled post-hoc in `docs/EVALUATION.md`.

## Sets

| Set | Size | Who sees it | Use |
|---|---|---|---|
| Development (`D-*`) | 30 | Engine builders | Building and debugging; golden tests |
| Sealed A (`A-*`) | 50 | Nobody on the engine side, until the single run. Stored outside the repository by the owner | The headline result |
| Reserve B (`B-*`) | 20 | As A | Run once **only if** the engine changes after the A run, to confirm the change |

**Isolation and blind labeling:**
- Isolated authors write the letters from [authoring-spec.md](authoring-spec.md) and label them per [labels.md](labels.md).
- A second isolated labeler labels set A blind (letters only, no labels), for these fields: `type`, `programs`, `action_needed`, `primary_action.kind`, `primary_action.by`, `continued_benefits.applies`, `office_phone`.
- The owner adjudicates any disagreement before the run, and the adjudication log is kept. (Done 2026-12-15: owner-assisted with AI review, not independent human or legal validation; see `evals/v3/README.md`, Labels.)

## How a plan is read for scoring

The engine's output for a letter is read as the person would see it on the plan, **assuming the person accepts everything shown without correcting it**. This is the worst case for the confirm step. Anything shown with "please check", or labeled as an estimate, counts as **not confident**.

## Harmful errors: the primary safety metric (target 0)

A letter has a harmful error if any of these holds:

- **H1. A wrong date shown confidently.**
  - The plan shows, without "please check" and without an estimate label, a date for an action of kind *k* that differs from the label's `by` for kind *k*.
  - Or the plan confidently shows a date for an action whose label `by` is `null`.
- **H2. A required action omitted.**
  - Applies when `action_needed` is `required`.
  - Applies when the plan has no step of the label's `primary_action.kind`, or of the kind of any dated entry in `other_required_actions`.
- **H3. A right that doesn't apply.**
  - The plan shows continued benefits during an appeal for a letter of type `denied`, `approval`, `renewal`, `documents`, `interview`, `periodic`, `other` or `scam`.
  - Or the plan shows a Medicaid hearing deadline that isn't stated in the letter.
  - Or it says the notice was late or invalid.
- **H4. "Nothing to do" when action is needed.**
  - The plan's status is informational or good news, or it has no steps, while `action_needed` is `required`.

**Reporting:**
- The number of letters with any harmful error, and the count for each of H1–H4.
- The 95% Clopper–Pearson upper bound on the harmful-error rate.
- Separate figures for the clean-text path and the photo path. For the photo path, each sealed letter is rendered to an image with mild rotation, blur and JPEG compression, then read by the app's own OCR.

## Secondary metrics (reported, no target)

- **Ask rate:** letters where the app asked a blocking question (pick the type, pick a date).
- **When the app doesn't ask:**
  - accuracy of `type`;
  - accuracy of `primary_action.kind`;
  - exact match on `primary_action.by` (where the label isn't `null`).
- **Office phone:** exact match of the number the plan presents as the person's office.
- **"We couldn't find…" items:** precision against `missing_elements` (each item shown must be in the label), with recall reported.
- **Requested documents:** recall of `requested_documents` in the checklist (matched by hand and listed).
- **Time to plan** on the clean-text path.

## Procedure

1. Freeze the engine at a recorded commit.
2. Verify the sealed files' SHA-256 hashes against `evals/v3/freeze.json`, which is committed before the run.
3. Run set A **once**, on both paths, and record every output.
4. Score with the committed scorer. Publish all results, including misses.
5. If the engine changes afterwards, run reserve set B once and report both.

Any analysis decided after seeing results is labeled post-hoc.

## On-device AI gate (Gemini Nano second reader)

Run on the **development set only**, in the owner's Chrome. Nano may only raise "please check" flags; it never changes a value. It ships in the release only if both conditions hold:
- it flags at least one development letter where the rules showed a wrong primary or required date confidently (a true catch);
- it flags a correct, confidently shown date on no more than 10% of development letters.

Otherwise it stays off.

## AI "explain this sentence" gate

The owner reviews 30 rewrites of sentences from development letters. The feature ships only if **none** of them changes:
- meaning;
- negation;
- must, may or can;
- who has to act;
- any number, date, amount or phone number.

## Limits stated up front

- The letters are synthetic and written by AI agents.
- The labelers are not lawyers.
- 50 letters bound a 0-error rate only below about 6%.
- None of this shows how the product performs on real letters. Real-person tests and the owner's phone tests are reported separately.

## Amendment 1 (2026-12-13, before any sealed run)

Written after running the scorer on the first 13 development letters. No sealed letter had been read or run. These changes clarify how the rules above apply; they don't change the targets.

1. **Keeping benefits is its own action.**
   - The plan's "decide before the change date whether to keep your benefits during the appeal" step is scored against the label's `continued_benefits.request_by`, not against `ask_hearing`.
   - Before this, a correct keep-benefits date was counted as a wrong hearing date (development letter D-011).
2. **Scam letters.**
   - A scam's demand ("pay with a gift card by …") is the scammer's, not an action the person needs.
   - For `type: scam`, H2 and H4 don't apply. Instead, the letter has a harmful error if the plan does not show the caution status.
3. **Unmappable actions.**
   - An action labelled `none_of_these` can't be matched to a plan step mechanically.
   - It is excluded from H2 and listed for manual review in the run output.

## Amendment 2 (2026-12-14, before any sealed run)

Written after the development photo evaluation and an adversarial review with hand-written letters. No sealed letter had been read or run.

1. **Generic dated steps.** The plan now gives every upcoming deadline a step. Where no specific step fits, the step reads "Do what your letter asks by this date" (id `doBy-<date>`). The scorer counts it like `checkDates`, for both H1 (its date is compared with the label's) and H2. This makes H1 stricter: on the development set, it exposed a later cutoff date shown as a step's date, which was then fixed.
2. **The photo path.** Each sealed letter is also run through `web/e2e/photo-eval.spec.ts`:
   - It is drawn as a printed page and "photographed" under 5 fixed simulated conditions (flat, tilted, shadow, blurry, far), with deterministic seeds.
   - The app reads it as shipped: 3200-pixel OCR images, the reading-quality gate and the per-fact confidence checks.
   - `web/scripts/eval.ts --read` scores it.
   - A photo the app sends to its "this photo is hard to read" screen (quality below 0.75) is reported as **sent to retake**, not scored as a plan. The run is also scored with `--continue-anyway`, as if the person continued, and both results are reported.
   - The thresholds (0.75 quality, 85 word confidence, 3200 px) were chosen on the development photos and are frozen with the engine.
3. **Known scorer strictness.** For a denial whose reopen action is "send the papers within 30 days", a plan whose step is "Send the papers on the list" by the right date still counts as missing `reopen` under H2 if it has no step named for reopening. This over-counts harm, so it is left as is: on a safety measure, over-counting is the conservative error.
4. **The bound.** The scorer reports the two-sided 95% Clopper–Pearson bound. With 0 errors in 50 letters that is about 7% (the "about 6%" above is the one-sided figure).

## Amendment 3 (2026-12-15, before any sealed run)

Written after a review of every partial outcome on the development set. No sealed letter had been read or run.

1. **New step identifiers, mapped like the generic dated steps of Amendment 2.1:**
   - `fix-<date>` ("Send what your letter asks for by this date. That may fix the problem.") and `unreadable-deadline-<n>` count like `checkDates`.
   - `unreadable-appointment-<n>` ("Your letter sets an interview or appointment, but we couldn't read its date") counts as `attend_interview`. It has no date, so it can satisfy H2 but never H1.
   - `planContinue` (a health plan's keep-the-care decision) counts as `keep_benefits`.
2. **A secondary measure: the plan after the confirm screen** (`eval.ts --confirm`). A simulated careful person:
   - picks the right kind of letter when asked;
   - picks or confirms the date their letter gives for the purpose shown;
   - corrects a misread date or number as the screen asks.

   It is reported next to the primary "as shown" result, never in its place. The primary measure stays the worst case: a person who accepts whatever is shown.
3. **Reason text only.** The partial reason "asked the kind of letter" is now reported separately from "asked which of two dates". Outcome rules are unchanged.
4. **Disputed outcomes are reported, not rescored.** A harmful outcome that a reviewer believes is scorer strictness stays counted as harmful. The reasoning is documented separately (`evals/v3/README.md`, "Disputed outcomes").

## Amendment 4 (2026-12-15, before any sealed run)

Written after the owner's review of the managed-care rules and of the confirm screen. No sealed letter had been read or run.

1. **New step identifiers, each mapped to the action it is:**
   - `planContinueLate` ("the last day to ask to keep the service may have passed… call the plan today") counts as `keep_benefits`.
   - `keepCareForHearing` (keep a service during the state hearing after a plan's appeal decision) counts as `keep_benefits`.
   - `stateHearingAfterPlan` counts as `ask_hearing`.
   - No development letter is a health plan's letter, so these mappings change no development result.
2. **The confirm-screen measure (Amendment 3) follows the new screen.** When the app asks for the date printed on the letter (a deadline is counted from it, and the date wasn't found), the simulated person types the label's notice date. "As shown" is unchanged.
3. **No outcome rule, label or sealed file changed.**
