"use client";

// Development tool (exists only under `npm run dev`): runs the on-device second reader over
// development letters for the pre-registered gate. Open http://localhost:3100/tools/second-reader/
// in desktop Chrome with built-in AI, choose development letters (.txt) and/or photo readings
// (.json from the photo evaluation), run, and save the results file for
// scripts/score-second-reader.ts. Never use sealed letters here.

import { useEffect, useState } from "react";
import { analyze } from "@/engine/analyze";
import { buildSecondReaderPrompt } from "@/engine/second-reader";
import type { Letter, Page } from "@/engine/types";
import { askNano, nanoAvailability, type NanoAvailability } from "@/ai/nano";

interface Item { id: string; condition: string; letter: Letter }
interface Result { id: string; condition: string; answer?: string; error?: string; ms: number }

const TODAY = "2026-12-13";
const looksSpanish = (text: string) => (text.match(/\b(usted|su|para|beneficios|carta|fecha|llame)\b/gi)?.length ?? 0) > 8;

export default function SecondReaderRun() {
  const [state, setState] = useState<NanoAvailability | "checking">("checking");
  const [items, setItems] = useState<Item[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [running, setRunning] = useState(false);
  const [download, setDownload] = useState<number | null>(null);

  useEffect(() => {
    void nanoAvailability().then(setState);
  }, []);

  const load = async (files: FileList | null) => {
    const next: Item[] = [];
    for (const file of Array.from(files ?? [])) {
      const text = await file.text();
      const id = file.name.replace(/\.(txt|json)$/, "");
      if (file.name.endsWith(".txt")) {
        const pages: Page[] = text.replace(/\r\n/g, "\n").split(/\n=== PAGE BREAK ===\n/).map((raw, i) => ({ n: i + 1, source: "paste", raw }));
        next.push({ id, condition: "text", letter: { lang: looksSpanish(text) ? "es" : "en", pages } });
      } else {
        const read = JSON.parse(text) as { id: string; condition: string; pages?: Page[] };
        if (read.pages?.length) next.push({ id: read.id, condition: read.condition, letter: { lang: looksSpanish(read.pages.map((p) => p.raw).join(" ")) ? "es" : "en", pages: read.pages } });
      }
    }
    setItems(next.sort((a, b) => `${a.condition}${a.id}`.localeCompare(`${b.condition}${b.id}`)));
    setResults([]);
  };

  const run = async () => {
    setRunning(true);
    const out: Result[] = [];
    for (const item of items) {
      const prompt = buildSecondReaderPrompt(item.letter);
      analyze(item.letter, { allPages: true }, { today: TODAY }); // same engine version as the scorer
      const t0 = performance.now();
      try {
        const answer = await askNano(prompt, (loaded) => setDownload(loaded));
        out.push({ id: item.id, condition: item.condition, answer, ms: Math.round(performance.now() - t0) });
      } catch (error) {
        out.push({ id: item.id, condition: item.condition, error: error instanceof Error ? `${error.name}: ${error.message}` : String(error), ms: Math.round(performance.now() - t0) });
      }
      setResults([...out]);
    }
    setRunning(false);
  };

  const save = () => {
    const blob = new Blob([JSON.stringify({ today: TODAY, model: "Gemini Nano (Chrome built-in AI)", results }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "second-reader-results.json";
    a.click();
  };

  return (
    <main className="mx-auto max-w-3xl space-y-4 px-4 py-10">
      <h1 className="text-2xl font-bold">Second reader: development gate run</h1>
      <p>Chrome built-in AI: <strong>{state}</strong>{download !== null ? ` (model download ${Math.round(download * 100)}%)` : ""}</p>
      <p>Choose development letters (.txt) or photo readings (.json). Never sealed letters.</p>
      <input type="file" multiple accept=".txt,.json" onChange={(e) => void load(e.target.files)} />
      <p>{items.length} letters loaded. {results.length} done.</p>
      <button type="button" className="rounded border-2 border-primary px-4 py-2 font-semibold" disabled={!items.length || running || state === "unsupported" || state === "unavailable"} onClick={() => void run()}>
        {running ? "Running…" : "Run"}
      </button>
      <button type="button" className="ml-3 rounded border-2 border-primary px-4 py-2 font-semibold" disabled={!results.length} onClick={save}>Save results</button>
      <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded border p-3 text-sm">{results.map((r) => `${r.condition} ${r.id} ${r.ms} ms ${r.error ?? r.answer}`).join("\n")}</pre>
    </main>
  );
}
