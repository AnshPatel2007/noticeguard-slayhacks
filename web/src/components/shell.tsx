"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Menu as MenuIcon, X } from "lucide-react";
import { useLang } from "@/i18n/lang";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path d="M16 2.5 4.5 7v8.2c0 7 4.9 12.4 11.5 14.3 6.6-1.9 11.5-7.3 11.5-14.3V7L16 2.5Z" fill="var(--primary)" />
      <path d="M9.5 11.5h13v9.5h-13z" fill="#fff" rx="1" />
      <path d="m9.5 11.8 6.5 4.6 6.5-4.6" fill="none" stroke="var(--primary)" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="22.4" cy="21.2" r="4.3" fill="#fff" />
      <path d="m20.4 21.3 1.4 1.4 2.6-2.7" fill="none" stroke="var(--good)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type TextSize = "m" | "l" | "xl";

function readTextSize(): TextSize {
  try {
    const v = localStorage.getItem("ng.text");
    return v === "l" || v === "xl" ? v : "m";
  } catch {
    return "m";
  }
}

export function Header() {
  const { t, lang, setLang } = useLang();
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<TextSize>("m");
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved size is only known in the browser
    setSize(readTextSize());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const chooseSize = (s: TextSize) => {
    setSize(s);
    if (s === "m") document.documentElement.removeAttribute("data-text");
    else document.documentElement.setAttribute("data-text", s);
    try {
      localStorage.setItem("ng.text", s);
    } catch {
      // ignore
    }
  };

  return (
    <header className="no-print border-b border-line bg-card">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:bg-card focus:px-4 focus:py-3 focus:font-semibold focus:shadow">
        {t("ui.skip")}
      </a>
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <Link href="/" className="flex min-h-12 items-center gap-2 font-bold text-ink no-underline">
          <Logo className="size-9" />
          {/* On the narrowest phones the logo stands alone, so "Español" and "Menu" keep their words. */}
          <span className="text-xl tracking-tight max-[399px]:sr-only">NoticeGuard</span>
        </Link>
        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 md:flex">
          <Link href="/check/" className="rounded-control px-3 py-2 font-semibold text-ink no-underline hover:bg-paper">{t("ui.nav.check")}</Link>
          <Link href="/examples/" className="rounded-control px-3 py-2 font-semibold text-ink no-underline hover:bg-paper">{t("ui.nav.examples")}</Link>
          <Link href="/about/" className="rounded-control px-3 py-2 font-semibold text-ink no-underline hover:bg-paper">{t("ui.nav.about")}</Link>
          <Link href="/privacy/" className="rounded-control px-3 py-2 font-semibold text-ink no-underline hover:bg-paper">{t("ui.nav.privacy")}</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            lang={lang === "en" ? "es" : "en"}
            onClick={() => setLang(lang === "en" ? "es" : "en")}
            className="min-h-12 rounded-control px-3 font-semibold text-primary-strong underline underline-offset-4 hover:bg-primary-soft"
          >
            {t("ui.languageSwitch")}
          </button>
          <button
            ref={buttonRef}
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex min-h-12 items-center gap-2 rounded-control border border-line px-3 font-semibold hover:bg-paper"
          >
            {open ? <X aria-hidden className="size-5" /> : <MenuIcon aria-hidden className="size-5" />}
            <span>{open ? t("ui.close") : t("ui.menu")}</span>
          </button>
        </div>
      </div>
      {open ? (
        <div id={panelId} className="border-t border-line bg-card">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-5 sm:grid-cols-2">
            <nav aria-label="Menu" className="flex flex-col">
              {[["/check/", "ui.nav.check"], ["/examples/", "ui.nav.examples"], ["/about/", "ui.nav.about"], ["/privacy/", "ui.nav.privacy"]].map(([href, key]) => (
                <Link key={href} href={href!} onClick={() => setOpen(false)} className="flex min-h-12 items-center rounded-control px-3 text-lg font-semibold text-ink no-underline hover:bg-paper">
                  {t(key as "ui.nav.check")}
                </Link>
              ))}
            </nav>
            <fieldset>
              <legend className="mb-2 font-bold">{t("ui.textSize")}</legend>
              <div className="flex flex-wrap gap-2">
                {(["m", "l", "xl"] as TextSize[]).map((s) => (
                  <label key={s} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-control border-2 px-4 font-semibold ${size === s ? "border-primary bg-primary-soft" : "border-line"}`}>
                    <input type="radio" name="text-size" className="size-5 accent-[var(--primary)]" checked={size === s} onChange={() => chooseSize(s)} />
                    <span className={s === "l" ? "text-lg" : s === "xl" ? "text-xl" : ""}>{t(`ui.textSize.${s}`)}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
      ) : null}
    </header>
  );
}

/**
 * On every page, and on printed plans: this is a test version, not a reviewed or official service.
 * A printed plan travels without the site around it, so the notice prints too.
 */
export function TestNotice() {
  const { t } = useLang();
  return (
    <div className="border-b border-action/30 bg-action-soft text-ink">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2 text-sm sm:text-base">
        <AlertTriangle aria-hidden className="size-4 shrink-0 text-action" />
        <strong>{t("ui.test.label")}</strong>
        <span>{t("ui.test.body")}</span>
        <Link href="/about/#test-version" className="no-print font-semibold text-primary-strong">{t("ui.test.more")}</Link>
      </p>
    </div>
  );
}

export function Footer() {
  const { t } = useLang();
  return (
    <footer className="no-print mt-16 border-t border-line bg-card">
      <div className="mx-auto max-w-6xl space-y-3 px-4 py-8 text-muted">
        <p className="font-semibold text-ink">{t("ui.footer.notLegal")}</p>
        <p className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/about/" className="text-primary-strong">{t("ui.nav.about")}</Link>
          <Link href="/privacy/" className="text-primary-strong">{t("ui.nav.privacy")}</Link>
          <Link href="/examples/" className="text-primary-strong">{t("ui.nav.examples")}</Link>
          <a href="https://github.com/AnshPatel2007/noticeguard-slayhacks" target="_blank" rel="noopener noreferrer" className="text-primary-strong">GitHub</a>
        </p>
        <p className="text-sm">{t("ui.footer.made")}</p>
      </div>
    </footer>
  );
}
