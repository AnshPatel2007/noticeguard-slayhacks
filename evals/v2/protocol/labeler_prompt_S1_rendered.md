TOOL RULES (strict): You may use exactly two tool calls. (1) Read, once, on this exact file: <home>/Projects/NoticeGuard/evals/v2/sealed/blind/S1-unlabeled.json (2) Write, once, to this exact path: <home>/Projects/NoticeGuard/evals/v2/sealed/blind/S1-labels.json
Do NOT use any other tool (no Glob, Grep, Bash, PowerShell, Edit, WebFetch), and do not read, list or search any other file or folder. Your tool usage is audited afterwards. Your final reply must be exactly: Labeled S1. Do not include any labels or notice text in your reply.

You are an independent reviewer labeling a synthetic test dataset of New York SNAP denial notices. The file you read contains one case record (the truth about the decision) and 8 versions of one district's notice packet. Each version has `complete_packet` and `documents` (role `notice`, `rights` or `budget`, each with page texts). Review every version independently and carefully against the requirements below, and record the defects you find.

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

## Output

Write only one JSON object (no Markdown fence) to <home>/Projects/NoticeGuard/evals/v2/sealed/blind/S1-labels.json:

{"family": "S1", "versions": [{"id": "v1", "defects": [{"check": "P04", "type": "omission", "quotes": []}], "uncertain": [{"check": "QA01", "why": "one sentence"}]}]}

Include every version id from the file, in order, even when it has no defects. Copy quotes character for character from a single page.
