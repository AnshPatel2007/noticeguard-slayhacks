# Letters corpus v3: authoring spec

This spec is for the **isolated authors** of the v3 evaluation letters. It describes the letters real people receive about SNAP (food assistance) and Medicaid (health coverage) in the United States. It says nothing about how any software reads them, and authors must not look at any software in this repository.

## Your role and separation rules

- You are writing realistic, **fictional** benefit letters plus a label file for each.
- **Read only these files:** this spec, [labels.md](labels.md), and your own output folder.
- **Do not open:** `web/`, `frontend/`, `backend/`, `data/`, `docs/`, `evals/v1`, `evals/v2`, or any other `evals/v3` subfolder you were not assigned.
- Never use a real person's details:
  - Names, addresses and case numbers are invented.
  - Every phone number uses the reserved fictional exchange: `(NXX) 555-0100` through `(NXX) 555-0199`, for example `(718) 555-0142`.
  - Web addresses use `.example` domains or a real agency's public home page only.

## What makes these letters realistic

Real benefit letters vary a great deal. Vary them on purpose:

| Dimension | Range |
|---|---|
| Format | Narrative letter; form with check boxes (`[X]` or `☒` marked, `[ ]` or `☐` unmarked); table or grid of dates and amounts; short portal or online-account message; multi-page letter with a separate "Your rights" page |
| Agency voice | Formal legal language, plain language, or a mix; long paragraphs; ALL-CAPS headings; boilerplate rights sections that mention hearings, deadlines and "if" situations that may not apply |
| Program names | State names as well as federal ones: CalFresh and Medi-Cal (CA), Basic Food and Apple Health (WA), FoodShare and BadgerCare Plus (WI), MassHealth (MA), TennCare (TN), AHCCCS and Nutrition Assistance (AZ), Health First Colorado (CO), NJ FamilyCare (NJ), Food Assistance (FL, MI), SNAP, food stamps, Medicaid, Medical Assistance |
| States | Spread letters across at least 12 states. Use plausible agency and office names, such as a county department of social services or human services, or a state health care authority. |
| Dates | Notices dated between **Nov 15, 2026 and Feb 28, 2027**. Deadlines and appointments fall within about 120 days of the notice date. |
| Date forms | "January 8, 2027", "Jan. 8, 2027", "01/08/2027", "1/8/27"; a date with a weekday ("Friday, January 8, 2027"); a date without a year where a real letter might omit it; relative deadlines ("within 10 days of the date of this notice"); dates inside tables |
| Language | Mostly English. Some letters include a Spanish help line ("Si necesita ayuda en español, llame al…"). **About 1 in 15 letters is entirely in Spanish.** |
| Length | From 4 lines (portal message) to about 2 pages |

**Model letters on real public templates where you can.** Many state agencies publish their notice forms and samples. If you can browse the web, look at 2–3 public notice templates or samples for your assigned states and imitate their structure and wording, with fictional details. Record what you modeled in your `SOURCES.md` (template name or number, agency, URL if any, and "from memory" if you used no source). At least **1 in 5** of your letters should be modeled on a named public template.

## Letter types to write

Write each type for the program(s) shown. Most types matter for both programs, so vary which one you pick.

1. **Interview** (SNAP): an interview is scheduled (date, time, phone or in person); or a "missed interview" notice that says the household must reschedule.
2. **Documents requested** (SNAP or Medicaid): the agency needs proof (pay stubs, ID, rent, utility bill, bank statements, childcare costs…) by a date, and says how to send it.
3. **Renewal or recertification due** (SNAP or Medicaid): the benefit period is ending, so submit a renewal form, do an interview (SNAP), or send papers. SNAP renewal notices usually give a date to submit by "so your benefits don't stop".
4. **Application denied** (SNAP or Medicaid): a reason (paperwork, such as missed interview or missing proof; or eligibility, such as income over the limit); hearing rights. Some SNAP denials say the case can be reopened without a new application if the missing step is done within 30 days.
5. **Benefits reduced, stopping, or case closing** (SNAP or Medicaid): an effective date; a reason; hearing rights; often a statement that benefits can continue if a hearing is requested before a date (and that repayment may be owed if the household loses). Include Medicaid closures for "you did not return your renewal form".
6. **Work rules:**
   - SNAP time limit for able-bodied adults without dependents: 3 months in 36 unless working or training 80 hours a month, or exempt.
   - Medicaid work or "community engagement" requirement starting in 2027: 80 hours a month of work, volunteering, school or a work program, or monthly income of at least $580, or an exemption. This covers first notices explaining the rule, and "we could not verify" notices giving about 30 days to show compliance or an exemption.
7. **Approval** (SNAP or Medicaid): an amount and benefit period (SNAP), or coverage start (Medicaid); what changes to report; when the next renewal is due.
8. **Overpayment or claim** (SNAP): "you were paid too much", an amount, repayment options and hearing rights. One may mention an intentional program violation.
9. **Periodic or interim report** (SNAP): a mid-period report form due by a date.
10. **Other letters**, not SNAP or Medicaid: an IRS notice, a health-insurance explanation of benefits, a utility shut-off notice, a jury summons, an apartment lease renewal. **Also one fake "benefits" scam message** that asks for a gift-card payment or a card PIN.

**Combined letters.** A few letters cover SNAP **and** Medicaid together (some states send one notice for several programs), with different actions or deadlines for each.

## Situations to include on purpose (spread across letters)

- Two different dates that could each look like "the deadline". For example, a "send proof by" date and a separate "your case will close on" date. Or a letter that states a hearing deadline in two different ways.
- Hypothetical boilerplate: rights sections that say "If you disagree…" or "If we stop your benefits…" in letters where that isn't what happened.
- A relative deadline with no calendar date ("within 10 days of the date on this letter").
- A deadline that falls on a weekend or a federal holiday.
- Several household members, with different outcomes for different people.
- **Letters that omit something a letter like it would normally include,** in about 15% of letters. Examples: no phone number for the office, no explanation of how to ask for a hearing, no deadline for asking for a hearing, no reason for the decision. The omission must be clear, not because a page is cut off, unless your label says the letter is incomplete.
- **Letters with OCR-style damage,** in about 20% of letters, as if a photo had been machine-read. Use a few character slips (`0`↔`O`, `1`↔`l`, `rn`↔`m`, `5`↔`S`), a broken line wrap or hyphenation, and an occasional missing space. Keep most words readable. Damage can touch a date (for example `2O27` or `Jan uary`) in a few letters. Label quotes copy the damaged text exactly, and the date fields hold the intended date (see [labels.md](labels.md)).
- Check-box reason forms where exactly one reason is marked `[X]` and the others are unmarked.

## Output

Write files exactly as your assignment says:
- **Letters:** one plain UTF-8 text file per letter, `<ID>.txt`, holding only the letter's text as it would appear on the page.
  - Use blank lines between paragraphs, and keep the line breaks of a printed page.
  - Separate pages with a line containing only `=== PAGE BREAK ===`.
- **Labels:** one file per letter, `<ID>.json`, in the labels folder, following [labels.md](labels.md) exactly.
- **`SOURCES.md`:** in your output root, list the templates you modeled.

**Quality bar:** every label must be checkable against the letter text alone, by a careful reader with no other information. If a reader couldn't be sure of a fact from the letter, label it `null` and explain in `notes`.
