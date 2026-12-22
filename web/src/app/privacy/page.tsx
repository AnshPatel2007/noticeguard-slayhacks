import type { Metadata } from "next";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Privacy, type VendorGroup } from "@/components/content";

export const metadata: Metadata = { title: "Privacy" };

interface Manifest { groups: { id: string; package: string; version: string; entries: { bytes: number }[] }[] }

/** Read at build time from the vendored-file manifest, so the list always matches what ships. */
function vendorGroups(): VendorGroup[] {
  try {
    const manifest = JSON.parse(readFileSync(path.join(process.cwd(), "public", "vendor", "manifest.json"), "utf8")) as Manifest;
    return manifest.groups.map((g) => {
      const sizes = g.entries.map((e) => e.bytes);
      // Only one of the OCR engine builds is ever downloaded, so show the largest one.
      const bytes = g.id === "ocr-core" ? Math.max(...sizes) : sizes.reduce((a, b) => a + b, 0);
      return { id: g.id, package: g.package, version: g.version, mb: bytes / 1e6, files: sizes.length };
    });
  } catch {
    return [];
  }
}

export default function Page() {
  return <Privacy groups={vendorGroups()} />;
}
