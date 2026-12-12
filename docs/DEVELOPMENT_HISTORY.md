# Development history

NoticeGuard was developed in a private repository from 2026-12-02 to 2026-12-12. This public repository is a snapshot of that repository at commit `4cbfd63`, exported on 2026-12-12. The private repository and its full history are kept unchanged.

## What this snapshot leaves out

These were kept private:
- two third-party, AI-generated research reports used for planning (ChatGPT Deep Research), and their summary
- internal planning and progress logs
- a demo recording script
- instructions for the AI coding agents

No code, test, policy source, evaluation input, label, prediction, receipt or result was removed.

In 5 protocol files (`evals/v2/protocol/agreement.py`, `evals/v2/protocol/audit_sealed.py`, `evals/v2/protocol/extract_report.py`, `evals/v2/protocol/labeler_prompt_S1_rendered.md`, `evals/v2/protocol/sealed_author_prompt_S1_rendered.md`), local machine path prefixes were replaced with `<home>`, `<temp>` or `<claude-project>`. Nothing else in them changed, and no hash or manifest covers these files. The agent transcripts that the audit scripts read were never part of either repository. Their audit results are in `evals/v2/sealed/manifest.json` and `evals/v2/sealed/blind/audit.json`.

The decisions, incidents and post-freeze changes are in [DECISIONS.md](DECISIONS.md), and the evaluation method and results are in [EVALUATION.md](EVALUATION.md).

## How it was built

The author directed and reviewed the work. AI coding agents (Anthropic's Claude, used through Claude Code) wrote most of the code, tests and documentation, and the commits below carry `Co-Authored-By` lines. Separate, isolated AI agents wrote the evaluation corpus v2, as described in [EVALUATION.md](EVALUATION.md).

## Every development commit (55, oldest first)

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
