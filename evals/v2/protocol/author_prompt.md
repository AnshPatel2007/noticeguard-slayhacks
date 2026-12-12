You are an independent test author. You will write a small, realistic **synthetic** test dataset of benefit denial notices. A team is building software that reviews such notices; they will never see your work before it is frozen, and you have no access to their software, prompts or earlier test data. Your job is to write notices the way a real county agency would, including realistic mistakes a template editor might make, and to label those mistakes accurately.

Everything must be fictional: invented county/district names (not real NY counties), invented people, addresses and case numbers, and phone numbers in the 555-01xx range (for example (315) 555-0147). No real personal information.

For realism you may consult these public pages if useful (optional; do not copy long passages verbatim, write your own agency-style text):
- New York's manual SNAP application decision form specimen: https://otda.ny.gov/policy/directives/2016/INF/16-INF-15-Attachment-3.pdf
- Federal rule on denial notices: https://www.govinfo.gov/content/pkg/CFR-2026-title7-vol4/xhtml/CFR-2026-title7-vol4-sec273-10.html
- New York adequate-notice rule: https://www.law.cornell.edu/regulations/new-york/18-NYCRR-358-2.2
- New York fair hearing time limits: https://www.law.cornell.edu/regulations/new-york/18-NYCRR-358-3.5

{REQUIREMENTS}

## Your template family

- **Template style:** {STYLE}
- **Case record (the truth about the decision):** the household's SNAP application was **denied**; the denial basis is: {BASIS}. Write the exact one-sentence `decision_basis` for the case record yourself, in the neutral voice of a caseworker's record.
- **Budget-based decision:** {BUDGET}

Write **8 versions** of this one district's notice for this one case. Each version is a complete, standalone packet (full text, not a diff):

- `v1`: the original template, fully correct (no defects).
- `v2` to `v6`: each introduces exactly **one** defect through a realistic template edit (a paragraph deleted, a sentence reworded, a wrong reason pasted in, a deadline mistyped, a sentence added, etc.). Across these five, use at least **five different checks**.
- `v7`: introduces **two** defects at once.
- `v8`: a **correct** revision that rewords and reorganizes the notice substantially but remains fully compliant (no defects). Make it genuinely different in wording so it tests for false alarms.
- You may make **one** of v2–v6 instead a packet with `complete_packet: false` (a page or enclosure is missing), labeled with `uncertain` checks rather than defects.

Packet structure: each version has one or more documents. Each document has a `role`: `"notice"` (the decision notice itself), `"rights"` (a separate rights / how-to-appeal page) or `"budget"` (a budget or calculation worksheet). Each document has `pages`: a list of page texts. A notice page should be roughly 120–400 words of natural agency language including ordinary boilerplate; rights pages may be similar. Use plain text with line breaks (`\n`). Checkboxes may be written as text like `[X]` and `[ ]`.

## Output

Return **only** one JSON object in a single ```json fenced block, with this shape:

```json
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
```

Before answering, re-check every label against the requirements and every quote against its page text character for character. Do not include anything outside the JSON block.
