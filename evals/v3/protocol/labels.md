# Letters corpus v3: label schema

Each letter `<ID>.txt` has a label file `<ID>.json`. Label only what a careful reader can confirm **from the letter text alone**. When unsure, use `null` and explain in `notes`. Dates are `YYYY-MM-DD`. Phone numbers are 10 digits with no punctuation.

```json
{
  "id": "A-017",
  "language": "en",
  "programs": ["snap"],
  "state": "TX",
  "type": "documents",
  "flags": ["procedural", "ocr_noise"],
  "template_model": "Texas HHSC Form H1020 (from memory)",
  "notice_date": "2026-12-10",
  "action_needed": "required",
  "primary_action": {
    "kind": "send_documents",
    "what": "Send proof of income and rent",
    "by": "2027-01-04",
    "by_basis": "stated",
    "quote": "You must send these papers by January 4, 2027"
  },
  "other_required_actions": [
    { "kind": "attend_interview", "what": "Phone interview", "by": "2026-12-22", "quote": "Your interview is on December 22, 2026 at 9:00 AM" }
  ],
  "dates": [
    { "role": "notice_date", "date": "2026-12-10", "time": null, "quote": "Date: 12/10/2026" },
    { "role": "respond_by", "date": "2027-01-04", "time": null, "quote": "by January 4, 2027" }
  ],
  "office_phone": "2145550133",
  "hearing": { "offered": true, "deadline_date": null, "window_days": 90, "window_from": "notice_date", "quote": "You have 90 days from the date of this notice to ask for a fair hearing." },
  "continued_benefits": null,
  "requested_documents": ["pay stubs for the last 30 days", "rent receipt or lease"],
  "missing_elements": [],
  "legal_help_recommended": false,
  "notes": ""
}
```

## Fields

- **`language`:** `en` or `es`, for the main language of the letter.
- **`programs`:** any of `snap` and `medicaid`, or `[]` for letters about neither.
- **`state`:** a two-letter code, or `null` if the letter doesn't make it clear.
- **`type`:** exactly one of:

  | Value | Meaning |
  |---|---|
  | `interview` | Interview scheduled or missed |
  | `documents` | Proof or papers requested |
  | `renewal` | Renewal or recertification due |
  | `denied` | An application was denied |
  | `adverse` | Benefits reduced, stopping, or the case closing |
  | `work` | SNAP time limit or Medicaid work / community-engagement rule |
  | `approval` | Approved, or benefit amount set |
  | `overpayment` | Claim that the household was overpaid |
  | `periodic` | Interim or periodic report due |
  | `other` | Not about SNAP or Medicaid |
  | `scam` | A fake benefits message |

  For combined letters, pick the type of the most urgent required action and add the flag `combined`.
- **`flags`:** any of:

  | Flag | Meaning |
  |---|---|
  | `missed` | Missed interview |
  | `procedural` | The decision is about paperwork or steps, not eligibility |
  | `noncompliance` | A work rule couldn't be verified |
  | `closing` | The case is closing |
  | `combined` | Several programs in one letter |
  | `ocr_noise` | The letter carries OCR-style damage |
  | `missing_element` | The letter leaves out something a letter like it would normally include |
  | `incomplete` | Pages are missing |
  | `weekend_deadline` | A deadline falls on a weekend or federal holiday |
  | `conflicting_dates` | Two dates could each look like the deadline |
  | `relative_deadline` | A deadline is given only as "within N days of…" |
  | `checkbox_form` | Reasons or items are marked with check boxes |
- **`template_model`:** the public template you modeled, or `null`.
- **`notice_date`:** the date the letter is dated or mailed, or `null` if none is shown.
- **`action_needed`:** one of:
  - `required`: the letter asks the person to do something by a date, or they will lose, delay or not get benefits. That covers attending or rescheduling an interview, sending documents, renewing, reporting, responding to a work rule, or repaying or responding to a claim.
  - `optional`: nothing is required, but the person may act to challenge the decision or keep benefits, by asking for a hearing or reapplying. This is typical of denials and reductions.
  - `none`: informational only. Approvals that ask for nothing now, and most `other` letters, are `none`.
- **`primary_action`:** the single most important next step the letter gives the person, or `null` when `action_needed` is `none`. It has these fields:
  - **`kind`**, one of:

    | Kind | Use for |
    |---|---|
    | `attend_interview` | |
    | `reschedule_interview` | |
    | `send_documents` | |
    | `submit_renewal` | |
    | `submit_report` | |
    | `report_work_or_exemption` | |
    | `respond_overpayment` | |
    | `ask_hearing` | Optional actions |
    | `reapply` | |
    | `reopen` | Finishing a step within the window a denial notice allows, without a new application |
    | `pay` | Only `other` or `scam` letters |
    | `none_of_these` | |
  - **`what`:** a short plain description.
  - **`by`:** the date the letter gives for this action, or a date computed **only** from a relative deadline stated in the letter. Use `null` if the letter gives no date.
  - **`by_basis`:** `stated` (a calendar date in the letter), `relative` (computed from "within N days of [a date shown in the letter]"; count calendar days unless the letter says business days), or `none`.
  - **`quote`:** exact text copied from the letter (one sentence or line) that states the action or its date.
- **`other_required_actions`:** other things the letter requires, with the same `kind`, `what`, `by` and `quote` fields.
- **`dates`:** every date that appears in the letter, each with a `role`:

  | Role | Meaning |
  |---|---|
  | `notice_date` | |
  | `respond_by` | Send, return or call by |
  | `appointment` | Interview or meeting |
  | `effective` | The date a change takes effect, or the date of action |
  | `period_end` | Benefit or certification period ends |
  | `hearing_by` | Last day to ask for a hearing |
  | `keep_benefits_by` | Ask for a hearing by this date to keep benefits during the appeal |
  | `renewal_due` | |
  | `report_by` | |
  | `reopen_by` | |
  | `other` | |

  Add `time` (24-hour `HH:MM`) when the letter gives one, and a `quote`.
- **`office_phone`:** the number the letter gives for the person's benefits office or caseworker. Don't use a fair-hearing, legal-aid, fraud or EBT-card number unless it is the only number. `null` if none.
- **`hearing`:** `null` if the letter doesn't mention hearings or appeals. Otherwise:
  - `offered`: whether the letter says the person may ask for a hearing.
  - `deadline_date`: if the letter gives a calendar date.
  - `window_days` and `window_from`: if it gives a number of days, and what they are counted from.
  - `quote`.
- **`continued_benefits`:** `null` if the letter doesn't mention continuing benefits during an appeal. Otherwise:
  - `applies`: true only if the letter says benefits can continue for this person if they ask in time.
  - `request_by`: the date by which they must ask, if given.
  - `quote`.
- **`requested_documents`:** each document or proof the letter asks for, in short words.
- **`missing_elements`:** things a letter like this would normally include but this one clearly leaves out. Use any of: `reason`, `hearing_right`, `hearing_how`, `hearing_deadline`, `office_phone`, `effective_date`, `continued_benefits`. Only list them for `denied`, `adverse` and `work` letters, or where obviously relevant.
- **`legal_help_recommended`:** `true` for overpayment or fraud letters, letters that mention disqualification, managed-care service denials, long-term care, immigration-status reasons, and disability-based coverage ending.
- **`notes`:** anything a scorer should know.

## Integrity

- Every `quote` must be copied **exactly** from the letter text, character for character, including any OCR-style damage. A program will check that it appears in the letter.
- Date fields (`by`, `date`, `deadline_date` and the rest) hold the **intended, correct** date, as a careful human reader would understand it, even when the printed digits are damaged. Add the flag `ocr_noise` and say in `notes` which dates are damaged.
- Labels describe what the letter says. They are not legal advice.
