# Sealed set A: the official run, 2026-12-22

One run of the 50 sealed letters (typed text) on the frozen engine, scored two ways. **These are the official held-out results for the frozen release.** What they mean, and their limits, are in the [evaluation report](../../README.md#sealed-result-2026-12-22-held-out).

| File | What it is |
|---|---|
| [`as-shown.json`](as-shown.json) | **The primary measure.** The plan as first shown, as if the person accepts everything without correcting it. |
| [`after-simulated-confirm.json`](after-simulated-confirm.json) | The secondary measure. A script completes the confirm screen, using the answer key. **No person took part.** |

**How it was run:**
- **By whom:** the owner, in their own terminal, on 2026-12-22 at 16:11 Central time.
- **Engine and scorer:** frozen at `0642437` ([engine-freeze.json](../../engine-freeze.json)). The freeze was committed about 5 hours before the run.
- **Commands,** from `web/`:

```
node scripts/eval.ts <sealed A> --quiet --out A-results.json
node scripts/eval.ts <sealed A> --quiet --confirm --out A-results-confirm.json
```

**What was recorded:**
- These two files hold the summaries exactly as the terminal printed them. The one edit is the folder path in `set`, shortened because it contained a personal folder name.
- A script copied them from the owner's message and checked that they are consistent: the outcomes add up to 50, and the misnamed letters and wrong key dates match the reason counts.
- The per-letter results stay in the sealed folder with the owner. The engine's builder (Claude, in the development session) has seen only these summaries, never a sealed letter, label or per-letter result.

**Integrity checks:**
- **At the freeze, about 5 hours before the run:** all sealed fingerprints matched, and the sealed folder held no result files.
- **After the run:** `verify-freeze.mjs` passed again. `web/` was unchanged, all 140 letters and labels and all 101 audit files matched, and the only new files were the two result files.

SHA-256 of the owner's full result files, so a later change would show:

| File | SHA-256 |
|---|---|
| `A-results.json` | `2153f20ae6b2dec39f71d62e5decb0fc5b1a2fe8a56f05437c6b7745d53b459d` |
| `A-results-confirm.json` | `815bd1fe8ccd321c840e82df631bc0f577bb413379d98e408bd3106c8132f0e9` |
