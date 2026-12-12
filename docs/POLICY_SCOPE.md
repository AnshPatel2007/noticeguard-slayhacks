# Policy scope

Admit a declared English synthetic case only when state, non-NYC jurisdiction, SNAP-only program, initial application denial and manual LDSS-3152 family are established. The case record supplies the intended action independently of the rendered notice. Wrong selected content can then be audited. Unknown metadata needs review. A known other population is out of scope. Exclude combined TA, recertification, approvals, sanctions, recoupments, within-certification changes and other programs.

The [versioned contract](../policies/ny-snap/v1/contract.json) binds reviewed clauses to the [source registry](../policies/ny-snap/v1/sources.json). Use regulation for obligations, OTDA guidance for administration and the specimen for layout. The table records the proposed basis for each stable ID. Version 1.0.0 activates P02, P04 and P06 on federal authority. NY-only P01, P03, P05 and P07 are deferred pending confirmation of the applicable state text. NY clauses listed for P02 and P04 supply research context. Milestone 2 implements the deterministic portion of P02, P04, P06 and QA01. QA02 remains a semantic-only check.

| Key | Applicability and first check | Authority |
|---|---|---|
| P01 | All in-scope packets. Inspect the selected action. Ignore unchecked alternatives. Ambiguous selection needs review. | NY (a)(1), OTDA §8.F.1 |
| P02 | All. Locate the specific denial basis. Semantic evaluation handles a vague explanation or paraphrase. | FED (g)(1)(ii), NY (a)(3), OTDA §8.F.1.c |
| P03 | All. Look for the specific law or regulation supporting the selected decision. A citation elsewhere on a form cannot satisfy this check. Unverified relevance needs review. | NY (a)(4) |
| P04 | All. Find the fair-hearing right. | FED (g)(1)(ii), NY (a)(5) |
| P05 | All. Find the separate right to request an agency conference. | NY (a)(5) |
| P06 | All. Identify the SNAP office telephone number in context. | FED (g)(1)(ii) |
| P07 | Supplied facts establish a budget-based decision. Check packet for a budget or computation basis, including enclosures. Known non-budget case is inapplicable. | NY (a)(14), OTDA §8 budget narrative guidance |

**Coverage limits.** Defer hearing procedures, time limits, representation, records and community legal services under NY (a)(6)–(7), (9)–(13). Defer outside-local-area contact details, named contact when possible, available free representation and potential categorical eligibility instructions under FED (g)(1)(ii) and NY (a)(1)(v) as applicable. Each needs its own tests and applicability facts. Defer household-caused delay until NY's processing election and date anchor are sourced. Omit continued-benefit tests for within-certification adverse actions. NY (a)(2) expressly excepts denials from its effective-date provision.

A case mismatch or internal contradiction is a QA finding grounded in facts or passages. It becomes a policy finding only if an applicable provision supports that conclusion. Never infer eligibility from income, declare universal compliance, or treat an unreadable enclosure as proof of omission.

## Using contract 1.0.0

Load the pack with `app.services.policies.contract.load_contract()`. Use each requirement's `assessment_gate` before assessment. Its `applicability` method tests the case predicate independently, including on deferred rows for evaluation planning. Case declarations establish scope independently of selected form content. A known exclusion takes priority over a missing declaration.

Use `passage_gate` for individual evidence candidates. A selected passage or one explicitly linked to the selection can establish action-specific content. Common rights pages and qualifying enclosures can support packet-wide checks. Unchecked alternatives are ignored. Ambiguous selection needs review. `PacketSearch.omission_gate` requires affirmative completeness, readability, search coverage and identified applicable content. Eligibility for consideration still requires the exact passages or search record specified by the contract.

QA01 compares case facts with the selected decision and reason. QA02 compares two applicable passages for contradiction. Record check ID, method, defect type, evidence and assessment outcome separately for each version. A rejected system output and an unassessed or deferred check cannot count as a defect or repair. Preserve these distinctions when labeling M1.3 fixtures, including the deferred budget controls.

## Status of the legal references (contract 2.0.1, checked 2026-12-11)

Contract 2.0.1 is a citation-only revision of 2.0.0:
- P02 also cites the state's specific-reasons clause, 358-2.2(a)(3).
- P08 also cites the federal 90-day rule, 7 CFR 273.15(g).

Outcomes and scores are unchanged. Offline replays of the sealed and development runs differ only in the citation lists. None of this is legal advice, and nothing here has been reviewed by counsel.

| Check | Requirement | Source and how it was checked | Status |
|---|---|---|---|
| P02 reason | The notice states the basis for the denial | 7 CFR 273.10(g)(1)(ii), GovInfo official annual edition (revised Jan 1, 2026), read 2026-12-04. 18 NYCRR 358-2.2(a)(3), Cornell LII reproduction, read 2026-12-11. | **Verified text**, federal official edition. The state text is from an unofficial reproduction with no currency date. |
| P04 hearing right | The notice states the right to request a fair hearing | 7 CFR 273.10(g)(1)(ii) (as above). 358-2.2(a)(5) (as above). | **Verified text** (same caveats). |
| P05 conference | The notice states the right to request an agency conference | 358-2.2(a)(5) (as above). Federal rules make conferences optional (7 CFR 273.15(d)). | **State requirement.** Text from the unofficial reproduction. |
| P06 office phone | The notice gives the SNAP office telephone number | 7 CFR 273.10(g)(1)(ii) (as above). | **Verified text**, official edition. |
| P08 time limit | The notice states the time limit to request a hearing, 90 days for SNAP | 358-2.2(a)(6) (time limits must be stated) and 358-3.5(b)(2) (90 days for food stamp actions; history note: amended effective 6/3/2020), Cornell LII. 7 CFR 273.15(g) (90 days; last amended 82 FR 2042, Jan 6, 2017), Cornell LII. Official eCFR and GovInfo could not be read by automated access. | **Text verified from reproductions.** Applying the 90 days to an *initial application denial* is **an interpretation**: neither text names denials expressly. Confirm with OTDA guidance. |
| QA01, QA02 | Consistency with the case record and within the notice | No legal citation. | **Quality checks, not legal requirements.** |

**Historical and supporting material.**
- **OTDA SNAP Source Book §8.F.1** (revision 7/2025) is agency guidance used for administration and context, not a legal obligation.
- **The LDSS-3152 specimen** (rev. 5/16, attached to 16-INF-15) is a historical layout example. Whether current district templates match it is unverified.
- **Terminology:** the regulations still say "food stamps"; Part 358's caption names SNAP.

**Before any production use:**
- Verify each clause against the official eCFR and the official NYCRR.
- Confirm that the 90-day period applies to application denials.
- Have the scope reviewed by someone qualified in New York SNAP fair-hearing law.
