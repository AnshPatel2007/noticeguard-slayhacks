// Copies the in-browser reading tools (OCR engine, OCR language models, PDF reader) from
// node_modules into public/vendor/<package>@<version>/ so the app serves them from its own
// origin. Nothing is fetched from a CDN at runtime, and nothing here is committed to git
// (public/vendor is ignored), which also keeps the public exporter's 1 MB limit satisfied.
//
// It also writes public/vendor/manifest.json, listing every file and its size, so the
// privacy page can show exactly what the app may download and how big it is.

import { createRequire } from "node:module";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const vendor = join(root, "public", "vendor");

function packageDir(name) {
  return dirname(require.resolve(`${name}/package.json`));
}

function version(name) {
  return JSON.parse(readFileSync(join(packageDir(name), "package.json"), "utf8")).version;
}

/** Each group is downloaded only when the feature that needs it is used. */
const groups = [
  {
    id: "ocr-worker",
    purpose: "Reads text from photos (runs in a background thread in your browser)",
    pkg: "tesseract.js",
    files: [["dist/worker.min.js", "worker.min.js"]],
  },
  {
    id: "ocr-core",
    purpose: "The OCR engine itself. Your browser downloads only one of these, chosen by its features",
    pkg: "tesseract.js-core",
    files: [
      ["tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"],
      ["tesseract-core-simd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"],
      ["tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
    ],
  },
  {
    id: "ocr-eng",
    purpose: "English reading model for photos",
    pkg: "@tesseract.js-data/eng",
    dest: "tessdata",
    files: [["4.0.0_best_int/eng.traineddata.gz", "eng.traineddata.gz"]],
  },
  {
    id: "ocr-spa",
    purpose: "Spanish reading model for photos (only if you choose a Spanish letter)",
    pkg: "@tesseract.js-data/spa",
    dest: "tessdata",
    files: [["4.0.0_best_int/spa.traineddata.gz", "spa.traineddata.gz"]],
  },
  {
    id: "pdf",
    purpose: "Reads the text inside PDF files",
    pkg: "pdfjs-dist",
    files: [["build/pdf.worker.min.mjs", "pdf.worker.min.mjs"]],
    dirs: [["cmaps", "cmaps"], ["standard_fonts", "standard_fonts"], ["wasm", "wasm"]],
  },
];

function sizeOf(path) {
  const st = statSync(path);
  if (!st.isDirectory()) return st.size;
  return readdirSync(path).reduce((total, name) => total + sizeOf(join(path, name)), 0);
}

function sameFile(src, dest) {
  if (!existsSync(dest)) return false;
  const a = statSync(src);
  const b = statSync(dest);
  return a.size === b.size && b.mtimeMs >= a.mtimeMs;
}

const manifest = { generated: "by scripts/vendor-assets.mjs", groups: [] };
const keep = new Set();
mkdirSync(vendor, { recursive: true });

for (const group of groups) {
  const ver = version(group.pkg);
  // tesseract.js loads every language model from one folder, so the models share "tessdata@<ver>".
  const folder = `${group.dest ?? group.pkg.replace(/^@/, "").replace(/\//g, "-")}@${ver}`;
  const destDir = join(vendor, folder);
  keep.add(folder);
  mkdirSync(destDir, { recursive: true });
  const base = packageDir(group.pkg);
  const entries = [];

  for (const [from, to] of group.files ?? []) {
    const src = join(base, from);
    const dest = join(destDir, to);
    if (!existsSync(src)) throw new Error(`vendor-assets: missing ${group.pkg}/${from}`);
    if (!sameFile(src, dest)) cpSync(src, dest);
    entries.push({ path: `/vendor/${folder}/${to}`, bytes: statSync(dest).size });
  }
  for (const [from, to] of group.dirs ?? []) {
    const src = join(base, from);
    const dest = join(destDir, to);
    if (!existsSync(src)) throw new Error(`vendor-assets: missing ${group.pkg}/${from}/`);
    cpSync(src, dest, { recursive: true });
    entries.push({ path: `/vendor/${folder}/${to}/`, bytes: sizeOf(dest), directory: true });
  }
  // The deployed site redistributes these files, so each folder also carries its package's
  // license (tesseract.js, tesseract.js-core and pdf.js are Apache-2.0). The browser never
  // downloads these, so they are not in the manifest.
  for (const name of ["LICENSE", "LICENSE.md", "LICENSE.txt", "NOTICE", "NOTICE.md"]) {
    const src = join(base, name);
    if (existsSync(src)) cpSync(src, join(destDir, name));
  }
  manifest.groups.push({ id: group.id, purpose: group.purpose, package: group.pkg, version: ver, base: `/vendor/${folder}/`, entries });
}

// Remove folders left over from older package versions.
for (const name of readdirSync(vendor)) {
  const full = join(vendor, name);
  if (statSync(full).isDirectory() && !keep.has(name)) rmSync(full, { recursive: true, force: true });
}

writeFileSync(join(vendor, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
const total = manifest.groups.flatMap((g) => g.entries).reduce((sum, e) => sum + e.bytes, 0);
console.log(`vendor-assets: ${manifest.groups.length} groups, ${(total / 1e6).toFixed(1)} MB in ${relative(root, vendor)}`);
