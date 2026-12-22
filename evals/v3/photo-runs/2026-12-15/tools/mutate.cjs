// Mutation check: disable each new rule, confirm its test fails, restore the file. Run from web/.
const fs = require("fs");
const { execSync } = require("child_process");
const cases = [
  // (?!) never matches: the three new signs are switched off; the broadened PIN and fee patterns stay.
  ["scam: redundant signs", "src/engine/classify/types.data.ts", 's("store-card-pay", String.raw`', 's("store-card-pay", String.raw`(?!)', "src/engine/classify/classify.test.ts",
    [['s("card-codes", String.raw`', 's("card-codes", String.raw`(?!)'], ['s("card-and-pin", String.raw`', 's("card-and-pin", String.raw`(?!)']]],
  ["N1: far-future year", "src/engine/analyze.ts", "if (isoToDays(dueDate(d)) - isoToDays(today) > FAR_FUTURE_DAYS) flag(d, \"unusualDate\");", "", "src/engine/photo.test.ts"],
  ["N1: one-digit year slip on photos", "src/engine/analyze.ts", "if (d.basis === \"stated\" && yearSlip(Number(d.iso.slice(0, 4)), refYears)) flag(d, \"unusualDate\");", "", "src/engine/photo.test.ts"],
  ["reopen kept on photos", "src/engine/analyze.ts", "else if (procedural && photoPages.length) steps.push", "else if (false) steps.push", "src/engine/photo.test.ts"],
  ["unusual day count", "src/engine/analyze.ts", "if (d.basis === \"relative\" && d.math && !STANDARD_WINDOWS.has(d.math.days)) flag(d, \"unusualWindow\");", "", "src/engine/photo.test.ts"],
  ["damaged cue words", "src/engine/analyze.ts", "/ lead.length < DAMAGED_CUE_SHARE) flag(d, \"unclearPurpose\");", "/ lead.length < 0) flag(d, \"unclearPurpose\");", "src/engine/photo.test.ts"],
  ["unmarked check boxes", "src/engine/classify/classify.ts", "if (BOX_LINE.test(line) && !MARKED_BOX.test(line)) continue;", "", "src/engine/classify/classify.test.ts"],
  ["keep-benefits decision kept", "src/engine/analyze.ts", "if (photoPages.length && type === \"adverse\" && !role(\"keepBenefitsBy\")", "if (false && photoPages.length && type === \"adverse\" && !role(\"keepBenefitsBy\")", "src/engine/photo.test.ts"],
];
for (const [name, file, from, to, test, extra = []] of cases) {
  const original = fs.readFileSync(file, "utf8");
  let s = original;
  for (const [a, b] of [[from, to], ...extra]) {
    if (s.split(a).length !== 2) { console.log(`${name}: ANCHOR NOT FOUND (${a.slice(0, 50)})`); s = null; break; }
    s = s.replace(a, b);
  }
  if (s === null) continue;
  try {
    fs.writeFileSync(file, s);
    let out = "";
    try { out = execSync(`node --test "${test}"`, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { out = (e.stdout || "") + (e.stderr || ""); }
    const fail = Number((out.match(/ℹ fail (\d+)/) || [])[1] ?? -1);
    console.log(`${fail > 0 ? "caught " : "MISSED "} ${name}: ${fail} failing test(s) with the rule disabled`);
  } finally {
    fs.writeFileSync(file, original);
  }
}
execSync("git diff --quiet -- src/engine/classify/types.data.ts || true");
console.log("restored");
