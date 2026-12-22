# NoticeGuard: the earlier agency tool

> **This is the earlier NoticeGuard: a regression-testing tool for agency notice templates (Dec 4 to 12, 2026).** Its application code is preserved unchanged in `frontend/`, `backend/`, `policies/` and `evals/v1`/`v2`. The current product, for people who receive letters, is described in the [README](../README.md).

**Regression testing for benefit denial notices.** When an agency revises a notice template, the information a family needs can quietly disappear or stop matching the decision: the reason for the denial, the right to a fair hearing, the 90-day deadline, the phone number to call. NoticeGuard checks each revision against the case decision behind it. It shows what the revision newly broke, fixed or left unchanged, and it cites the exact passage and regulation for every finding.

It is built for the people who own notice templates: agency quality and policy staff, and the legal-aid reviewers who audit them. It is advisory and never decides eligibility. A person makes every decision.

> **Pilot scope:** English-language New York SNAP initial-application denials, using synthetic notices only. Built for SLAY HACKS 2026.

## What you can do in the app

- **Check a notice in two steps.**
  - Upload a PDF, Word or text file, or paste the text, then select **Check notice**. Nothing else is required.
  - The report says plainly whether the notice is ready, in three lists: **To fix**, **Check yourself** and **Looks good**.
  - Every problem quotes the sentence, highlights it in the notice, says how to fix it and links the legal requirement.
- **See what a revision changed.** Add the earlier version, and the report marks each problem as new or already there, and lists what was fixed.
- **Check the reason against the case file.** Optionally, give the reason on file for the denial:
  - NoticeGuard looks for a notice that states a different decision.
  - In desktop Chrome 148 or later, Chrome's built-in Gemini Nano compares the reasons on your computer, in about a second.
  - A different reason becomes a finding that cites the sentence. A match still goes to a person.
- **Share the result.** Copy the report as text, or print it or save it as a PDF.
- **Try the examples.** Seven curated revisions from five fictional counties show what NoticeGuard catches, with AI judgments recorded in advance. Turn the AI off to see what the fixed rules find alone. You can also run every version of a template at once, like a test suite, or change an example yourself and check it again.

Your document is checked in memory on NoticeGuard's server and is not stored. It is never sent to an AI service.

## How it works

1. **Rules** check required content deterministically: the hearing and conference rights, the 90-day hearing deadline and the SNAP office phone. They can prove something is *absent*, because they search every page of a complete packet. When the text is ambiguous they route the check to a person instead of guessing.
2. **AI** (Gemini 3.1 Flash-Lite) judges what rules cannot: whether the stated reason is specific, whether it matches the case record, and whether two statements contradict each other. It sees numbered sentences and may cite only sentence numbers.
3. **Verification** checks every AI judgment before use. Cited sentences must carry the claimed content, a claimed omission must survive a full search, and judgments must be mutually consistent. Rejected or uncertain judgments go to the reader as **Check yourself**, with what to look for. Some judgments can be checked only for form. For a claimed contradiction, the verifier can confirm only that two different sentences are cited, not that they conflict. For "this reason is specific", it can confirm only that a reason sentence is cited.

Each report has a collapsed **How this was checked** section. It says which checks were made by fixed rules and which by AI, and how many AI answers were used or rejected. In the example "The letter is streamlined", Gemini called a vague reason a match for the case record, and the verifier rejected that.

There are two AI sources, and both are treated as untrusted:
- **Examples** play back **recorded** Gemini 3.1 Flash-Lite judgments, keyed to the exact request and re-verified on every run, so no API key is needed.
- **Your own text** can be judged only by Chrome's on-device Gemini Nano, a much smaller model. It answers one question: does the notice give the same reason as the case record? Asked everything else, it hurt more than it helped (see [below](#on-device-check-gemini-nano)).

Live Gemini inference is off by default. Every live request must pass one transmission boundary, which enforces an operator-opened batch, a hard cumulative cap, pacing and stop-on-failure.

## Evaluation: what the evidence does and does not show

Isolated agents wrote an evaluation corpus from a plain-language requirements spec. They had no access to NoticeGuard's code or prompts. It has 10 template families of 8 versions each, and a second labeler labeled the sealed tier blind. The systems were frozen before the sealed run.

**Sealed tier: 40 notices, 35 labeled defects, same model, one request per notice.** The plain-prompt baseline was given the same requirements spec the corpus authors used.

| | NoticeGuard | One plain prompt |
|---|---:|---:|
| Defects found / false alarms / missed | **35 / 0 / 0** | **33 / 1 / 2** |
| False alarms on the 10 correct notices | 0 | 0 |
| Confident answers where the labelers were uncertain | 10 | 5 |

- **Accuracy:** the two are close. The difference (2 of 35 defects) is not statistically significant. This does **not** show NoticeGuard is a more accurate detector than a well-written prompt.
- **Where the edge comes from:** only the deterministic rules. They proved two conference-right omissions that the plain prompt overlooked. They also caught a notice with two conflicting deadlines and sent it to a person, where the prompt raised a false alarm.
- **Calibration:** frozen NoticeGuard was *more* overconfident than the plain prompt. It called a reason both vague and matching the case record. A verifier fix found afterwards brings that to parity, but it is reported only as post-hoc.
- **Limitations:**
  - The defects are clear-cut by design (the labelers agreed on 35/35).
  - The sample is small and synthetic, written by AI agents.
  - Policy citations are prototype references.
  - The sealed tier has since been partially inspected.
  - None of this is evidence of production readiness.

The value NoticeGuard adds over a single prompt is the workflow, not better AI:
- deterministic checks that work with no AI at all
- citations verified against the exact text
- an explicit queue of uncertain checks for a person
- revision-to-revision testing that shows what a change newly broke

### On-device check (Gemini Nano)

This is a separate measurement of a different, much smaller model. It is not a comparison with the Gemini results above.

- **Development testing (40 development notices).** Asked everything Gemini is asked, Nano made NoticeGuard worse than its rules alone:
  - It called a decision and its own explanation a "contradiction" on 18 correct notices.
  - It called every vague reason "specific".
  - It said a phone number was given on all 6 notices whose phone had been removed.
- **The one question it answered well:** does the stated reason match the case record? On that, it separated the development notices perfectly. That is now the only question it is asked. A "match" still goes to a person, because no text can confirm it.
- **Sealed tier.** That configuration was frozen with a decision rule and then run once on the 40 sealed notices:

| Sealed tier, 35 labeled defects | Rules alone | Rules + on-device check |
|---|---:|---:|
| Defects found | 15 | **20** |
| False problems / defects hidden as "met" | 0 / 0 | **0 / 0** |
| Text sent to an AI service | none | **none** |

- **Results:** it found all 5 swapped reasons, each citing the right sentence. It raised no false mismatch on the 27 notices whose reason is correct. It took about 1.3 s per notice after a one-time model load of about 12 s.
- **Limits:** the sample is small (5 mismatches), and the swapped reasons were clear-cut. Nano had never seen the sealed notices, but the operator had inspected some sealed cells earlier for the Gemini error analysis. See [the on-device record](EVALUATION.md#sealed-tier-the-pre-registered-run-of-configuration-3-2026-12-12).

Full method, results and every post-freeze change: [docs/EVALUATION.md](EVALUATION.md). The decisions and incidents are in [docs/DECISIONS.md](DECISIONS.md).

## Run it locally (Windows)

Requires Python 3.13 and Node.js 26.

```powershell
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd ..

# Frontend
cd frontend
npm ci
npx playwright install chromium   # only needed for the browser tests
cd ..

# Start both servers, then open http://127.0.0.1:3000
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\dev.ps1

# All quality checks: Ruff, backend tests, frontend lint, build, type-check and browser tests
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\check.ps1
```

No API key is needed. The app defaults to offline mode with recorded AI judgments. `backend/.env.example` documents the live-AI settings. Live AI also requires an operator-opened batch: see `python -m scripts.live_batch --help` in `backend`.

## Safety and privacy

**How your text flows.** NoticeGuard is not a fully local app:

1. The browser sends notice text you edit or write, over HTTPS, to NoticeGuard's API server. The server runs the rules on it in memory and returns the result. It does not store or log the text. The hosts that carry the traffic, Render for the API and Vercel for the page, may keep ordinary request logs such as addresses and timing.
2. No AI service ever receives your text. The optional AI checks run inside your own browser, with Chrome's built-in Gemini Nano.
3. To verify those AI answers, the browser sends the notice text and the model's answers back to the same server. The server checks them in memory and does not store them.
4. The examples use AI judgments that Gemini 3.1 Flash-Lite made earlier on the synthetic catalog. The public server has no Gemini credentials.

Use synthetic text only. Do not paste a real person's notice.

- Every notice and case record is synthetic. Real claimant data must never be sent to a provider.
- Live AI accepts only byte-identical approved catalog text, and the public deployment has no Gemini key at all.
- Visitor text, whether edits or your own notices, is checked by rules in server memory and is not stored. It never reaches an AI service. AI judgments for it come only from the visitor's own browser and are verified like any other.
- Notice text is treated as untrusted data. Model output is restricted to the supplied checks and to sentences that actually exist.
- Findings are advisory. Reviewer notes stay in the browser session.

## Repository

| Path | Contents |
|---|---|
| `backend/app/services/review` | Contract 2.0.0 rules, the AI judgment and verification pipeline (`semantic.py`), and the on-device question and its checks (`ondevice.py`) |
| `backend/app/services/audit/gemini.py` | The single live transmission boundary and its ledger |
| `backend/evaluation` | Corpus loaders, the scorer, the plain-prompt baseline and the evaluation runner |
| `evals/v2` | The independently authored corpus, frozen runs, receipts and post-hoc re-scores |
| `evals/on-device` | Every real Gemini Nano run, exported raw from the browser, with its as-run analysis |
| `frontend/src/components/reviewer` | The reviewer workspace |
| `policies/ny-snap` | Policy source registry and contract |
| `docs` | Evaluation, decisions, architecture, constraints and progress |

## Related work

CLARA already addresses policy-grounded notice drafting and review. NoticeGuard's narrower focus is regression testing of template revisions, with deterministic checks and verified evidence.

## How it was built

NoticeGuard was built for SLAY HACKS 2026 by its author working with AI coding agents. Anthropic's Claude, used through Claude Code, wrote most of the code, tests and documentation under the author's direction and review, and commits carry `Co-Authored-By` lines. Separate, isolated AI agents wrote the evaluation corpus, as described in [docs/EVALUATION.md](EVALUATION.md).

This public repository is a snapshot of the private development repository. [docs/DEVELOPMENT_HISTORY.md](DEVELOPMENT_HISTORY.md) lists every development commit and what was not published. [docs/DECISIONS.md](DECISIONS.md) records the decisions, incidents and post-freeze changes.

## License

The original project code and documentation are released under the [MIT License](../LICENSE). Dependencies keep their own licenses, which are listed in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). The regulation citations in `policies/` point to public legal texts; they are references, not copies.
