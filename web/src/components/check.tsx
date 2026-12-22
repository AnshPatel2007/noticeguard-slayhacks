"use client";

// "Add your letter": photos, a file, or pasted text. Everything is read here in the browser:
// PDFs with pdf.js, photos with tesseract.js. Nothing is uploaded.

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, FileUp, Loader2, Lock, Plus, Trash2, Type } from "lucide-react";
import { useLang } from "@/i18n/lang";
import { useCurrentLetter, type PhotoPage } from "@/store/current";
import type { Lang, Page } from "@/engine/types";
import type { MessageKey } from "@/i18n/en";
import { isHeic, LIMITS, sniff } from "@/ingest/files";
import { FIRST_PHOTO_MB } from "@/ingest/vendor";
import { photoQuality, WEAK_PHOTO } from "@/engine/quality";
import { Button, Callout, Card } from "./ui";

type Mode = "photo" | "file" | "paste";
type Step = "tools" | "ocr" | "find" | "plan";

interface Shot { file: File; preview: string }

export function Check() {
  const { t, lang } = useLang();
  const router = useRouter();
  const { start } = useCurrentLetter();
  const [mode, setMode] = useState<Mode | null>(null);
  const [letterLang, setLetterLang] = useState<Lang>("en");
  const [shots, setShots] = useState<Shot[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState<{ step: Step; page?: number; pages?: number } | null>(null);
  /** Photos read too unclearly to trust: offer a retake before any plan. */
  const [unclear, setUnclear] = useState<{ pages: Page[]; photos: PhotoPage[] } | null>(null);
  const cancelled = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const textArea = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const hash = window.location.hash.replace("#", "");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the chosen mode comes from the URL fragment, known only in the browser
    if (hash === "photo" || hash === "file" || hash === "paste") setMode(hash);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- default the letter's language to the interface language
    setLetterLang(lang);
  }, [lang]);

  useEffect(() => {
    if (mode === "paste") textArea.current?.focus();
  }, [mode]);

  // Previews are freed when a photo is removed or replaced, or when this screen closes; never on
  // every change of the list (which would break the thumbnails of photos still in it).
  const shotsRef = useRef<Shot[]>([]);
  useEffect(() => { shotsRef.current = shots; }, [shots]);
  useEffect(() => () => {
    for (const s of shotsRef.current) URL.revokeObjectURL(s.preview);
  }, []);
  /** Photos the reader found hard to read, by preview URL, to retake one by one. */
  const [weakShots, setWeakShots] = useState<Set<string>>(new Set());
  /** When set, the next photo taken replaces this page instead of being added at the end. */
  const [replaceAt, setReplaceAt] = useState<number | null>(null);
  const removeShot = (s: Shot) => {
    URL.revokeObjectURL(s.preview);
    setShots((all) => all.filter((x) => x !== s));
  };

  const choose = (m: Mode) => {
    setMode(m);
    setError(null);
    history.replaceState(null, "", `#${m}`);
    if (m === "photo") void import("@/ingest/ocr").then(({ warmUpOcr }) => warmUpOcr(letterLang));
  };

  const addShot = (file: File) => {
    const shot = { file, preview: URL.createObjectURL(file) };
    if (replaceAt !== null && shots[replaceAt]) {
      // Retaking one page keeps the letter's page order.
      const old = shots[replaceAt]!;
      URL.revokeObjectURL(old.preview);
      setShots((s) => s.map((x, i) => (i === replaceAt ? shot : x)));
      setWeakShots((w) => { const n = new Set(w); n.delete(old.preview); return n; });
      setReplaceAt(null);
    } else {
      if (shots.length >= LIMITS.photos) { URL.revokeObjectURL(shot.preview); return; }
      setShots((s) => [...s, shot]);
    }
    void import("@/ingest/ocr").then(({ warmUpOcr }) => warmUpOcr(letterLang));
  };

  const finish = async (pages: Page[], source: "photo" | "pdf" | "paste", photos: PhotoPage[] = []) => {
    setBusy({ step: "find" });
    await new Promise((r) => setTimeout(r, 250)); // let the progress paint; the analysis itself is instant
    if (cancelled.current) return;
    setBusy({ step: "plan" });
    start({ letter: { lang: letterLang, pages }, source }, photos);
    router.replace("/plan/");
  };

  const readPhotos = async (list: Shot[]) => {
    cancelled.current = false;
    setError(null);
    setBusy({ step: "tools" });
    try {
      const [{ prepareImage }, { readImage }] = await Promise.all([import("@/ingest/image"), import("@/ingest/ocr")]);
      const pages: Page[] = [];
      const photos: PhotoPage[] = [];
      for (let i = 0; i < list.length; i++) {
        if (cancelled.current) return;
        const prepared = await prepareImage(list[i]!.file);
        photos.push({ url: prepared.url, width: prepared.width, height: prepared.height });
        setBusy({ step: "ocr", page: i + 1, pages: list.length });
        const page = await readImage(prepared.ocr, i + 1, letterLang, (status) => {
          if (status === "tools") setBusy({ step: "tools" });
        });
        setBusy({ step: "ocr", page: i + 1, pages: list.length });
        pages.push(page);
      }
      if (pages.every((p) => p.raw.replace(/\s/g, "").length < 20)) {
        setBusy(null);
        setError("check.error.read");
        return;
      }
      if (photoQuality(pages) < WEAK_PHOTO) {
        setBusy(null);
        setUnclear({ pages, photos });
        return;
      }
      await finish(pages, "photo", photos);
    } catch {
      setBusy(null);
      const heic = (await Promise.all(list.map((s) => isHeic(s.file).catch(() => false)))).some(Boolean);
      setError(heic ? "check.error.heic" : "check.error.read");
    }
  };

  const readFile = async (file: File) => {
    setError(null);
    if (file.size > LIMITS.bytes) return setError("check.error.big");
    const kind = await sniff(file);
    if (kind === "image") {
      choose("photo");
      addShot(file);
      return;
    }
    if (kind === "text") {
      const content = await file.text();
      return finish([{ n: 1, source: "paste", raw: content }], "paste");
    }
    if (kind !== "pdf") return setError("check.error.type");
    cancelled.current = false;
    setBusy({ step: "tools" });
    try {
      const { readPdf, PdfTooLong } = await import("@/ingest/pdf");
      try {
        const pages = await readPdf(file, (n, total) => setBusy({ step: "ocr", page: n, pages: total }));
        const usable = pages.filter((p) => !p.empty);
        if (!usable.length) {
          setBusy(null);
          return setError("check.error.empty");
        }
        await finish(pages.map((p, i) => ({ n: i + 1, source: "pdf-text" as const, raw: p.text })), "pdf");
      } catch (e) {
        setBusy(null);
        setError(e instanceof PdfTooLong ? "check.error.big" : "check.error.read");
      }
    } catch {
      setBusy(null);
      setError("check.error.read");
    }
  };

  const readPaste = () => {
    const pages = text.split(/\f|\n=== PAGE BREAK ===\n/).map((raw, i) => ({ n: i + 1, source: "paste" as const, raw }));
    void finish(pages, "paste");
  };

  if (busy) {
    const steps: { key: Step; label: string }[] = [
      { key: "tools", label: t("check.reading.tools") },
      { key: "ocr", label: busy.pages ? t("check.reading.ocr", { page: busy.page ?? 1, pages: busy.pages }) : t("check.reading.ocr", { page: 1, pages: 1 }) },
      { key: "find", label: t("check.reading.find") },
      { key: "plan", label: t("check.reading.plan") },
    ];
    const order: Step[] = ["tools", "ocr", "find", "plan"];
    const at = order.indexOf(busy.step);
    return (
      <main id="main" tabIndex={-1} className="mx-auto max-w-xl px-4 py-12 outline-none">
        <Card>
          <h1 className="text-2xl font-bold">{t("check.reading.title")}</h1>
          <p role="status" aria-live="polite" className="sr-only">{steps[at]?.label}</p>
          <ol className="mt-5 space-y-3">
            {steps.map((s, i) => (
              <li key={s.key} className={`flex items-center gap-3 text-lg ${i > at ? "text-muted" : ""}`}>
                {i < at ? <CheckCircle2 aria-hidden className="size-6 text-good" />
                  : i === at ? <Loader2 aria-hidden className="size-6 animate-spin text-primary motion-reduce:animate-none" />
                    : <span aria-hidden className="size-6 rounded-full border-2 border-line" />}
                <span className={i === at ? "font-semibold" : ""}>{s.label}</span>
              </li>
            ))}
          </ol>
          <p className="mt-6 flex items-center gap-2 text-muted"><Lock aria-hidden className="size-5" />{t("check.reading.private")}</p>
          <Button variant="quiet" className="mt-2" onClick={() => { cancelled.current = true; setBusy(null); }}>{t("check.cancel")}</Button>
        </Card>
      </main>
    );
  }

  if (unclear) {
    // Which pages are hard to read on their own (the decision to ask for a retake is unchanged:
    // it is made for the whole letter). When only some are, keep the clear ones and name the rest.
    const weak = unclear.pages.map((p, i) => (photoQuality([p]) < WEAK_PHOTO ? i : -1)).filter((i) => i >= 0);
    const some = weak.length > 0 && weak.length < unclear.pages.length;
    const pageList = weak.map((i) => i + 1).join(", ");
    const retake = () => {
      for (const p of unclear.photos) URL.revokeObjectURL(p.url);
      if (some) {
        setWeakShots(new Set(weak.map((i) => shots[i]?.preview).filter((p): p is string => Boolean(p))));
      } else {
        for (const s of shots) URL.revokeObjectURL(s.preview);
        setShots([]);
        setWeakShots(new Set());
      }
      setUnclear(null);
      choose("photo");
    };
    return (
      <main id="main" tabIndex={-1} data-unclear-photo className="mx-auto max-w-xl px-4 py-12 outline-none">
        <Card>
          <h1 className="flex items-center gap-3 text-2xl font-bold"><AlertTriangle aria-hidden className="size-7 shrink-0 text-action" />{t("check.photo.title")}</h1>
          <p className="mt-3 text-lg">{t("check.photo.body")}</p>
          {some ? <p className="mt-3 text-lg font-semibold" data-weak-pages>{t(weak.length === 1 ? "check.photo.weakPage" : "check.photo.weakPages", { pages: pageList })}</p> : null}
          <ul className="mt-4 list-disc space-y-1 pl-6">
            <li>{t("check.photo.tip1")}</li>
            <li>{t("check.photo.tip2")}</li>
            <li>{t("check.photo.tip3")}</li>
            <li>{t("check.photo.tip4")}</li>
          </ul>
          <div className="mt-6 flex flex-col gap-3">
            <Button onClick={retake}><Camera aria-hidden className="size-6" />{t(some ? "check.photo.retakePages" : "check.photo.retake")}</Button>
            <Button variant="secondary" onClick={() => { setUnclear(null); choose("paste"); }}><Type aria-hidden className="size-5" />{t("check.photo.paste")}</Button>
            <Button variant="quiet" onClick={() => { const u = unclear; setUnclear(null); void finish(u.pages, "photo", u.photos); }}>{t("check.photo.continue")}</Button>
          </div>
        </Card>
      </main>
    );
  }

  const modes: { key: Mode; icon: typeof Camera; title: MessageKey; body: MessageKey }[] = [
    { key: "photo", icon: Camera, title: "check.mode.photo", body: "check.mode.photo.body" },
    { key: "file", icon: FileUp, title: "check.mode.file", body: "check.mode.file.body" },
    { key: "paste", icon: Type, title: "check.mode.paste", body: "check.mode.paste.body" },
  ];

  return (
    <main id="main" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-10 outline-none" translate="no">
      <h1 className="text-3xl font-bold sm:text-4xl">{t("check.title")}</h1>
      <p className="mt-2 text-lg text-muted">{t("check.lead")}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3" role="group" aria-label={t("check.title")}>
        {modes.map(({ key, icon: Icon, title, body }) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => choose(key)}
            className={`flex min-h-28 flex-col items-start gap-1 rounded-card border-2 p-4 text-left transition-colors ${mode === key ? "border-primary bg-primary-soft" : "border-line bg-card hover:border-primary"}`}
          >
            <Icon aria-hidden className="size-7 text-primary" />
            <span className="text-lg font-bold">{t(title)}</span>
            <span className="text-muted">{t(body)}</span>
          </button>
        ))}
      </div>

      <label className="mt-5 flex min-h-12 cursor-pointer items-center gap-3 font-semibold">
        <input type="checkbox" className="size-6 accent-[var(--primary)]" checked={letterLang === "es"} onChange={(e) => setLetterLang(e.target.checked ? "es" : "en")} />
        <span>{t("check.spanish")}</span>
      </label>

      {error ? <Callout tone="danger" className="mt-4"><p role="alert" data-check-error className="font-semibold">{t(error)}</p></Callout> : null}

      {mode === "photo" ? (
        <Card className="mt-6">
          <input ref={photoInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) addShot(f); e.target.value = ""; }} />
          {shots.length ? (
            <ul className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {shots.map((s, i) => (
                <li key={s.preview} className={`relative overflow-hidden rounded-control border bg-paper ${weakShots.has(s.preview) ? "border-2 border-urgent" : "border-line"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local photo (blob: URL) that never leaves the device */}
                  <img src={s.preview} alt={t("check.page", { n: i + 1 })} className="aspect-[3/4] w-full object-cover" />
                  <div className="flex items-center justify-between gap-1 p-2">
                    <span className="text-sm font-semibold">{t("check.page", { n: i + 1 })}</span>
                    <button type="button" aria-label={t("check.removePage", { n: i + 1 })} onClick={() => removeShot(s)}
                      className="grid size-11 place-items-center rounded-full text-urgent hover:bg-urgent-soft">
                      <Trash2 aria-hidden className="size-5" />
                    </button>
                  </div>
                  {weakShots.has(s.preview) ? (
                    <div className="border-t border-urgent/30 bg-urgent-soft p-2" data-weak-shot>
                      <p className="text-sm font-semibold text-urgent">{t("check.page.weak")}</p>
                      <button type="button" className="mt-1 min-h-11 w-full rounded-control border-2 border-urgent px-2 text-sm font-semibold text-urgent"
                        onClick={() => { setReplaceAt(i); photoInput.current?.click(); }}>{t("check.page.retake", { n: i + 1 })}</button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button variant={shots.length ? "secondary" : "primary"} onClick={() => photoInput.current?.click()}>
              {shots.length ? <Plus aria-hidden className="size-5" /> : <Camera aria-hidden className="size-6" />}
              {shots.length ? t("check.addPage") : t("check.choosePhoto")}
            </Button>
            {shots.length ? <Button onClick={() => void readPhotos(shots)}>{t("check.read")}</Button> : null}
          </div>
          <p className="mt-4 text-muted">{t("check.download", { mb: FIRST_PHOTO_MB })}</p>
          <div className="mt-4 border-t border-line pt-4" data-pdf-tip>
            <p>{t("check.photo.pdfTip")}</p>
            <Button variant="quiet" className="mt-1 !px-0" onClick={() => choose("file")}>{t("check.photo.pdfTipButton")}</Button>
          </div>
        </Card>
      ) : null}

      {mode === "file" ? (
        <Card className="mt-6">
          <input ref={fileInput} type="file" accept=".pdf,application/pdf,image/*,.txt,text/plain" className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void readFile(f); e.target.value = ""; }} />
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void readFile(f); }}
            className="flex flex-col items-center gap-3 rounded-card border-2 border-dashed border-line-strong bg-paper p-8 text-center"
          >
            <FileUp aria-hidden className="size-10 text-primary" />
            <Button onClick={() => fileInput.current?.click()}>{t("check.chooseFile")}</Button>
            <p className="text-muted">{t("check.error.type")}</p>
          </div>
          <p className="mt-4 text-muted" data-pdf-kinds>{t("check.file.pdfKinds")}</p>
        </Card>
      ) : null}

      {mode === "paste" ? (
        <Card className="mt-6">
          <label htmlFor="letter-text" className="text-lg font-bold">{t("check.paste.label")}</label>
          {/* No spell check: Chrome's enhanced spell check sends typed text to Google. */}
          <textarea
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="off"
            id="letter-text"
            ref={textArea}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t("check.paste.placeholder")}
            className="mt-2 block min-h-72 w-full rounded-control border-2 border-line-strong bg-card p-4 font-[inherit] text-base leading-relaxed"
          />
          {text.trim().length > 0 && text.trim().length < 40 ? <p className="mt-2 text-muted">{t("check.tooShort")}</p> : null}
          <Button className="mt-4 w-full sm:w-auto" disabled={text.trim().length < 40} onClick={readPaste}>{t("check.read")}</Button>
        </Card>
      ) : null}

      <p className="mt-6 flex items-start gap-2 text-muted"><Lock aria-hidden className="mt-0.5 size-5 shrink-0" />{t("check.privacy")}</p>
    </main>
  );
}
