// Checks the engine freeze and the sealed fingerprints before the sealed run.
// It hashes files and prints only file names and counts: never letter text or label contents.
//
//   node evals/v3/verify-freeze.mjs [sealed folder]      (default: ../NoticeGuard-sealed/v3 next to the repository)
//
// Exit code 0 means everything matches; 1 means something doesn't.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const sealed = resolve(process.argv[2] ?? join(repo, "..", "NoticeGuard-sealed", "v3"));
const record = JSON.parse(readFileSync(join(here, "freeze.json"), "utf8"));
const engine = JSON.parse(readFileSync(join(here, "engine-freeze.json"), "utf8"));

let ok = true;
const fail = (msg) => { ok = false; console.log("  MISMATCH: " + msg); };
const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
const sha256 = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

// 1. Engine: the code the scorer runs is the frozen commit's code.
console.log(`Engine freeze: ${engine.commit.slice(0, 7)} (${engine.frozen})`);
for (const [path, want] of Object.entries(engine.trees)) {
  const atCommit = git("rev-parse", `${engine.commit}:${path}`);
  if (atCommit !== want) fail(`${path} at the freeze commit is ${atCommit}, the record says ${want}`);
}
// The engine and the scorer never change, whatever is approved elsewhere.
for (const [path, want] of Object.entries(engine.must_not_change)) {
  if (git("rev-parse", `${engine.commit}:${path}`) !== want) fail(`${path} at the freeze commit differs from the record`);
  if (git("rev-parse", `HEAD:${path}`) !== want) fail(`${path} at HEAD differs from the freeze`);
  if (git("diff", "--name-only", engine.commit, "--", path)) fail(`${path} in the working tree differs from the freeze`);
}
// Any other difference under web/ must be an approved post-freeze change, with exactly that content.
const approved = Object.assign({}, ...engine.post_freeze_changes.map((c) => c.files));
const differs = [...new Set([
  ...git("diff", "--name-only", engine.commit, "--", "web").split("\n"),
  ...git("diff", "--name-only", engine.commit, "HEAD", "--", "web").split("\n"),
])].filter(Boolean);
const matches = (path) => approved[path] && existsSync(join(repo, path))
  && git("hash-object", path) === approved[path] && git("rev-parse", `HEAD:${path}`) === approved[path];
const changed = differs.filter((path) => !matches(path)).join("\n");
if (changed) fail(`unapproved differences from the freeze under web/:\n    ${changed.split("\n").join("\n    ")}`);
const untracked = git("ls-files", "--others", "--exclude-standard", "--", "web");
if (untracked) fail(`untracked files under web/:\n    ${untracked.split("\n").join("\n    ")}`);
const recordBlob = git("rev-parse", "HEAD:evals/v3/freeze.json");
if (recordBlob !== engine.sealed_record.blob) fail("evals/v3/freeze.json changed since the adjudicated refresh");
const recordDisk = git("hash-object", join(here, "freeze.json"));
if (recordDisk !== engine.sealed_record.blob) fail("evals/v3/freeze.json on disk differs from the committed record");
console.log(`  Engine and scorer: ${ok ? "identical to the freeze" : "see above"}`);
console.log(`  Rest of web/: ${changed || untracked ? "CHANGED" : differs.length ? `identical, except ${differs.length} files with approved post-freeze wording` : "identical to the freeze"}`);

// 2. Sealed files: every fingerprint in the adjudicated record, plus the supplementary ones.
if (!existsSync(sealed)) { console.log(`Sealed folder not found: ${sealed}`); process.exit(1); }
console.log(`Sealed folder: ${sealed}`);
const groups = [
  ["Fingerprinted files (letters and labels)", record.files],
  ["Audit files (second labels, adjudication record, label backup)", record.audit],
  ["Supplementary files (source notes, comparison scripts)", engine.supplementary.files],
];
const known = new Set();
for (const [name, entries] of groups) {
  let match = 0;
  for (const [path, want] of Object.entries(entries)) {
    known.add(path);
    const full = join(sealed, ...path.split("/"));
    if (!existsSync(full)) fail(`missing: ${path}`);
    else if (sha256(full) !== want) fail(`hash differs: ${path}`);
    else match++;
  }
  console.log(`  ${name}: ${match}/${Object.keys(entries).length} match`);
}

// 3. Nothing unrecorded that the scorer could pick up, or anything else new.
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [relative(sealed, full).split(sep).join("/")];
});
const extra = walk(sealed).filter((p) => !known.has(p) && !p.includes("/__pycache__/"));
const scored = extra.filter((p) => /^[AB]\/(letters|labels)\//.test(p));
const results = extra.filter((p) => /^A-results|^A-photos\//.test(p));
const other = extra.filter((p) => !scored.includes(p) && !results.includes(p));
if (scored.length) fail(`unrecorded files where the scorer reads:\n    ${scored.join("\n    ")}`);
if (other.length) fail(`other unrecorded files:\n    ${other.join("\n    ")}`);
console.log(`  Unrecorded files: ${scored.length + other.length}` + (results.length ? ` (plus ${results.length} result files from a sealed run)` : ""));

console.log(ok ? "OK: the engine is frozen and every sealed fingerprint matches." : "NOT OK: see the mismatches above. Don't run the sealed set until they are explained.");
process.exit(ok ? 0 : 1);
