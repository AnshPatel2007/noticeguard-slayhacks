# Photo evaluation runs (development letters)

These are the scored results of the photo evaluations, kept so every number in
[SCREEN_PHOTOS.md](../SCREEN_PHOTOS.md) can be checked. All are **development results**: the 30
development letters, as 150 simulated photos (5 conditions) and as the owner's 32 screen photos.
They are not independent evidence.

## 2026-12-15

`scores/<pipeline>/` holds the output of `web/scripts/eval.ts --out` for each set and workflow:
`typed`, `<condition>` (as shown), `<condition>-ca` ("Continue anyway"), `<condition>-c` (after the
confirm screen), and the same for `screen`. The recorded baseline names its screen files
`screen--continue-anyway.json` and `screen--confirm.json`.

| Folder | Photo preparation | Engine | Readings |
|---|---|---|---|
| `recorded-baseline` | Original (as live) | Before stage 1 (`1edf8c0`) | `photo-dev-v2` and the owner's `screen-photos/results/real` |
| `stage3-reported` | Unconditional normalization | `cde9ebb` | `post-sim`, `post-screen` |
| `original` | Original (same day, normalization off) | Final (`d83d59b`) | `off-sim`, `off-screen` |
| `unconditional` | Unconditional normalization (U) | Final | `post-sim`, `post-screen` |
| `n2` | N2: background from the bright pixels | Final | `v-N2-*` |
| `n2-n3` | N2 plus flattening below 30–50% | Final | `v-N2N3-*` |
| `n3` | U plus flattening below 30–50% of the paper level | Final | `v-N3-*` |
| `n3-wide` | U plus flattening below 20–30% only | Final | `v-N3b-*` |
| `adaptive-n3` | Original when the light is even, N3 when not | Final | `a-N3-*` (assembled) |
| `adaptive-n3-wide` | Original when the light is even, N3b when not | Final | `a-N3b-*` (assembled) |

**Readings** (the OCR text of every photo, about 50 MB) are kept locally, out of git, in
`web/photo-runs/2026-12-15/readings/<name>/`. In the scores, `<scratch>/<name>` refers to that folder
and `<repo>` to the repository.

**Variants** ran in a scratch copy of the app, never in the app itself: `tools/variants.ts` (the
preparation variants, including the lighting statistics each page recorded), `tools/scratch-image.ts.diff`
and `tools/patch-*.cjs` (how the copy and its photo harness were changed). The adaptive results were
assembled page by page from the original and normalized readings (`tools/assemble.mts`): OCR is
deterministic per page, and the rule sees only the image's lighting statistics, never the OCR result.

**Tools as run** (paths replaced by `<scratch>` and `<repo>`): `score.sh` (scores one run),
`compare2.mts` (two runs, every change), `summary.mts` (pipelines side by side), `support.mts` (dates shown
as sure but not in the letter; actions added or lost against the letter's clean text), `prepstats.mts`
(lighting statistics), `scamcheck.mts`, `missing.mts`, `mutate.cjs` (the mutation check of the engine
safeguards).

`summary.txt` puts all pipelines side by side: outcomes in the three workflows, accuracy, harmful
outcomes, text read and time. The release candidate (`0642437`) was verified by reading all photos
again: its 160 readings have the same text as `original`, so its scores are those in `scores/original/`.
