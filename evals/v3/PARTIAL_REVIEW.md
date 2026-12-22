# Partial outcomes, reviewed one by one (2026-12-15)

The owner asked why only 19 of 30 typed letters and 45 of 150 photos were fully successful. This review looks at every partial outcome on the development set and sorts it into one of five kinds:

1. **Necessary confirmation.** The app asks or flags because the letter or photo really is uncertain: damaged print, a missing year, two candidate dates, low-confidence digits, or a letter that is two kinds at once.
2. **Unnecessary uncertainty.** The app asks or flags although the letter is clear.
3. **Design choice.** The plan's key date is an earlier real deadline than the label's, or a scam's fake deadline is deliberately not shown as one.
4. **Incomplete extraction.** A fact is missing or misread.
5. **Missing action.** A required step is absent. This is harmful (H2), so it is never just "partial".

The reasons come from the engine's own record for each flag (`checkReasons`), not from guesswork. Development letters only; the sealed sets were not opened.

Scoring definitions are in [README.md](README.md). "After confirming" means `eval.ts --confirm`: a person who completes the confirm screen truthfully from their own letter.

## Typed letters: all 10 partial outcomes

| Letter | Why partial | Kind | After confirming |
|---|---|---|---|
| D-002 | A scam's "pay by Dec 18" is not shown as a deadline | Design choice | Partial (by design) |
| D-004 | Key date is the keep-benefits date (Dec 17), before the hearing date the label names (Mar 4). The hearing step has the right date | Design choice | Partial (by design) |
| D-011 | Same: keep-benefits (Jan 21) before the hearing (Mar 9) | Design choice | Partial (by design) |
| D-013 | The renewal date is printed "l2/15/2026" (damaged), and a second date competes | Necessary confirmation | Successful |
| D-015 | An electric shut-off notice, not a benefits letter. Several dates compete, and "call us before Dec 14" (by Dec 13) is an earlier real deadline than "pay by Dec 14" | Necessary confirmation + design choice | Successful |
| D-016 | A closure for not renewing, so it is two kinds of letter. The keep-benefits date is counted from the letter's date ("within 10 days from the date you get this notice"), because the receipt date is unknown | Necessary confirmation. The counted date (Dec 17) is earlier than the true one (Dec 30), so it is safe but imprecise | Partial (no printed date to confirm; see the disputed D-016 note in README) |
| D-025 | "Tuesday, January 12" has no year | Necessary confirmation | Successful |
| D-027 | The deadline is printed "Novernber 3O, 2026" (repaired) | Necessary confirmation | Successful (after the twin-date fix below) |
| D-028 | Keep-benefits (Mar 8) before the hearing (Apr 23) | Design choice | Partial (by design) |
| D-029 | A renewal that also sets an interview (two kinds); its date is printed "Jan uary 18" | Necessary confirmation | Successful |

D-001 was partial until this review: "RENEWAL DUE DATE: January 15, 2027" was flagged as a weak cue. That was **unnecessary uncertainty**, and it is fixed.

## Photos: partial outcomes by kind

Letter-and-reason pairs per condition. A letter can have more than one reason, so columns can add up to more than the number of partial letters.

| Kind | Flat | Tilted | Shadow | Far |
|---|---|---|---|---|
| Necessary confirmation | 14 | 13 | 12 | 21 |
| Unnecessary uncertainty | 0 | 0 | 1 | 0 |
| Design choice (earlier real deadline first) | 4 | 5 | 5 | 5 |
| Design choice (scam deadline not shown) | 1 | 1 | 1 | 1 |
| Incomplete extraction | 3 | 8 | 4 | 7 |

**Necessary confirmations on photos** are mostly OCR uncertainty:
- dates and phone numbers under low-confidence words;
- repaired print;
- the office number flagged (10 letters on far photos, where OCR confidence is lowest).

The confirm screen resolves these. Photo letters now also confirm the number to call.

**The one remaining unnecessary flag** is shadow D-010: a date's cue word damaged by the shadow. Confirming resolves it.

**Incomplete extraction on photos**, letter by letter:

| Condition, letter | What was lost | Does the action still reach the person? |
|---|---|---|
| Flat D-016, far D-016 | As typed: the keep-benefits date is counted from the letter's date | Yes, flagged "please check" |
| Flat, tilted and far: 1–3 letters each | The office number misread | Yes: flagged, and checked on the confirm screen |
| Shadow and far D-014 | The letter's own date read, but not recognized as the letter's date, so "request a hearing within 30 days of the date of this notice" has no date | The hearing step is there **without a date**. Nothing wrong is shown, but a deadline is missing. **Open** |
| Shadow D-021 | "Date:" read as "pate:", with the same effect on "within 30 days from the date of this notice" | The hearing step is there without a date. **Open** |
| Tilted D-025 | An interview letter read as "other" | Yes: "Be ready" with the interview date (flagged) |
| Far D-029 | A renewal-and-interview letter read as an interview, without asking | Yes: the renewal steps are included as well |
| Tilted D-027 | "bY NovernbeX 30, 2026": the month word garbled | Was silently lost; **now reported**, with a "find this date in your letter" step |
| Tilted D-029, far D-003, far D-027, shadow D-017 | A day or month destroyed ("January al 2027", "January $5, 2027") | Reported, and now each keeps its step: interview or deadline |

**Formerly open, now handled by asking (owner's review, 2026-12-15):** when a photo loses what the letter's own date is, a deadline counted from it ("within 30 days of the date of this notice") had no date.
- Now the plan keeps the letter's words for that deadline ("Your letter gives a deadline counted from the date it was written, and we couldn't find that date: …").
- The confirm screen asks for the date printed on the letter, and the deadline is counted from the person's answer.
- Nothing is guessed, and header-guessing was not tuned on these photos.

## What changed because of this review

| Fix | Kind it addressed | Test |
|---|---|---|
| An interview or deadline whose date the photo destroyed keeps its step, without a date. Its kind comes from word stems and a time after the date, since the damage reaches the words ("Your interviey is scheduleq for:") | Missing action (tilted D-029, the remaining genuine harmful outcome) | `photo.test.ts` |
| A garbled month word ("NovernbeX 30, 2026") is reported, never guessed | Silent extraction loss (tilted D-027) | `photo.test.ts` |
| Confirming a date printed twice for one purpose confirms both copies, but only true twins ("before Dec 14" is not "by Dec 14") | A date the person had just confirmed reappeared as "please check" (D-027) | `review.test.ts`; mutation-checked |
| "RENEWAL DUE DATE:" wins a tie with the generic "due date" label | Unnecessary uncertainty (D-001) | `review.test.ts` |
| Answering the kind of letter keeps the steps for the other thing the letter clearly asks | After answering "renewal", a renewal with an interview lost "Be ready for your interview" and kept only a generic dated step | `review.test.ts` |

**A mistake caught by this review:** the first version of the twin-date fix treated "call us before December 14" as the same date as "pay by December 14". The confirm simulation showed it: D-015 became harmful after confirming. The rule now requires the same "before" meaning, and a regression test fails if that check is removed.

## Does completing the confirmation give a correct and complete plan?

Measured as a careful person who reads their own letter. It is not a claim about every person: someone who presses "Yes" without looking accepts whatever is shown, which is the "as shown" measure.

| | Typed | Flat | Tilted | Shadow | Far |
|---|---|---|---|---|---|
| Successful after confirming | **25/30** | **25/30** | 20/30 (2 sent to retake) | 21/30 | 22/30 |
| What remains partial | 4 design choices, 1 scam | same 5 | design choices, extraction gaps | design choices, the open D-014/D-021 gap | design choices, reported damage |

What the simulated person had to do (typed / flat / tilted / shadow / far):

| Action | Typed | Flat | Tilted | Shadow | Far |
|---|---|---|---|---|---|
| Confirmed the key date | 26 | 26 | 21 | 23 | 23 |
| Chose between two dates | 2 | 2 | 2 | 4 | 2 |
| Corrected a date | 0 | 0 | 1 | 0 | 1 |
| Corrected the number to call | — | 2 | 3 | 0 | 1 |
| Answered the kind of letter | 3 | 3 | 2 | 3 | 2 |

**So:** for clear letters and good photos, the confirm screen turns nearly every partial outcome into a complete plan. Corrections are rare, and when needed the screen asks for them. What confirmation cannot fix:
- the design choices, which are deliberate;
- a date the photo lost entirely, where the plan says so;
- the open D-014/D-021 gap.
