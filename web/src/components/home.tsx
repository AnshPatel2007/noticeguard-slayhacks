"use client";

import Link from "next/link";
import { ArrowRight, Camera, CalendarPlus, CheckCircle2, ClipboardList, FileUp, Lock, MessageSquareText, Scale, ScrollText, SearchCheck, Type, UsersRound } from "lucide-react";
import { useLang } from "@/i18n/lang";
import { Card, LinkButton, StatusPill } from "./ui";

export function Home() {
  const { t, lang, setLang } = useLang();
  return (
    <main id="main" tabIndex={-1} className="outline-none">
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-10 lg:grid-cols-[1.1fr_0.9fr] lg:pt-16">
        <div>
          <p className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-sm font-bold text-primary-strong">{t("home.eyebrow")}</p>
          <h1 className="mt-4 text-[2.15rem] font-bold leading-[1.08] tracking-tight sm:text-5xl">{t("home.title")}</h1>
          <p className="mt-4 max-w-xl text-xl text-muted">{t("home.lead")}</p>

          <div className="mt-8 flex flex-col gap-3 sm:max-w-md">
            <LinkButton href="/check/#photo" className="only-touch">
              <Camera aria-hidden className="size-6" />{t("home.photo")}
            </LinkButton>
            <LinkButton href="/check/#file" className="only-mouse">
              <FileUp aria-hidden className="size-6" />{t("home.uploadWide")}
            </LinkButton>
            <div className="grid gap-3 min-[480px]:grid-cols-2">
              <LinkButton href="/check/#file" variant="secondary" className="only-touch">
                <FileUp aria-hidden className="size-5" />{t("home.upload")}
              </LinkButton>
              <LinkButton href="/check/#paste" variant="secondary" className="only-mouse min-[480px]:col-span-2">
                <Type aria-hidden className="size-5" />{t("home.paste")}
              </LinkButton>
              <LinkButton href="/check/#paste" variant="secondary" className="only-touch">
                <Type aria-hidden className="size-5" />{t("home.paste")}
              </LinkButton>
            </div>
          </div>

          <p className="mt-5">
            <Link href="/examples/" className="inline-flex min-h-12 items-center gap-2 font-semibold text-primary-strong">
              {t("home.example")}<ArrowRight aria-hidden className="size-5" />
            </Link>
          </p>
          <p className="mt-1">
            <button type="button" lang={lang === "en" ? "es" : "en"} onClick={() => setLang(lang === "en" ? "es" : "en")} className="min-h-12 font-semibold text-primary-strong underline underline-offset-4">
              {t("ui.languagePrompt")}
            </button>
          </p>

          <ul className="mt-6 grid gap-3 text-muted sm:grid-cols-3">
            <li className="flex items-start gap-2"><CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-good" />{t("home.trust.free")}</li>
            <li className="flex items-start gap-2"><Lock aria-hidden className="mt-0.5 size-5 shrink-0 text-good" /><Link href="/privacy/" className="text-muted underline-offset-4">{t("home.trust.private")}</Link></li>
            <li className="flex items-start gap-2"><MessageSquareText aria-hidden className="mt-0.5 size-5 shrink-0 text-good" />{t("home.trust.plain")}</li>
          </ul>
        </div>

        <figure aria-label={t("home.sample.label")} className="relative">
          <figcaption className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">{t("home.sample.label")}</figcaption>
          <div aria-hidden className="space-y-4 rounded-[1.5rem] border border-line bg-card p-5 shadow-[0_12px_40px_rgba(14,107,92,0.10)] sm:p-6">
            <StatusPill status="action" label={t("plan.status.action")} />
            <p className="text-2xl font-bold leading-snug">{t("home.sample.headline")}</p>
            <div className="rounded-card border-2 border-action/40 bg-action-soft p-4">
              <p className="text-sm font-bold uppercase tracking-wide text-action">{t("plan.doFirst")}</p>
              <p className="mt-1 text-xl font-bold">{t("home.sample.date")}</p>
              <p className="mt-1 inline-flex rounded-full bg-card px-3 py-0.5 text-sm font-bold text-action">{t("home.sample.left")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex min-h-11 items-center gap-2 rounded-control bg-primary px-4 font-semibold text-white"><CalendarPlus className="size-5" />{t("plan.addCalendar")}</span>
                <span className="inline-flex min-h-11 items-center rounded-control px-2 font-semibold text-primary-strong underline underline-offset-4">{t("plan.seeInLetter")}</span>
              </div>
            </div>
            <p className="flex items-center gap-3 rounded-control bg-paper p-3 font-semibold">
              <span className="grid size-8 place-items-center rounded-full bg-primary text-white">1</span>{t("home.sample.step")}
            </p>
          </div>
        </figure>
      </section>

      <section className="bg-card py-14" aria-labelledby="how">
        <div className="mx-auto max-w-6xl px-4">
          <h2 id="how" className="text-2xl font-bold sm:text-3xl">{t("home.how.title")}</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {([["home.how.1", Camera], ["home.how.2", SearchCheck], ["home.how.3", ClipboardList]] as const).map(([key, Icon], i) => (
              <li key={key} className="flex gap-4 rounded-card border border-line bg-paper p-5">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-lg font-bold text-white">{i + 1}</span>
                <span className="flex flex-col gap-2"><Icon aria-hidden className="size-6 text-primary" /><span className="text-lg">{t(key)}</span></span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14" aria-labelledby="what">
        <h2 id="what" className="text-2xl font-bold sm:text-3xl">{t("home.what.title")}</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {([["home.what.dates", CalendarPlus], ["home.what.rights", Scale], ["home.what.papers", ClipboardList], ["home.what.missing", ScrollText]] as const).map(([key, Icon]) => (
            <li key={key}>
              <Card className="flex h-full gap-4">
                <Icon aria-hidden className="size-7 shrink-0 text-primary" />
                <p className="text-lg">{t(key)}</p>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-card py-14" aria-labelledby="chatbot">
        <div className="mx-auto max-w-3xl px-4">
          <h2 id="chatbot" className="text-2xl font-bold sm:text-3xl">{t("home.chatbot.title")}</h2>
          <ul className="mt-6 space-y-4">
            {(["home.chatbot.1", "home.chatbot.2", "home.chatbot.3", "home.chatbot.4"] as const).map((key) => (
              <li key={key} className="flex gap-3 text-lg"><CheckCircle2 aria-hidden className="mt-1 size-6 shrink-0 text-good" />{t(key)}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-14" aria-labelledby="helpers">
        <Card className="flex gap-4">
          <UsersRound aria-hidden className="size-8 shrink-0 text-primary" />
          <div>
            <h2 id="helpers" className="text-xl font-bold">{t("home.helpers.title")}</h2>
            <p className="mt-2 text-lg text-muted">{t("home.helpers.body")}</p>
          </div>
        </Card>
      </section>
    </main>
  );
}
