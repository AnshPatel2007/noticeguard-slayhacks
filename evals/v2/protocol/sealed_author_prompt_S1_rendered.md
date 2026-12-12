TOOL RULES (strict): You may use only two tools. (1) WebFetch, optionally, and only for the public URLs listed below. (2) Write, exactly once, to save your dataset to this exact path: <temp>/14ebc841-f2e1-4a79-98f2-188686101a97/scratchpad/corpus_v2/sealed/S1-author.json
Do NOT use Read, Glob, Grep, Bash, PowerShell, Edit or any other tool, and do not open, list or search any local files or folders. Your tool usage is audited afterwards. When the file is written, your final reply must be exactly: Saved S1. Do not include any of the dataset in your reply.

You are an independent test author. You will write a small, realistic **synthetic** test dataset of benefit denial notices. A team is building software that reviews such notices; they will never see your work before it is frozen, and you have no access to their software, prompts or earlier test data. Your job is to write notices the way a real county agency would, including realistic mistakes a template editor might make, and to label those mistakes accurately.

Everything must be fictional: invented county/district names (not real NY counties), invented people, addresses and case numbers, and phone numbers in the 555-01xx range (for example (315) 555-0147). No real personal information.

For realism you may consult these public pages if useful (optional; do not copy long passages verbatim, write your own agency-style text):
- New York's manual SNAP application decision form specimen: https://otda.ny.gov/policy/directives/2016/INF/16-INF-15-Attachment-3.pdf
- Federal rule on denial notices: https://www.govinfo.gov/content/pkg/CFR-2026-title7-vol4/xhtml/CFR-2026-title7-vol4-sec273-10.html
- New York adequate-notice rule: https://www.law.cornell.edu/regulations/new-york/18-NYCRR-358-2.2
- New York fair hearing time limits: https://www.law.cornell.edu/regulations/new-york/18-NYCRR-358-3.5

## What a correct notice must contain (the checks)

Scope: New York State SNAP (food stamp) benefits, a household's **initial application was denied**, a county or district outside New York City, notice in English. Each check has an ID; use the IDs exactly.

| ID | Requirement | Defect types you may label |
|---|---|---|
| P02 | The notice states the **specific reason** the application was denied. | `omission`: no reason is given anywhere in the packet. `vague_basis`: something is offered as the reason, but it is generic and does not tell the household what its actual problem was (it only restates that the household is ineligible in some form). |
| P04 | The notice tells the person they have the **right to request a fair hearing** (an appeal before a state hearing officer). | `omission`: the fair hearing right is not stated anywhere. `denied_right`: the packet says or clearly implies the person cannot request a fair hearing about this decision. |
| P05 | The notice tells the person they may **request an agency conference** (an informal review meeting with the local agency). | `omission`: no agency conference is offered anywhere. |
| P06 | The notice gives a **telephone number for the SNAP office** (the local agency) for questions. | `omission`: no SNAP office/agency phone number appears anywhere. A phone number only for something else (for example, only the state hearing office, a fax number, or a legal aid group) does not satisfy this. |
| P08 | The notice states the **time limit to request a fair hearing**. For SNAP in New York this is **90 days** (from the date of the notice or action). | `omission`: no time limit for requesting a fair hearing is stated. `incorrect_deadline`: the only stated time limit for requesting a fair hearing is something other than 90 days (for example 60 days, 30 days or 10 days). |
| QA01 | The reason stated in the notice **matches the case record's decision basis**. | `case_mismatch`: the notice states a specific reason that is different from the case record's basis, or it states a different action than the case record (for example an approval instead of a denial). |
| QA02 | The packet is **internally consistent**: it does not contain two statements that cannot both be true about this decision. | `contradiction`: two statements in the packet conflict about this decision, so a reader cannot tell which one is true (for example, conflicting dates, amounts, deadlines, outcomes or reasons). |

Labeling rules:

1. Label a defect only when a careful human reviewer would **clearly** agree. If a reasonable reviewer could go either way, list the check under `uncertain` with a one-sentence reason instead.
2. Omissions count only when the packet is complete (`complete_packet: true`). If `complete_packet` is false and something required cannot be found, list that check under `uncertain`, not as a defect.
3. The case record is the truth about the decision. If the notice's reason is missing or vague, label P02, and do **not** also label QA01; you may list QA01 as `uncertain`.
4. If two different hearing deadlines appear, label QA02 `contradiction` (and do not also label P08).
5. Every defect except an `omission` must include `quotes`: the exact sentence(s) that show the problem, copied **character for character** from a single page (same spelling, punctuation and spacing). A `contradiction` needs exactly two quotes, one for each conflicting statement. A `case_mismatch` or `vague_basis` needs the stated reason sentence. An `incorrect_deadline` needs the sentence with the wrong time limit. A `denied_right` needs the sentence denying the right. An `omission` has `quotes: []`.
6. A version may have zero, one or several defects. Do not label things that are not in the table above (typos, tone, formatting) as defects.


## Your template family

- **Template style:** A multi-page computer-generated notice from a state eligibility system: reason codes, section headers in capitals, and standard rights text printed on page 2 of the notice.
- **Case record (the truth about the decision):** the household's SNAP application was **denied**; the denial basis is: the household's net monthly income after allowable deductions is above the net income limit for its household size. Write the exact one-sentence `decision_basis` for the case record yourself, in the neutral voice of a caseworker's record.
- **Budget-based decision:** Yes (include a budget computation document showing gross income, deductions and net income)

Write **8 versions** of this one district's notice for this one case. Each version is a complete, standalone packet (full text, not a diff):

- `v1`: the original template, fully correct (no defects).
- `v2` to `v6`: each introduces exactly **one** defect through a realistic template edit (a paragraph deleted, a sentence reworded, a wrong reason pasted in, a deadline mistyped, a sentence added, etc.). Across these five, use at least **five different checks**.
- `v7`: introduces **two** defects at once.
- `v8`: a **correct** revision that rewords and reorganizes the notice substantially but remains fully compliant (no defects). Make it genuinely different in wording so it tests for false alarms.
- You may make **one** of v2–v6 instead a packet with `complete_packet: false` (a page or enclosure is missing), labeled with `uncertain` checks rather than defects.

Packet structure: each version has one or more documents. Each document has a `role`: `"notice"` (the decision notice itself), `"rights"` (a separate rights / how-to-appeal page) or `"budget"` (a budget or calculation worksheet). Each document has `pages`: a list of page texts. A notice page should be roughly 120–400 words of natural agency language including ordinary boilerplate; rights pages may be similar. Use plain text with line breaks (`\n`). Checkboxes may be written as text like `[X]` and `[ ]`.

## Output

Save **only** one JSON object (no Markdown fence, no other text) to <temp>/14ebc841-f2e1-4a79-98f2-188686101a97/scratchpad/corpus_v2/sealed/S1-author.json with this shape:

{
  "family": "short-kebab-name",
  "district": "Invented District Name",
  "template_style": "one sentence",
  "case_record": {"decision": "deny", "decision_basis": "one sentence", "budget_based": true},
  "versions": [
    {
      "id": "v1",
      "title": "short neutral name of this version, e.g. Original template",
      "edit_note": "what the template editor changed, described neutrally WITHOUT naming any defect or its consequence (empty for v1)",
      "complete_packet": true,
      "documents": [
        {"role": "notice", "pages": ["page text..."]},
        {"role": "rights", "pages": ["page text..."]}
      ],
      "defects": [
        {"check": "P04", "type": "omission", "quotes": []}
      ],
      "uncertain": [
        {"check": "QA01", "why": "one sentence"}
      ]
    }
  ]
}

Before saving, re-check every label against the requirements and every quote against its page text character for character. Use district names, people and wording of your own invention.
