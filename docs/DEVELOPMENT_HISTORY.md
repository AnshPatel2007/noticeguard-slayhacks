# Development history

**NoticeGuard is a research prototype, for testing with made-up letters only.** It missed its safety target: 3 of 50 held-out letters had a harmful error ([results](../evals/v3/README.md#sealed-result-2026-12-22-held-out)). It was published for the SLAY HACKS 2026 submission as an exception to its own release gate, which it did not pass.

NoticeGuard was developed in a private repository from 2026-12-02 to 2026-12-23. This public repository is a snapshot of that repository at commit `413a04c`, exported on 2026-12-23. The private repository and its full history are kept unchanged.

## What this snapshot leaves out

These were kept private:
- two third-party, AI-generated research reports used for planning (ChatGPT Deep Research), and their summary
- internal planning and progress logs
- a demo recording script, a draft of the hackathon submission text and the author's task list
- instructions for the AI coding agents

No code, test, policy source, evaluation input, label, prediction, receipt or result was removed. Some evaluation files were never in either repository:
- the 50 sealed and 20 reserve letters of evaluation v3, with their labels, second labels and adjudication record. Their SHA-256 fingerprints are in `evals/v3/freeze.json`. The reserve is still sealed.
- the per-letter results of the sealed run. The printed summaries, and the fingerprints of the full files, are in `evals/v3/sealed-runs/`.
- the author's own photographs of development letters. Their results are in `evals/v3/SCREEN_PHOTOS.md`.

In 5 protocol files (`evals/v2/protocol/agreement.py`, `evals/v2/protocol/audit_sealed.py`, `evals/v2/protocol/extract_report.py`, `evals/v2/protocol/labeler_prompt_S1_rendered.md`, `evals/v2/protocol/sealed_author_prompt_S1_rendered.md`), local machine path prefixes were replaced with `<home>`, `<temp>` or `<claude-project>`. Nothing else in them changed, and no hash or manifest covers these files. The agent transcripts that the audit scripts read were never part of either repository. Their audit results are in `evals/v2/sealed/manifest.json` and `evals/v2/sealed/blind/audit.json`.

The decisions, incidents and post-freeze changes are in [DECISIONS.md](DECISIONS.md). The current app's evaluation is in [evals/v3](../evals/v3/README.md), and the earlier tool's is in [EVALUATION.md](EVALUATION.md).

## How it was built

The author directed and reviewed the work. AI coding agents (Anthropic's Claude, used through Claude Code) wrote most of the code, tests and documentation, and the commits below carry `Co-Authored-By` lines. Separate, isolated AI agents wrote the evaluation letters, as described in [evals/v3](../evals/v3/README.md) and [EVALUATION.md](EVALUATION.md).

## Every development commit (108, oldest first)

| Date | Commit | Summary |
|---|---|---|
| 2026-12-02 | `189a867` | chore: initialize NoticeGuard project |
| 2026-12-02 | `c4f1732` | chore: initialize Next.js frontend and UI components |
| 2026-12-02 | `cbb36a1` | chore: initialize Next.js frontend and UI components |
| 2026-12-02 | `2319758` | chore: initialize FastAPI backend and testing infrastructure |
| 2026-12-03 | `0228fac` | fix: modernize API tests and normalize backend formatting |
| 2026-12-03 | `0d602ba` | chore: configure Gemini AI SDK and secure environment foundation |
| 2026-12-03 | `a542780` | feat: establish typed frontend backend integration |
| 2026-12-03 | `0438c42` | chore: automate development startup testing and continuous integration |
| 2026-12-03 | `402a13f` | fix: resolve Windows executable path for Playwright |
| 2026-12-04 | `df9a8df` | docs: establish NoticeGuard research architecture and engineering handoff |
| 2026-12-04 | `437468e` | feat: establish versioned NY SNAP policy source registry |
| 2026-12-04 | `38933d8` | feat: implement scoped SNAP policy contract and applicability validation |
| 2026-12-04 | `90ae58d` | feat: establish frozen synthetic evaluation corpus and offline scoring baseline |
| 2026-12-05 | `947b20e` | feat: implement evidence-grounded deterministic audit and regression engine |
| 2026-12-05 | `84a4d27` | feat: implement accessible NoticeGuard reviewer workspace |
| 2026-12-05 | `c8fb47c` | feat: integrate evidence-validated semantic AI and reproducible Gemini evaluation |
| 2026-12-11 | `e8e1d2c` | feat: request-keyed AI replay, row-level validation and a legible reviewer |
| 2026-12-11 | `ec008e6` | eval: pre-register independently authored corpus v2 before any system run |
| 2026-12-11 | `0ffcedf` | feat: contract 2.0.0, sentence-level review pipeline, verified semantic-2 and corpus v2 scoring |
| 2026-12-11 | `d02c4f7` | feat: enforce live-request limits at the transmission boundary; freeze systems for the sealed run |
| 2026-12-11 | `751a044` | eval+feat: sealed NoticeGuard run (40/40 validated); v2 reviewer API, catalog and template test suite |
| 2026-12-11 | `535ffb4` | fix(eval): baseline arm crashed on any omission reply; post-freeze, identity unchanged |
| 2026-12-11 | `0a6569b` | feat(live): deliberate one-time retry of transport-failed requests, still counted |
| 2026-12-11 | `472eaf1` | fix(review): say when a missing enclosure is why absence cannot be proven (post-freeze) |
| 2026-12-11 | `42d0882` | feat(live): record a failed transmission's HTTP code and status, never its text |
| 2026-12-11 | `984828b` | fix(ui): template test suite no longer widens the page on phones |
| 2026-12-11 | `e38b6c9` | docs: record the sealed baseline run's crash fix, provider halts and current state |
| 2026-12-11 | `63a7f76` | eval: sealed one-shot baseline complete (40/40 validated); frozen comparison |
| 2026-12-11 | `4854918` | fix(review): a reason judged vague cannot match the case record either (post-hoc) |
| 2026-12-11 | `587f4d4` | eval: recover the two failed development notices (F5-v6, F5-v8); store complete |
| 2026-12-11 | `9cf13f7` | docs: sealed comparison results, what they show, limitations and post-freeze changes |
| 2026-12-11 | `51cb6e8` | feat: edit a revision and recheck it live with the rules |
| 2026-12-11 | `fd9e904` | docs: honest README and a demo script that matches the running app |
| 2026-12-11 | `7e0302f` | docs: progress after edit-and-recheck, README and demo script |
| 2026-12-11 | `50c10ac` | fix(ui): tell visitors to use synthetic text only in the editor |
| 2026-12-11 | `b43c8fa` | feat: check your own notices; verified AI on the visitor's own device |
| 2026-12-11 | `4845e96` | policy: contract 2.0.1 citation-only revision and the status of each legal reference |
| 2026-12-11 | `3556073` | deploy: Render + Vercel configuration (not deployed), cold-start handling, headers |
| 2026-12-11 | `8ff6f9a` | docs: README, demo script, decisions and checkpoint 4 for own notices and on-device AI |
| 2026-12-11 | `8068f0c` | feat: prove on-device inference happened; /nano-check diagnostic; precise data flow |
| 2026-12-11 | `6c1c4cc` | docs: MIT license, third-party notices, precise data flow; public snapshot exporter |
| 2026-12-11 | `5a7df95` | chore: exporter redacts local path prefixes in protocol files and records it |
| 2026-12-11 | `d9fef99` | chore: exporter no longer flags the generic .claude directory name |
| 2026-12-11 | `bd6fbfe` | fix(a11y): keep focus in the results after on-device AI verification |
| 2026-12-11 | `e8b7d28` | feat(nano-check): show the one-time model download progress |
| 2026-12-11 | `97c96c0` | feat(on-device): focused Gemini Nano questions after its first real run |
| 2026-12-11 | `16d6ab2` | docs: private Devpost submission draft, kept out of the public export |
| 2026-12-11 | `f7c06fd` | eval: preserve Gemini Nano run 2 (configuration 2, 40 development notices) and as-run analyses |
| 2026-12-11 | `8cf6658` | feat(on-device): Nano checks only the case-record match; configuration 3 frozen for a sealed run |
| 2026-12-12 | `a5c5313` | eval: preserve the pre-registered sealed Gemini Nano run (configuration 3) and its as-run analysis |
| 2026-12-12 | `8cf0bed` | docs+deploy: record the sealed on-device result; run the Render service from the repo root |
| 2026-12-12 | `a6f0dcd` | fix(eval): on-device scorer reads Gemini's committed receipts, never the local ledger |
| 2026-12-12 | `dfd1d6a` | release: footer links to the evaluation and source; deploy, demo and submission docs final |
| 2026-12-12 | `e922b99` | feat(ux): rebuild the product around a person with a document to check |
| 2026-12-12 | `4cbfd63` | chore: mark documents and images binary so line-ending conversion never alters them |
| 2026-12-14 | `20de5eb` | eval(v3): pre-registered protocol, development letters and freeze hashes |
| 2026-12-14 | `933f2a5` | feat(web): rebuild NoticeGuard for people who receive benefit letters |
| 2026-12-14 | `b7ea986` | docs: lead with the rebuilt app; preserve the agency tool's README |
| 2026-12-14 | `5e4de03` | fix(web): strict same-origin privacy checks; Windows export fix; deploy checker |
| 2026-12-14 | `ec1e5ac` | feat(web): photo safeguards, offline, adversarial fixes, on-device second reader (off) |
| 2026-12-14 | `18f6046` | docs: photo results, Amendment 2, decisions, progress, submission draft |
| 2026-12-14 | `3366509` | deploy(web): pin the Other preset, disable Git deployments, live checks |
| 2026-12-14 | `d6318bc` | fix(web): managed-care appeals, outcome categories, fewer false phone flags |
| 2026-12-14 | `ccf06f9` | feat(web): check the number to call on letters read from a photo |
| 2026-12-14 | `cca0c2d` | fix(web): clearer plans from a full experience review |
| 2026-12-14 | `649c073` | feat(web): real-photo test kit; HEIC message; closure summary states repayment |
| 2026-12-14 | `e2b85db` | fix(web): never offer the person's own number or a legal help line as the office |
| 2026-12-14 | `92e23cf` | fix(web): a health plan cutting care: keep-the-care right, its date first, a call button |
| 2026-12-14 | `c0b6075` | docs: owner testing kits, photo outcomes, deploy state, checkpoint 11 |
| 2026-12-15 | `e5a78a7` | feat(web): say on every page, and on printed plans, that this is a test version |
| 2026-12-15 | `108dcfa` | deploy(web): never upload the testing printouts or real photos |
| 2026-12-15 | `1256669` | fix(web): partial outcomes reviewed one by one; unreadable interview kept; confirm simulation |
| 2026-12-15 | `e13a1da` | fix(web): a date whose month word a photo garbled is reported, never silently dropped |
| 2026-12-15 | `d420e9c` | docs: partial-outcome review, disputed outcomes, rights for review, owner tasks, redeploy record |
| 2026-12-15 | `524599c` | fix(web): managed-care continuation, appeal decisions, letter-date question, unreadable photos |
| 2026-12-15 | `b4cbdf8` | docs: 524599c deployed and verified; guides, tasks and progress updated |
| 2026-12-15 | `ae1f466` | evals(v3): refresh sealed-label fingerprints after the owner's adjudication |
| 2026-12-15 | `6c32beb` | fix(web): preliminary rights review corrections; plan guidance only for Medicaid plan letters |
| 2026-12-15 | `06a2adb` | docs: 6c32beb deployed and verified (third 2026-12-15 redeploy) |
| 2026-12-15 | `8fc4e8d` | fix(web): final AI-assisted rights review corrections (SNAP, Medicaid, plan appeals) |
| 2026-12-15 | `de65e06` | docs: 8fc4e8d deployed and verified (fourth 2026-12-15 redeploy) |
| 2026-12-15 | `1edf8c0` | evals(v3): screen-photo baseline and OCR root-cause investigation |
| 2026-12-15 | `c55c1b3` | feat(web): stage 1 photo fixes: page timestamps, per-page retakes, PDF advice |
| 2026-12-15 | `9c889f9` | feat(web): stage 2: background normalization before OCR; flag deadlines without a stated purpose |
| 2026-12-15 | `280af6e` | fix(web): normalize every area, as the evaluation measured (remove the untested dark-area rule) |
| 2026-12-15 | `cde9ebb` | fix(web): stage 3 regressions: page-edge bars, lost list colons, misread "gift" |
| 2026-12-15 | `1396633` | docs: stage 3 results for the approved photo changes; deployment decision pending |
| 2026-12-15 | `d83d59b` | fix(web): incomplete OCR can't produce sure deadlines or misleading actions |
| 2026-12-15 | `0642437` | fix(web): release candidate without background normalization (original photo preparation) |
| 2026-12-15 | `9ae578d` | docs: stage 4 results; normalization rejected; release candidate 0642437 |
| 2026-12-15 | `2b54f01` | docs: 0642437 deployed and verified; normalization excluded (owner's decision) |
| 2026-12-22 | `4415a93` | docs: testing kits use paths relative to the repository; owner task list kept private in the public export |
| 2026-12-22 | `4f33be1` | docs: Gemini Nano runtime failure recorded; submission and limitations prepared |
| 2026-12-22 | `722be64` | evals(v3): engine frozen at 0642437; sealed fingerprints and live site verified |
| 2026-12-22 | `6cdd7fe` | evals(v3): official sealed result recorded; submission as a research prototype |
| 2026-12-22 | `97d6cee` | docs(web): post-freeze, wording only: say plainly that this is a test prototype |
| 2026-12-22 | `e0a7859` | evals(v3): record the approved post-freeze wording change; stricter freeze check |
| 2026-12-22 | `fecc7b4` | docs: publication as a research prototype; redeploy record; original app guarded |
| 2026-12-22 | `6522b11` | docs: checkpoint 23, live text corrected and public snapshot ready to push |
| 2026-12-22 | `652c702` | docs(web): post-freeze, wording only: say we may miss information |
| 2026-12-22 | `8ba45d8` | evals(v3): record the second approved post-freeze wording change |
| 2026-12-22 | `da07421` | docs: second wording-only redeploy recorded and verified |
| 2026-12-22 | `8ec3ace` | docs: public snapshot pushed; checks passed; original app untouched |
| 2026-12-22 | `9b54afb` | docs: disclose the photo-crop defect; correct the README and submission claims |
| 2026-12-22 | `9ad6474` | docs: record the Devpost entry, the YouTube link and the verified push |
| 2026-12-22 | `e1303f2` | docs: submitted to SLAY HACKS on Devpost |
| 2026-12-23 | `55072d8` | docs: a clearer README with the video, screenshots and a map of the repository |
| 2026-12-23 | `413a04c` | docs: a how-it-works picture that GitHub's diagram buttons can't cover |
