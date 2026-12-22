# Evaluation protocol

> **The current product (`web/`, rebuilt Dec 13, 2026 for people who receive letters) is evaluated in [evals/v3](../evals/v3/README.md).** Everything below is the evaluation history of the earlier agency template-review tool, preserved unchanged.

**Question.** On held-out synthetic template families, which defects does genuine semantic analysis add to deterministic QA, and how many new false alarms does it introduce? No dataset or performance result exists at Phase 0.9.

1. Author a known decision, factual basis, clean packet and one-change variants before tuning. Include multi-defect variants and repairs. An evaluator-only manifest carries expected check, defect class, acceptable evidence, rationale and reviewer provenance. Independently review annotations where possible and disclose single-reviewer cases. Set disputed labels aside and report their count.
2. Assign entire base-case and related template families to development or held-out sets. Freeze manifest hashes before tuning. Keep expected outputs, mutation names and split membership inaccessible to detectors. Changes after freeze require a new version and explicit disclosure.
3. Cover budget enclosure present/absent, non-budget and unknown completeness, unchecked boilerplate, irrelevant but real citations, plausible paraphrases, wrong case reasons, negation, missing/scanned pages and out-of-scope controls. Exercise input instructions, malformed output and provider failure in safety tests.
4. Evaluate identical eligible inputs under keyword baseline, deterministic engine, genuine semantic checks alone and combined engine. Use the same real semantic outputs across semantic-only and combined comparisons. Report all-check and semantic-subset denominators. Mock runs verify interfaces and degradation only. Optional one-shot comparison uses the same model and available evidence.
5. Match predicted defects one-to-one to case version, check and defect type, then adjudicate evidence. Count duplicates as false positives. An abstention on a labeled in-scope defect is a miss. Report TP/FP/FN, precision, recall, F1, false positives per clean notice, abstentions and assessed/applicable coverage. Report invalid-reference rejection separately from human-judged support and span accuracy. Mark empty denominators undefined.
6. Retain dataset/split hashes, policy/engine versions, prompt and model identifiers, settings, raw synthetic structured responses or their versioned replay, and the offline scoring invocation. Compare newly correct findings, newly incorrect findings and lost detections. Show a representative failure. Replay reproduces scoring; genuine reruns may vary.

**Proposed gates.** Reject every broken evidence reference before display. Demonstrate at least one genuine, grounded incremental semantic detection and publish its held-out context. Targets of 30–50 notices, about 80 defects and ≥90% recall are aspirations. Below 25 adjudicated examples, label results a pilot. Avoid superiority claims from a five-point difference on a small suite. Review time requires a separate human measurement.

## Frozen Milestone 1 pilot

One author (Codex) assigned labels from contract 1.0.0 and independently supplied synthetic decisions before writing the keyword comparator. This pilot has had no independent expert adjudication. The worksheet amounts and limits are invented case facts. They cannot be used to decide SNAP eligibility.

| Split | Base case and template families | Versions | Labeled defects |
|---|---|---:|---:|
| Development | Maple checkbox notice and rights sheet, Birch letter and income worksheet | 16 | 6 |
| Held out | Cedar decision table and service panel, Elm narrative and resource worksheet | 17 | 8 |

Of 33 versions, 12 are clean for active coverage, 12 carry findings, six have uncertainty without a labeled defect, two are outside scope and one lacks a scope fact. The 14 findings comprise seven omissions, two vague bases, two case mismatches, two contradictions and one express denial of a hearing right. Repairs can restore an original exactly. Versions within a family are correlated. No labels are marked disputed.

The [runtime catalog](../data/synthetic/v1/notices.jsonl) contains synthetic facts and ordered artifact pages. The runner passes only the [validated input](../backend/app/models/synthetic_notice.py) to a predictor. Catalog IDs, family assignments, variants, uncertainty labels and expected findings stay with the evaluator. All input objects reject additional fields. This is an application data boundary in a shared repository. Future provider adapters must serialize only approved input fields.

The [oracle](../evals/v1/oracle.jsonl) records defect type, rationale, policy clause and accepted evidence per occurrence. Each mismatch cites a case fact and a passage. Each contradiction cites both passages. Omission anchors enumerate every searched page in a complete readable inventory. Artifact and page numbers start at one. Unlisted active checks are clear within this pilot unless explicitly uncertain, disputed or excluded by scope. P01, P03, P05 and P07 stay deferred. Budget-present, absent, non-budget and unknown-predicate examples exercise controls without adding legal findings.

The [family manifest](../evals/v1/families.json) fixes assignments. The [freeze](../evals/v1/freeze.json) pins the runtime input, labels, assignments, contract and registry by SHA-256 with CRLF normalized to LF. Its digest is `644ebca4cb19526e59df85c0b47ab062d962e7cea0f5f01090ca99bc50d61ed1`. The loader rejects changed files, overlapping base cases or templates, and an identical detector input copied across splits. Create a new corpus version for corrections and disclose which labels or families changed. Keep this pilot reproducible.

## Running and interpreting the evaluator

Run from `backend` with the installed environment.

```powershell
.\.venv\Scripts\python.exe -m evaluation.score --keyword development
.\.venv\Scripts\python.exe -m evaluation.score --keyword held_out
.\.venv\Scripts\python.exe -m evaluation.score --replay path\to\run.json
```

The [replay schema](../backend/evaluation/predictions.py) requires the SHA-256 digest of the freeze file, split, mode, engine identifier and one outcome per active check per version. A replay can be serialized with `Replay.model_dump_json()`. Genuine semantic-only and combined modes require model, prompt version and a shared inference artifact digest for a paired comparison. Preserve the original outputs and settings at experiment time. The scorer reads declared provenance offline. Mock mode reports integration coverage only.

The [scorer](../backend/evaluation/score.py) matches at most one prediction to each oracle occurrence and vice versa within a version and check. Matching requires the defect class, supporting clauses and frozen evidence anchors. Quoted text must equal its half-open Unicode code-point slice. Structurally invalid citations or evidence count as rejections and as false positives in the submitted predictions. A valid reference can still fail to support the expected defect. Alternative valid wording or spans outside the frozen rubric need human adjudication.

Reports include TP, FP, FN, precision, recall, F1, duplicate predictions, citation integrity, rejection counts, abstentions and FP per oracle-labeled clean notice. Coverage divides assessments by in-scope active opportunities, excluding disputed rows and withholding credit for an assessment where the oracle requires review. An unrun check or abstention on a labeled defect leaves a false negative. Findings on scope boundaries count as false positives. Reports separate boundary assessments and unwarranted certainty. Each active check has its own denominator, with a second aggregate for the semantic-capable checks P02, QA01 and QA02. Undefined ratios serialize as JSON `null`.

### Measured keyword comparator

The [keyword comparator](../backend/evaluation/keyword.py) searches the whole packet for reason markers, the words “fair hearing” and a telephone-number pattern. It abstains on an apparent omission when the packet is incomplete or unreadable. It skips QA01 and QA02. The table includes all active checks.

| Split | TP | FP | FN | Precision | Recall | F1 | FP per clean notice | Assessed / applicable |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Development | 4 | 5 | 2 | 0.444 | 0.667 | 0.533 | 4 / 6 | 38 / 70 |
| Held out | 3 | 13 | 5 | 0.188 | 0.375 | 0.250 | 6 / 6 | 43 / 80 |

The Cedar negation example N529 contains “fair hearing” in a sentence expressly denying that right. The keyword comparator misses the defect.

## Milestone 2 deterministic measurements — 2026-12-05

Detector development used development inputs and separate synthetic engineering tests. The [engine fingerprint](DECISIONS.md) was recorded before held-out scoring. The evaluator supplied only packet and case facts to the engine and reused the frozen M1 matching protocol for both methods. The two additional file-backed API examples have no benchmark labels and stay outside these denominators.

| Split and method | TP / FP / FN | Precision | Recall | F1 | Abstained | Not run | Valid policy citations | Assessed / applicable |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Development · keyword | 4 / 5 / 2 | .444 | .667 | .533 | 3 | 28 | 9 / 9 | 38 / 70 |
| Development · deterministic | 5 / 0 / 1 | 1.000 | .833 | .909 | 7 | 14 | 4 / 4 | 49 / 70 |
| Held out · keyword | 3 / 13 / 5 | .188 | .375 | .250 | 4 | 32 | 16 / 16 | 43 / 80 |
| Held out · deterministic | 5 / 0 / 3 | 1.000 | .625 | .769 | 18 | 16 | 4 / 4 | 44 / 80 |

| Check | Development keyword / deterministic assessed (of 14 each) | Held-out keyword / deterministic assessed (of 16 each) |
|---|---:|---:|
| P02 denial explanation | 12 / 12 | 13 / 7 |
| P04 hearing right | 13 / 13 | 15 / 15 |
| P06 SNAP office phone | 13 / 13 | 15 / 15 |
| QA01 agreement with case facts | 0 / 11 | 0 / 7 |
| QA02 internal contradiction | 0 / 0 | 0 / 0 |

Held out, the deterministic engine matched two more defects with 13 fewer false positives. Its five matches comprise two hearing findings, two telephone omissions and one case mismatch. It missed one denial-basis defect and both semantic contradictions. It also assessed one P02 and one QA01 opportunity where the oracle required review. The scorer excludes those two from assessed coverage. Both methods resolved all submitted policy citations. Only the deterministic engine had zero false positives on the six clean versions in each split.

From `backend`, run `.\.venv\Scripts\python.exe -m evaluation.deterministic development` or replace `development` with `held_out`. Use `--write-replay PATH` to retain the predictions and `python -m evaluation.score --replay PATH` with the same environment to rescore. The held-out replay digest is `f3ad0301dfe598817808c75235b89f5fba5c5d08a81d28f17f28c70e4395ee4b`. Held-out results did not guide further tuning. The corpus author also implemented the detector. Four single-author synthetic families cannot establish independent expert accuracy or generalization to district notices. Semantic lift and reviewer time remain unmeasured.

## Milestone 4 protocol

The project owner confirmed Free tier, disabled billing and available quota before the first live call. The model's public pricing also lists free standard text input and output. The frozen split contains 22 distinct eligible packet payloads across 33 versions. The final experiment allocated one call per distinct eligible packet after a ten-call development trial, used zero retries, and reused the resulting judgment for both arms and identical packets. The application-wide milestone ceiling is 50. Each receipt records latency, token counts when supplied, model version, packet hash and constrained response. Aggregate usage by unique packet to avoid double counting reused responses. [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing)

The development-only mock command is `python -m evaluation.semantic development` from the backend environment. It reports integration coverage. For the authorized experiment the process environment selected `AI_PROVIDER=gemini`, `AI_ENABLE_LIVE=true` and `AI_FREE_TIER_CONFIRMED=true`. The CLI received `development`, then `held_out`, with `--live --frozen f7cb9af44b8cc17bed0b1fe2a50cc0acd3c01d85ab9a05e1dac73a01811c933f`. Both arms use the same saved decisions with the M1 scorer. The default workflow requires no key. Offline rescoring uses `python -m evaluation.score --replay PATH` on either arm. The original M2 benchmark and frozen corpus remain available above.

For a future independent challenge, have a second author build new synthetic template families without seeing these prompts, predictions or example mutations. Before inference, two reviewers independently label action linkage, meaning, uncertainty, clauses and exact evidence. Resolve disagreements or exclude disputed opportunities. Hash the cases, rubric and split, lock the engine, and evaluate all four arms once. Publish family counts, exclusions, false certainty and paired gains and losses. This protocol has not been executed.

### Development trial and integrity checks

The first development adapter produced schema-shaped JSON but asked for a fact field on every row. All ten distinct responses used a fact where the local validator forbade it. Every affected response was withheld. Across 16 versions the first combined run retained 5 TP, 0 FP and 1 FN. The [initial development archive](../evals/m4/ce97cfb1d650547b16d1a66bb3186c2d432ac63ff66416759e453e7462efd01e/development/combined-report.json) preserves this unsuccessful experiment. The final schema encodes each check's permitted decisions, fact fields and evidence cardinality. No held-out Gemini outputs had been generated when that change was frozen.

Independent of the frozen templates, engineering controls exercised conditional income language, a past denial, competing possible grounds, missing inventory, untrusted instructions, invalid references and conflicting dispositions. These are separately constructed controls from the implementing author. External authorship and independent label review remain outstanding. Deterministic 1.1.0 now abstains on qualified, multiple or incompletely documented grounds. Its held-out coverage declined from 44/80 to 42/80 with the same five matches and the same two unwarranted assessments. This general safeguard did not resolve the historical certainty concern.

On development C37/N3710, the combined review correctly flagged the generic denial explanation on the first page. It also reported a case mismatch where the generic explanation supplied too little evidence for comparison. Select **Audit one notice**, enable **Include saved Gemini assessments**, and open the P02 and QA01 findings to inspect both judgments against the same text.

### Final paired synthetic pilot

| Split and method | TP / FP / FN | Precision | Recall | F1 | Abstained / unrun | Assessed despite uncertainty | Valid policy citations | Assessed / applicable |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Development keyword | 4 / 5 / 2 | .444 | .667 | .533 | 3 / 28 | 1 | 9/9 | 38/70 |
| Development deterministic 1.1 | 5 / 0 / 1 | 1.000 | .833 | .909 | 9 / 14 | 0 | 4/4 | 47/70 |
| Development Gemini alone | 2 / 1 / 4 | .667 | .333 | .444 | 13 / 28 | 2 | 1/1 | 27/70 |
| Development combined | 6 / 1 / 0 | .857 | 1.000 | .923 | 7 / 5 | 2 | 5/5 | 56/70 |
| Held-out keyword | 3 / 13 / 5 | .188 | .375 | .250 | 4 / 32 | 1 | 16/16 | 43/80 |
| Held-out deterministic 1.1 | 5 / 0 / 3 | 1.000 | .625 | .769 | 20 / 16 | 2 | 4/4 | 42/80 |
| Held-out Gemini alone | 2 / 0 / 6 | 1.000 | .250 | .400 | 27 / 32 | 0 | undefined (0/0) | 21/80 |
| Held-out combined | 6 / 0 / 2 | 1.000 | .750 | .857 | 18 / 9 | 2 | 4/4 | 51/80 |

The scorer counts all five active checks. Gemini alone covers three. On the held-out semantic subset it matched 2/4 defects with 0 FP and 21/48 assessed, compared with deterministic 1/4, 0 FP and 12/48 assessed. Combined also had 2/4, 0 FP and 21/48 assessed on this subset. Development combined had 3/3, one FP and 30/42 assessed. A combined row retains its previous status when no assessed semantic judgment fills it. Per-check and semantic-subset metrics are in the [development report](../evals/m4/f7cb9af44b8cc17bed0b1fe2a50cc0acd3c01d85ab9a05e1dac73a01811c933f/development/combined-report.json) and [held-out report](../evals/m4/f7cb9af44b8cc17bed0b1fe2a50cc0acd3c01d85ab9a05e1dac73a01811c933f/held_out/combined-report.json). Adjacent semantic-only files use the same receipts digest.

On C52/N525 two applicable sentences assign the same decision exclusively to July and exclusively to August. Gemini grounded QA02 in both exact passages, adding one held-out TP. The other semantic match overlapped the deterministic case mismatch. Combined had zero added FP, zero lost detections and zero duplicate findings. It missed the denial-basis defect and one other contradiction. All displayed finding spans passed reference checks, all four held-out combined policy citations resolved, and both contradiction passages matched the frozen rubric. On six clean held-out versions the keyword arm produced six FP and each other arm produced zero. All four methods had zero assessed scope-boundary opportunities.

The final held-out run made 12 distinct requests. Seven validated, four failed the operative-explanation linkage check, and one failed at the transport/provider boundary without usage metadata. Reused responses and scope gates yield eight validated, five rejected, one failed and three skipped **versions**. Deterministic outcomes remained available in all cases. Development had ten validated requests covering eleven versions and five skipped versions. Valid references alone do not establish meaning. The two assessments where the oracle required review remain an explicit release limitation.

| Phase | Calls | Reported input / output tokens | Reported total | Sum of attempt latency |
|---|---:|---:|---:|---:|
| Initial development schema | 10 | 7,932 / 1,418 | 9,350 | 21.936 s |
| Final development | 10 | 8,082 / 1,202 | 9,284 | 19.419 s |
| Final held-out | 12 | 9,001 / 1,339 | 10,340 | 65.812 s |
| Milestone total | 32 | 25,015 / 3,959 | 28,974 | 107.167 s |

The ledger counted 32 attempts and zero retries. Usage was available for 31. The reported model version was `gemini-3.1-flash-lite` on successful transports. Median attempt latency was 1.607 s, range 0.887 to 29.546 s, excluding pacing between requests. Each split archive retains the eligible synthetic results and provenance needed for offline reviewer playback and scoring. Replaying the two final arms reproduced the full saved reports on both splits. No held-out prompt or engine adjustments followed.

## Post-hoc revalidation (validator v2) — 2026-12-11

This section is **not** an independent result. It re-scores the *same* 21 recorded Gemini replies with validator v2, which was adopted after the held-out results had been inspected ([decision](DECISIONS.md#sprint-decisions--2026-12-11)). It made no new requests. The frozen v1 tables above remain the pre-registered measurement.

| Split and arm | v1 frozen TP / FP / FN | v2 post-hoc TP / FP / FN | v1 → v2 assessed / applicable |
|---|---:|---:|---:|
| Development, Gemini alone | 2 / 1 / 4 | 2 / 1 / 4 | 27 → 27 / 70 |
| Development, combined | 6 / 1 / 0 | 6 / 1 / 0 | 56 → 56 / 70 |
| Held out, Gemini alone | 2 / 0 / 6 | 3 / 0 / 5 | 21 → 36 / 80 |
| Held out, combined | 6 / 0 / 2 | 7 / 0 / 1 | 51 → 66 / 80 |

The added true positive is the N846 Elm contradiction. Gemini cited both conflicting sentences, but v1 withheld the whole reply. v2 added no false positives, and the two held-out assessments where the oracle required review remain. The remaining held-out miss is N8410 ("Your case does not qualify."), where Gemini abstained.

**Reproduce offline.** From `backend`, run `.\.venv\Scripts\python.exe -m evaluation.semantic held_out --recorded --output ../evals/m4-revalidated/held_out`, then rescore with `python -m evaluation.score --replay ../evals/m4-revalidated/held_out/combined.json`. `tests/test_semantic.py` asserts two things: the reviewer reproduces this archive, and it differs from the frozen archive only on N847, N845, N842, N843 and N846.

**Limits of every result above.**
- The deterministic engine's held-out numbers are contaminated by held-out-specific phrasing in its patterns ([decision](DECISIONS.md#sprint-decisions--2026-12-11)).
- One author wrote the corpus, labels, detector and prompt.
- The notices are 3–7 lines long, and the held-out split has 8 labeled defects.
- No one-shot LLM baseline has been run. The original research's kill criterion is therefore untested.

## Corpus v2 (independently authored) — 2026-12-11

**Method.** Isolated agents wrote 10 template families of 8 versions each from a plain-language requirements spec (`evals/v2/protocol/requirements.md`): a correct original, single-defect revisions, a two-defect revision and a correct rewrite. No author had access to NoticeGuard code, prompts or earlier data, and the transcripts are audited by tool name and path. The development tier (F1–F5) was seen by the operator and is used for development. The sealed tier (S1–S5) has blind second labels, was committed in ec008e6 before any system run, and has not been opened by the operator. The scorer (`backend/evaluation/score_v2.py`, protocol 2.0.0) was validated against oracle, empty and invented-quote replays before any system was scored. A finding matches when its defect type equals the label's and its cited spans overlap the labeled passage. Invented quotes count as invalid evidence and false positives.

**Development tier, 40 versions, 34 labeled defects** (operator-seen; optimistic by construction):

| Arm | TP / FP / FN | Precision | Recall | False positives on 10 clean versions |
|---|---:|---:|---:|---:|
| Rules only (`ny-review-2.0.0`) | 16 / 0 / 18 | 1.000 | .471 | 0 |
| AI only (verified semantic-2, Gemini 3.1 Flash-Lite) | 31 / 2 / 3 | .939 | .912 | 0 |
| NoticeGuard combined | 32 / 2 / 2 | .941 | .941 | 0 |

The remaining errors: a valid contradiction cited with a different first sentence from the label (scored as a false positive plus a miss), and a deleted reason judged "vague" rather than "omitted". Reports: `evals/v2/runs/development/`. The sealed tier and the one-shot baseline were run later; see below.

### Sealed tier: NoticeGuard versus one plain prompt (frozen, 2026-12-11)

**Setup.** Both arms used the same model (Gemini 3.1 Flash-Lite, temperature 0), the same 40 sealed versions (5 families) and **one request per notice**. The systems were frozen in `evals/v2/sealed/systems-freeze.json` (d02c4f7) before any sealed request. The baseline (`oneshot-1`) is not a strawman. Its prompt contains the same 630-word requirements spec the independent authors wrote the corpus from, and it returns a structured list of defects with verbatim quotes and the checks it is unsure about. NoticeGuard runs deterministic rules, then the AI judges each check over numbered sentences, and the verifier checks every claim before it is used.

| Sealed tier (35 labeled defects, 10 clean versions) | NoticeGuard | One plain prompt |
|---|---:|---:|
| TP / FP / FN | **35 / 0 / 0** | **33 / 1 / 2** |
| Precision / recall | 1.000 / 1.000 | .971 / .943 |
| Invalid (non-verbatim) evidence | 0 | 0 |
| False positives on clean versions | 0 | 0 |
| Confident calls where the labelers were uncertain (of 10) | **10** | **5** |
| Abstentions | 1 | 6 |
| Mean input / output tokens per notice | 2,708 / 414 | 1,892 / 67 |

Reports: `evals/v2/runs/sealed/combined-report.json` and `baseline-report.json`. Raw replies are in the matching `*-receipts.json` files.

**What it shows.**
- **Accuracy is close, and the difference is not significant.** The arms disagree on 2 of 35 defects (exact McNemar p = 0.5). The plain prompt also raised one false deadline finding. This does not show that NoticeGuard is more accurate than a well-specified prompt to the same model.
- **The measured edge comes entirely from the deterministic rules,** in two spots where language models are weak. *Post-hoc error analysis of only the discordant cells:*
  - Both conference-right omissions the prompt missed (S1-v4, S5-v2) were found by NoticeGuard's **rules alone**. The rules search every page of a complete packet and can prove the conference offer is absent.
  - The prompt's false positive (S5-v6) was in a notice that states two different hearing deadlines. NoticeGuard's rules detected the conflict and sent the check to a person instead of guessing.
- **Frozen NoticeGuard was the more overconfident arm.** In 5 versions where the labelers said the stated reason was too generic to compare with the case record, the prompt abstained. NoticeGuard's AI called the same sentence both vague (P02) and matching the case record (QA01). Its prompt already says a vague reason means "use review", but the verifier enforced that only against a *mismatch* claim.
- **Cost is not a differentiator either way.** Both arms make one request per notice. NoticeGuard's rules need no request at all and are fully deterministic.

**Post-hoc (not part of the frozen result).** Verifier revision r2 (4854918) rejects a QA01 "clear" when P02 judged the same reason vague or missing. Re-scored offline with the recorded replies and no new requests (`evals/v2/runs/*-posthoc-verifier-r2/`): sealed 35/0/0, with confident calls on uncertain cells down from 10 to 5 (equal to the baseline) and abstentions up from 1 to 6. On the development tier: 32/2/2, with uncertain confident calls down from 5 to 4. It was found on the sealed tier, so it cannot be claimed as a held-out improvement.

**Limitations.**
- **The defects are clear-cut by design.** The two labelers agreed on 35/35 defect labels. The corpus tests careful reading of realistic notices, not subtle legal judgment.
- **The sample is small.** It has 5 sealed families, 40 versions and 35 defects, with no P04 (hearing right) defects in the sealed tier.
- **The notices are synthetic.** They are New York SNAP initial-application denials only, written by AI agents (Claude, a different model family from the system under test). Text written by a language model may be easier for a language model to read than scanned agency forms.
- **The sealed tier has been partially opened.** After both frozen runs the operator inspected the 3 discordant cells and the 10 uncertain cells. Future NoticeGuard changes cannot be scored on it as held-out data.
- **Policy citations are prototype references** (Cornell LII, currency unverified). Nothing here is evidence of production readiness or general accuracy.

**Post-freeze changes affecting this comparison.**
- **Baseline crash fix (535ffb4):** a type import only. It does not change requests or scoring.
- **Rules explanation wording (472eaf1):** outcomes were verified identical.
- **Verifier r2 (4854918):** reported only as post-hoc above.
- **Retries:** two baseline requests failed with provider 5xx errors and returned no content. Each was retried once through `release-failed`. NoticeGuard's 40 requests had no failures.
- **Phone check in the verifier (2026-12-11):** it now matches the rules. Every recorded outcome is identical.
- **Citation for a met hearing or conference right (2026-12-12):** the rules cite the sentence that offers the right. Every recorded outcome and score is identical on both tiers for every arm. See [decisions](DECISIONS.md#usability-review-and-redesign--2026-12-12).

Live requests: the NoticeGuard arm used 40. The baseline used 42 transmissions: 40, plus 2 failed attempts that still count. The ledger is at 156 of 170 after also recovering two development notices. See [decisions](DECISIONS.md#sealed-one-shot-baseline-run--2026-12-11).

## On-device Gemini Nano: first real run and redesign (outside the evaluation) — 2026-12-11

**This is not part of the evaluation above and is not comparable with it.** Chrome's Gemini Nano is a different, much smaller model that runs in the visitor's browser. It was run only on development notices, which the operator has seen, and its prompts were then redesigned after inspecting these answers. The sealed results above describe Gemini 3.1 Flash-Lite only.

**Run 1: configuration 1.** The owner ran `/nano-check` in Chrome 158 on Windows, with the model already downloaded, over the 8 Marlowe Ridge County (F1) notices, which have 7 labeled defects. Configuration 1 sent Nano the same seven-check prompt and numbered-sentence payload as Gemini, with a looser response schema. The export is preserved in `evals/on-device/nano-check-1-F1-2026-12-11.json`. To reproduce the analysis, run `python -m evaluation.on_device ../evals/on-device/nano-check-1-F1-2026-12-11.json` from `backend`. `tests/test_on_device_analysis.py` pins the result.

| NoticeGuard's final outcome, 56 cells (8 notices x 7 checks) | Rules + Nano, configuration 1 | Rules + recorded Gemini Flash-Lite |
|---|---:|---:|
| Labeled defects found | 3 of 7, all by the rules | 7 of 7 |
| Defects left to a person | 3 | 0 |
| Defects hidden as "met" | **1** | 0 |
| Clean cells settled correctly (of 49) | 42 | 48 |
| False problems | 0 | 0 |

**What the model's answers show.** Nano returned 50 of the 56 requested judgments. One notice (F1-v4) got only 1 of 7, because the schema allowed a single row.
- **Accuracy:** 38 of the 50 answers were correct. By check:
  - reason (P02): 7/8
  - hearing right (P04): 7/7
  - agency conference (P05): 1/7. It said "omission" on every notice, so it was right only where the conference really was missing.
  - phone (P06): 6/7
  - time limit (P08): 6/7
  - case match (QA01): 5/7
  - consistency (QA02): 6/7
- **Detection: none of the 4 defects that need AI was found.**
  - F1-v2 (reason removed): Nano called the reason "clear", citing "Your application is denied.", and its note restated the case record's reason as if the notice gave it.
  - F1-v4 (wrong reason): its reply was truncated before the case-record check.
  - F1-v5 (phone removed): it cited a sentence that has no phone number.
  - F1-v6 (two due dates): it said nothing conflicts.
- **The verifier** accepted 31 answers, 2 of them wrong. Both are the F1-v2 judgments above, which turned a real omission into "met". It rejected 19 answers:
  - **10 were wrong.** These include all 6 false conference omissions, the phone and 60-day misreadings, and a false case mismatch. Two of the 10 were stopped only by a citation-count rule.
  - **9 were correct but badly cited:** five "nothing conflicts" answers with no citation, and four hearing-right answers citing a heading.
- **Uncertainty:** Nano never answered "review".
- **Latency:**
  - The session was ready in 13.2 s. The model was already downloaded, so this is loading time.
  - Inference took 3.0 to 14.6 s per notice, with a median of 11.6 s.
  - Time tracked output length. The four pretty-printed replies took 12.6 to 14.6 s, the three compact ones 7.9 to 10.6 s, and the truncated one 3.0 s.

**Configuration 2 (`ondevice-2`), designed from run 1.** The code is in `backend/app/services/review/ondevice.py`, and the Gemini path is unchanged.
- **Focused questions:** only the checks the rules left open are asked, one short question each. On these notices that is P02, QA01 and QA02, plus P06 on F1-v5.
- **Inputs:**
  - The reason question never sees the case record.
  - The consistency question sees only sentences that state dates, amounts, time limits, decisions or reasons.
  - Headings carry no number, so they cannot be cited.
- **Answers:** each answer lists evidence first and then a fixed choice, with no free-text note.
- **Extra checks for the unevaluated model:**
  - A reason must be more than the announcement of the decision.
  - A contradiction must cite two of the sentences the model was shown.
- **Policy:** Nano may settle a check only when the verifier can confirm the cited text. Its answers that "the reason matches the case record" and that "nothing conflicts" cannot be confirmed, so they are shown to a person and the check stays in the queue.

**Offline checks of configuration 2.** These were made without the real model and are post-hoc development checks.
- **Ideal answers:** perfectly correct answers for F1 reach all 7 defects, with no misses and no false problems. The verifier therefore does not discard correct answers here.
- **Gemini's answers in the new format:** the recorded Gemini judgments for all 40 development notices, translated into configuration-2 answers, reach 32 of 34 defects. Those are the same two misses Gemini has, with 0 false problems.
- **The cost of the policy:** 76 cells go to a person instead of 10, which is about 1.6 more per notice.
- **A known gap:** two contradictions on uncertain cells (F2-v4, F4-v4) are between a reason and a differently worded worksheet result. They fall outside the consistency question's sentence filter and go to a person.

**Not yet measured:** configuration 2 with the real model. The next step is an owner run of `/nano-check` on all 40 development notices. It exports configuration 2's per-question answers and timings for the same offline scoring.

### Run 2: configuration 2 on all 40 development notices (development testing, 2026-12-11)

The owner ran `/nano-check` over all 40 development notices in Chrome 158, using configuration 2 (`860617f6…`). Nano answered 132 questions with no failures and no unparseable answers. The export is `evals/on-device/nano-check-2-dev-2026-12-11.json`, and the analysis made with that same configuration is next to it as `.report.json`. `tests/test_on_device_analysis.py` pins both.

| NoticeGuard's final outcome, 280 cells | Rules only | Rules + Nano, configuration 2 | Rules + recorded Gemini Flash-Lite |
|---|---:|---:|---:|
| Labeled defects found (of 34) | 16 | 19 | 32 |
| False problems | 0 | **18** | 0 |
| Defects hidden as "met" | 0 | **5** | 0 |
| Problems reported with the wrong sentences (counted as missed) | 0 | 2 | 0 |
| Confident calls on uncertain cells | 0 | 4 | 4 |

**What Nano's answers show.** Counts are by question, against the labels.
- **Case record (QA01): it separated perfectly.**
  - It said "different" on all 5 swapped reasons and "same" on all 35 other notices, including the 3 uncertain ones.
  - Each time it listed the real reason sentence. Two findings were lost only because configuration 2 cited Nano's *first* listed sentence: "We denied your application." in one case and "Reason for decision." in the other.
- **Vague reasons (P02): it never answered "vague".**
  - It said "specific" on all 38 notices that had any reason, including the 3 vague ones. One was "Your household is not eligible for SNAP benefits at this time." The verifier accepted those, which hid 3 defects.
  - It answered "unsure" on both notices with no reason. That is a correct abstention, but it is not a detection.
- **Contradictions (QA02): it did not identify contradictions. It labeled related sentences as conflicting.**
  - It answered "conflict" on 18 of the 34 clean notices it was asked about. Every one of those pairs a decision with the sentence that explains it, as in "We denied your application." with "Because your household's income is above the limit…", or a decision with the application date.
  - Of the 2 real contradictions it was asked about, it said "none" on one and cited an unrelated pair on the other.
  - The verifier accepted 18 of these as findings, because for a contradiction it can only check that two different sentences were cited.
- **Phone (P06): it said "given" on all 6 notices whose office phone had been removed.** It cited addresses, a portal, a hearing line and a legal-aid number. The verifier rejected 4. It accepted 2, because its phone check, unlike the rules, counted any number. That check is now fixed (see [decisions](DECISIONS.md#on-device-ai-after-run-2--2026-12-11)).
- **Uncertainty:** 11 "unsure" answers, compared with none in run 1.
- **Latency:**
  - Each question took 0.8 to 1.8 s, with a median of 1.1 s.
  - Each notice took a median of 3.7 s, with a maximum of 7.2 s for six questions.
  - The session was ready in 12.5 s, which is model loading.
  - On the same 8 F1 notices, the median was 3.5 s against 11.6 s in run 1.

**Run 1 against run 2 on the same 8 F1 notices (7 labeled defects):**

| | Configuration 1 | Configuration 2 |
|---|---:|---:|
| Defects found | 3, all by the rules | 4: the rules, plus the swapped reason |
| Defects hidden as "met" | 1 | 0 |
| False problems | 0 | 3, all false contradictions |
| Median time per notice | 11.6 s | 3.5 s |

**Configuration 3 (`ondevice-3`).** This configuration was chosen after seeing run 2, so it is a development decision, not a result.
- **Scope:** Nano is asked only the case-record question. The question, its input and the system prompt are byte-identical to configuration 2's, and a test pins their digest, so run 2's answers apply unchanged.
- **Citations:** a "different" answer now cites the most substantive reason sentence Nano listed. A sentence that only announces the decision, or a heading, does not count.
- **"Same":** still goes to a person.
- **Run 2's answers re-verified under configuration 3 (post-hoc, development data):**
  - 21 of 34 defects found: the rules' 16, plus all 5 case mismatches.
  - 0 false problems.
  - 0 defects hidden.
  - 0 confident calls on uncertain cells.
  - One question per notice, about 1.1 s after the model has loaded.
- **Independent measurement:** the only one will come from the frozen sealed-tier run pre-registered in [decisions](DECISIONS.md#on-device-ai-after-run-2--2026-12-11).

### Sealed tier: the pre-registered run of configuration 3 (2026-12-12)

**This is the only independent measurement of the on-device model.** It is separate from the development runs above. The owner ran `/nano-check` once on the 40 sealed notices in Chrome 158, using configuration 3 (`376935e7…3c72`). That configuration was frozen in commit 8cf6658, with its decision rule, before any on-device model saw a sealed notice. The export is `evals/on-device/nano-check-3-sealed-2026-12-12.json` and its as-run analysis is `.report.json`. There was one run, with no retries and no failures. `tests/test_on_device_analysis.py` reproduces the analysis and pins the configuration that ships.

**Prior exposure to the sealed tier, disclosed:**
- After the frozen Gemini runs on 2026-12-11, the operator inspected 3 discordant and 10 uncertain cells. Post-hoc verifier r2 came from that inspection.
- Configuration 3 was designed from development data only.
- Before the run, I passed the sealed notices through the pipeline with a placeholder model, to confirm that each one gets exactly one question. I looked at counts and one row's status, not at labels, notice text or outcomes.
- The sealed tier therefore isn't pristine, but nothing in configuration 3 was chosen from it.

| Sealed tier, 280 cells (35 labeled defects) | Rules alone | Rules + Nano, configuration 3 | NoticeGuard with Gemini Flash-Lite (frozen) |
|---|---:|---:|---:|
| Defects found | 15 | **20** | 35 |
| False problems | 0 | **0** | 0 |
| Defects hidden as "met" | 0 | **0** | 0 |
| Confident calls on uncertain cells | 0 | **0** | 10 (5 with post-hoc r2) |
| AI requests leaving the device | none | **none** | 40 to Google's API |

Nano is asked only one question. Its column measures what that question adds to the rules; it is not a comparison of model quality with Gemini.

**The case-record check.**
- **Case mismatches:** it found **5 of 5**, each citing exactly the labeled sentence. In one notice, Nano listed the decision sentence before the reason; the finding cites the reason, as configuration 3 intends.
- **False alarms:** none of the 27 notices whose reason is correct got a case-mismatch finding.
- **Uncertain cells:** Nano said "same" on all 8, including 5 notices that give only a generic reason such as "Your household does not meet the eligibility requirements". Configuration 3 sends "same" to a person, so none of these became a confident call. Accepting "same" would have made all 8 confident calls.
- **Statistical caution:** with 5 mismatches, the one-sided 95% lower bound for detection is 55%. With 0 false alarms in 27, the upper bound for false alarms is 10.5%. The swapped reasons in this corpus are clear-cut: a different category of reason, such as income instead of identity verification.
- **Latency:**
  - 1.0 to 1.9 s per notice, with a median of 1.3 s.
  - The session was ready in 12.5 s, which is model loading.

**Pre-registered decision:** the rule required at least 3 of 5 found and no false mismatch on a clean notice. It is **met**, so the on-device case-record check stays in the visitor flow.
