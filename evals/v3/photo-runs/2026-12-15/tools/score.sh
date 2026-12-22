#!/bin/sh
# Scores one run with the current engine. Run from web/. Usage: sh score.sh <out dir> <sim reads dir> <screen reads dir>
# (all three relative to the scratchpad, except a screen dir starting with screen-photos/, relative to web/)
S="<scratch>"
OUT="$S/$1"; SIM="$S/$2"; case "$3" in screen-photos/*) SCR="$3" ;; *) SCR="$S/$3" ;; esac
mkdir -p "$OUT"
node scripts/eval.ts ../evals/v3/dev --quiet --out "$OUT/typed.json" >/dev/null 2>&1 || echo "typed failed"
node scripts/eval.ts ../evals/v3/dev --quiet --confirm --out "$OUT/typed-c.json" >/dev/null 2>&1 || echo "typed-c failed"
for c in flat tilted shadow blurry far; do
  node scripts/eval.ts ../evals/v3/dev --quiet --read "$SIM/$c" --out "$OUT/$c.json" >/dev/null 2>&1 || echo "$c failed"
  node scripts/eval.ts ../evals/v3/dev --quiet --read "$SIM/$c" --continue-anyway --out "$OUT/$c-ca.json" >/dev/null 2>&1 || echo "$c-ca failed"
  node scripts/eval.ts ../evals/v3/dev --quiet --read "$SIM/$c" --confirm --out "$OUT/$c-c.json" >/dev/null 2>&1 || echo "$c-c failed"
done
node scripts/eval.ts ../evals/v3/dev --quiet --read "$SCR" --only-read --out "$OUT/screen.json" >/dev/null 2>&1 || echo "screen failed"
node scripts/eval.ts ../evals/v3/dev --quiet --read "$SCR" --only-read --continue-anyway --out "$OUT/screen-ca.json" >/dev/null 2>&1 || echo "screen-ca failed"
node scripts/eval.ts ../evals/v3/dev --quiet --read "$SCR" --only-read --confirm --out "$OUT/screen-c.json" >/dev/null 2>&1 || echo "screen-c failed"
echo "scored $1"
