"use client";

// The plan: the answer first (what this is, the one date that matters), then the steps, the
// papers, every date, the rights that fit, what we couldn't find, the letter itself with every
// fact marked, and people who can help. One column, no tabs, in reading order.

import { useEffect, useRef, useState } from "react";
import { FileText, ListChecks, Phone, Printer, Scale, Search, Trash2 } from "lucide-react";
import { useLang } from "@/i18n/lang";
import { dueDate, type Action, type Answers, type Plan, type PlanDate, type Right } from "@/engine/plan/types";
import { telHref } from "@/engine/extract/phones";
import type { Letter, Span } from "@/engine/types";
import type { PhotoPage } from "@/store/current";
import { headlineFor, programParam } from "@/lib/program";
import { Button, Callout, Card, Chip, ExternalLink, LinkButton, SectionTitle, StatusPill } from "../ui";
import { CalendarButton, DateCard } from "./date-card";
import { LetterView, markId } from "./letter-view";
import { Quote } from "./quote";

const PHONE_ORDER = ["office", "hearings", "legalAid", "tty", "ebt", "fraud", "other", "fax"] as const;

function jumpTo(span: Span) {
  let el: HTMLElement | null = document.getElementById(markId(span));
  if (!el) {
    // The fact's own mark may have given way to a more important one in the same place.
    const marks = Array.from(document.querySelectorAll<HTMLElement>(`mark[id^="hl-${span.page}-"]`));
    el = marks.find((m) => {
      const start = Number(m.id.split("-")[2]);
      return start >= span.start && start < span.end;
    }) ?? document.getElementById(`letter-page-${span.page}`);
  }
  if (!el) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  el.focus({ preventScroll: true });
  el.classList.remove("flash");
  void el.offsetWidth;
  el.classList.add("flash");
}

function RightCard({ right }: { right: Right }) {
  const { t, date: fmt } = useLang();
  const [open, setOpen] = useState(false);
  return (
    <Card className="!p-5">
      <h3 className="text-lg font-bold">{t(right.title)}</h3>
      <p className="mt-1">{t(right.body)}</p>
      <details className="mt-3" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="inline-flex min-h-12 cursor-pointer items-center font-semibold text-primary-strong underline underline-offset-4">
          {open ? t("plan.hideRule") : t("plan.showRule")}
        </summary>
        <div className="mt-2 space-y-4">
          {right.citations.map((c) => (
            <div key={c.id}>
              <p className="text-sm font-bold uppercase tracking-wide text-muted">{c.kind === "guidance" ? t("right.sourceGuidance") : t("right.source")}: {c.title}</p>
              <blockquote lang="en" className="mt-1 rounded-control border-l-4 border-line-strong bg-paper px-4 py-3">{c.excerpt}</blockquote>
              <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted">
                <ExternalLink href={c.url}>{t("plan.readRule")}</ExternalLink>
                <span>{t("plan.ruleChecked", { date: fmt(c.retrieved, "plain") })}</span>
              </p>
            </div>
          ))}
        </div>
      </details>
    </Card>
  );
}

function StepAction({ action, plan, onSee }: { action: Action; plan: Plan; onSee: (s: Span) => void }) {
  const { t } = useLang();
  switch (action.kind) {
    case "call": {
      const flagged = plan.phones.some((p) => p.digits === action.digits && p.check);
      return (
        <span className="inline-flex max-w-full flex-col gap-1">
          <a href={telHref(action)} className="inline-flex min-h-12 items-center gap-2 rounded-control border-2 border-primary bg-card px-4 font-semibold text-primary-strong no-underline hover:bg-primary-soft">
            <Phone aria-hidden className="size-5 shrink-0" /><span className="whitespace-nowrap">{t("plan.call", { number: action.display })}</span>
          </a>
          {flagged ? <span className="text-sm font-semibold text-action">{t("plan.phoneCheck")}</span> : null}
        </span>
      );
    }
    case "calendar": {
      const d = plan.dates.find((x) => x.id === action.dateId);
      return d && !d.superseded ? <CalendarButton date={d} /> : null;
    }
    case "hearing":
      return <LinkButton href="/plan/hearing/" variant="secondary"><Scale aria-hidden className="size-5" />{t("plan.makeHearing")}</LinkButton>;
    case "checklist":
      return <a href="#papers" className="inline-flex min-h-12 items-center gap-2 px-2 font-semibold text-primary-strong underline underline-offset-4"><ListChecks aria-hidden className="size-5" />{t("plan.checklist")}</a>;
    case "legalHelp":
      return <a href="#help" className="inline-flex min-h-12 items-center px-2 font-semibold text-primary-strong underline underline-offset-4">{t("plan.legalHelp")}</a>;
    case "retake":
      return <LinkButton href="/check/#photo" variant="secondary">{t("check.photo.retake")}</LinkButton>;
    case "seeLetter":
      return <Button variant="quiet" onClick={() => onSee(action.evidence)}><Search aria-hidden className="size-5" />{t("plan.seeInLetter")}</Button>;
  }
}

function CallScript({ plan }: { plan: Plan }) {
  const { t, date: fmt, lang } = useLang();
  const notice = plan.dates.find((d) => d.role === "noticeDate" && !d.superseded);
  const program = programParam(plan, lang);
  const ask = plan.type === "interview" && plan.flags.includes("missed") ? "missed" : plan.type === "scam" ? "other" : plan.type;
  const lines = [
    t("call.hello"),
    plan.caseIds[0] ? t("call.case", { case: plan.caseIds[0].value }) : t("call.noCase"),
    !plan.program ? t("call.letterGeneric") : notice ? t("call.letter", { date: fmt(notice.iso, "plain"), program }) : t("call.letterNoDate", { program }),
    t(`call.ask.${ask}`),
  ];
  return (
    <details className="mt-4 rounded-control border border-line bg-paper p-4">
      <summary className="cursor-pointer font-bold">{t("call.title")}</summary>
      <ol className="mt-3 list-decimal space-y-1 pl-6">{lines.map((l) => <li key={l}>{l}</li>)}</ol>
      <p className="mt-3 font-semibold">{t("call.writeDown")}</p>
    </details>
  );
}

export function PlanView({ plan, letter, answers, today, onAnswer, onChangeType, onClear }: {
  plan: Plan;
  letter: Letter;
  photos: PhotoPage[];
  answers: Answers;
  today: string;
  onAnswer: (a: Partial<Answers>) => void;
  onChangeType: () => void;
  onClear: () => void;
}) {
  const { t, date: fmt, time, lang } = useLang();
  const heading = useRef<HTMLHeadingElement>(null);
  const [letterOpen, setLetterOpen] = useState(false);
  const pending = useRef<Span | null>(null);

  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!letterOpen || !pending.current) return;
    const span = pending.current;
    pending.current = null;
    requestAnimationFrame(() => jumpTo(span));
  }, [letterOpen]);

  const see = (span: Span) => {
    if (letterOpen) jumpTo(span);
    else {
      pending.current = span;
      setLetterOpen(true);
    }
  };
  const fix = (id: string, iso: string) => onAnswer({ dates: { ...answers.dates, [id]: iso } });
  const sourceOf = (d: PlanDate) => (d.derivedFrom ? plan.dates.find((x) => x.id === d.derivedFrom) : undefined);

  const primary = plan.dates.find((d) => d.id === plan.primaryDateId);
  // Every other date, once: a letter that states the same deadline twice shows it once.
  const others = plan.dates.filter((d) => d.id !== plan.primaryDateId).sort((a, b) => dueDate(a).localeCompare(dueDate(b)))
    .filter((d, i, all) => !(primary && d.role === primary.role && dueDate(d) === dueDate(primary) && !d.superseded)
      && !all.slice(0, i).some((e) => e.role === d.role && dueDate(e) === dueDate(d) && e.superseded === d.superseded));
  const notice = plan.dates.find((d) => d.role === "noticeDate" && !d.superseded);
  const scam = plan.type === "scam";
  // When the headline uses the state's own name ("CalFresh"), a chip says which program that is.
  const brand = typeof programParam(plan, lang) === "string";
  const programChip = brand && plan.program ? t(plan.program === "snap" ? "program.snap" : "program.medicaid") : null;
  const multi = plan.programs.length > 1;
  const allPagesQ = plan.questions.find((q) => q.kind === "allPages");
  const phones = scam ? [] : [...new Map(plan.phones.map((p) => [p.digits, p])).values()]
    .sort((a, b) => PHONE_ORDER.indexOf(a.label) - PHONE_ORDER.indexOf(b.label));

  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <header aria-labelledby="plan-title">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={plan.status} label={t(`plan.status.${plan.status}`)} />
          {programChip ? <Chip>{programChip}</Chip> : null}
        </div>
        <h1 id="plan-title" ref={heading} tabIndex={-1} className="mt-3 text-3xl font-bold leading-tight outline-none sm:text-4xl">{t(headlineFor(plan, lang))}</h1>
        <p className="mt-3 text-xl">{t(plan.summary)}</p>
        {notice ? <p className="mt-2 text-muted">{t("plan.letterDated", { date: fmt(notice.iso, "plain") })}</p> : null}
        <Button variant="quiet" className="no-print mt-1 !px-0" onClick={onChangeType}>{t("plan.changeType")}</Button>
      </header>

      <div className="mt-4 space-y-3">
        {plan.caution ? <Callout tone="danger"><p className="font-semibold">{t("plan.caution")}</p></Callout> : null}
        {plan.reading.weak ? (
          <Callout tone="warning">
            <p>{t("plan.weak")}</p>
            {plan.reading.weakPages?.length ? <p className="mt-1 font-semibold" data-weak-pages>{t(plan.reading.weakPages.length === 1 ? "plan.weakPage" : "plan.weakPages", { pages: plan.reading.weakPages.join(", ") })}</p> : null}
          </Callout>
        ) : null}
        {plan.reading.scannedPages?.length ? (
          <Callout tone="warning"><p data-scanned-pages>{t(plan.reading.scannedPages.length === 1 ? "plan.scannedPage" : "plan.scannedPages", { pages: plan.reading.scannedPages.join(", ") })}</p></Callout>
        ) : null}
        {plan.damagedDates.map((d) => (
          <Callout key={`${d.page}-${d.start}`} tone="warning"><p translate="no">{t("plan.damagedDate", { text: d.quote.replace(/\s+/g, " ") })}</p></Callout>
        ))}
        {!answers.noticeDate ? plan.relativeDeadlines.map((d) => (
          <Callout key={`rel-${d.page}-${d.start}`} tone="warning">
            <p translate="no" data-relative-deadline>{t("plan.relativeDeadline", { text: d.quote.replace(/\s+/g, " ").trim() })}</p>
            <Button variant="quiet" className="no-print mt-1 !px-0" onClick={onChangeType}>{t("plan.enterLetterDate")}</Button>
          </Callout>
        )) : null}
        {plan.legalHelp.urgent ? (
          <Callout tone="warning"><p className="font-semibold">{t("help.urgent")}</p><a href="#help" className="font-semibold text-primary-strong">{t("plan.legalHelp")}</a></Callout>
        ) : null}
      </div>

      {primary ? (
        <section className="mt-6" aria-labelledby="first">
          <h2 id="first" className="sr-only">{t("plan.doFirst")}</h2>
          <DateCard primary date={primary} source={sourceOf(primary)} today={today} showProgram={multi} onSee={see} onFix={fix} />
        </section>
      ) : !scam && (plan.status === "good" || plan.status === "info") ? (
        <Callout tone="good" className="mt-6"><p className="font-semibold">{t("plan.nothingNow")}</p></Callout>
      ) : null}

      {plan.steps.length ? (
        <section className="mt-10" aria-labelledby="steps">
          <SectionTitle id="steps">{t("plan.steps")}</SectionTitle>
          <ol className="space-y-3">
            {plan.steps.map((s, i) => {
              const d = s.dateId ? plan.dates.find((x) => x.id === s.dateId) : undefined;
              return (
                <li key={s.id} className="flex gap-4 rounded-card border border-line bg-card p-4">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-bold text-white">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold">{t(s.text)}</p>
                    {d && !d.superseded ? (
                      <p className="mt-1 font-semibold text-action">
                        {d.role === "appointment" ? `${t(d.label)}: ${fmt(d.iso)}${d.time ? `, ${time(d.time)}` : ""}` : t("plan.by", { date: fmt(dueDate(d)) })}
                      </p>
                    ) : null}
                    {s.actions.length ? (
                      <div className="no-print mt-3 flex flex-wrap gap-2">
                        {s.actions.map((a, j) => <StepAction key={`${a.kind}-${j}`} action={a} plan={plan} onSee={see} />)}
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {plan.documents.length ? (
        <section id="papers" className="mt-10 scroll-mt-6" aria-labelledby="papers-title">
          <SectionTitle id="papers-title" lead={t("plan.papersLead")}>{t("plan.checklist")}</SectionTitle>
          <ul className="space-y-2">
            {plan.documents.map((doc) => (
              <li key={markId(doc.evidence)}>
                <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-control border border-line bg-card p-3">
                  <input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-[var(--primary)]" />
                  <span>
                    <span translate="no" className="text-lg">{doc.text}</span>
                    {doc.mark === "unclear" ? <span className="mt-1 block text-action">{t("plan.checklistUnclear")}</span> : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Reference material, closed by default so the plan stays short: the steps above already use it. */}
      {plan.asks.length ? (
        <details className="group mt-10 rounded-card border border-line bg-card" aria-labelledby="asks">
          <summary className="flex min-h-14 cursor-pointer items-center px-5 py-3">
            <h2 id="asks" className="text-lg font-bold sm:text-xl">{t("plan.showCount", { title: t("plan.asks"), n: plan.asks.length })}</h2>
          </summary>
          <div className="border-t border-line p-4 sm:p-5">
            <p className="mb-3 text-muted">{t("plan.asksLead")}</p>
            <ul className="space-y-3">
              {plan.asks.map((a) => (
                <li key={markId(a)}>
                  <Quote sentence={a} />
                  <Button variant="quiet" className="no-print" onClick={() => see(a)}><Search aria-hidden className="size-5" />{t("plan.seeInLetter")}</Button>
                </li>
              ))}
            </ul>
          </div>
        </details>
      ) : null}

      {others.length ? (
        <details className="mt-4 rounded-card border border-line bg-card" aria-labelledby="dates" open={others.some((d) => d.certainty === "check" && !d.confirmed && d.role !== "other") || undefined}>
          <summary className="flex min-h-14 cursor-pointer items-center px-5 py-3">
            <h2 id="dates" className="text-lg font-bold sm:text-xl">{t("plan.showCount", { title: t("plan.dates"), n: others.length })}</h2>
          </summary>
          <div className="grid gap-3 border-t border-line p-4 sm:p-5 md:grid-cols-2">
            {others.map((d) => <DateCard key={d.id} date={d} source={sourceOf(d)} today={today} showProgram={multi} onSee={see} onFix={fix} />)}
          </div>
        </details>
      ) : null}

      {plan.rights.length ? (
        <section className="mt-10" aria-labelledby="rights">
          <SectionTitle id="rights" lead={t("plan.rightsLead")}>{t("plan.rights")}</SectionTitle>
          <div className="space-y-3">{plan.rights.map((r) => <RightCard key={r.id} right={r} />)}</div>
        </section>
      ) : plan.reading.weak ? (
        <section className="mt-10" aria-labelledby="rights">
          <SectionTitle id="rights">{t("plan.rights")}</SectionTitle>
          <Callout tone="warning"><p>{t("plan.weakRights")}</p></Callout>
        </section>
      ) : null}

      {allPagesQ ? (
        <Card className="no-print mt-10">
          <p className="text-lg font-bold">{t("plan.allPages.question")}</p>
          <p className="mt-1 text-muted">{t("plan.allPages.hint")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => onAnswer({ allPages: true })}>{t("plan.allPages.yes")}</Button>
            <Button variant="secondary" onClick={() => onAnswer({ allPages: false })}>{t("plan.allPages.no")}</Button>
          </div>
        </Card>
      ) : null}
      {answers.allPages === false ? <Callout tone="info" className="mt-10"><p>{t("plan.allPages.moreHint")}</p></Callout> : null}
      {answers.allPages && plan.missing.length ? (
        <section className="mt-10" aria-labelledby="missing">
          <SectionTitle id="missing" lead={t("missing.intro")}>{t("plan.missing")}</SectionTitle>
          <ul className="space-y-2">{plan.missing.map((m) => <li key={m}><Callout tone="warning"><p>{t(`missing.${m}`)}</p></Callout></li>)}</ul>
        </section>
      ) : null}
      {answers.allPages && !plan.missing.length && !plan.reading.weak && (plan.type === "denied" || plan.type === "adverse" || plan.type === "work") ? (
        <Callout tone="good" className="mt-10"><p>{t("plan.allPages.ok")}</p></Callout>
      ) : null}

      <section id="letter" className="mt-10 scroll-mt-6" aria-labelledby="letter-title">
        <h2 className="sr-only" id="letter-title">{t("plan.letter")}</h2>
        <details open={letterOpen} onToggle={(e) => setLetterOpen(e.currentTarget.open)} className="rounded-card border border-line bg-card">
          <summary className="flex min-h-14 cursor-pointer items-center gap-3 px-5 text-lg font-bold">
            <FileText aria-hidden className="size-6 text-primary" />{letterOpen ? t("plan.hideLetter") : t("plan.showLetter")}
          </summary>
          <div className="border-t border-line p-4 sm:p-5">
            <p className="mb-3 text-muted">{t("plan.letterLead")}</p>
            <LetterView letter={letter} plan={plan} />
          </div>
        </details>
      </section>

      <section id="help" className="mt-10 scroll-mt-6" aria-labelledby="help-title">
        <SectionTitle id="help-title">{t("plan.help")}</SectionTitle>
        {scam ? <Callout tone="danger" className="mb-4"><p className="font-semibold">{t("help.scam")}</p></Callout> : null}
        <div className="grid gap-4 md:grid-cols-2">
          {!scam ? (
            <Card>
              <h3 className="text-lg font-bold">{t("help.office")}</h3>
              {phones.length ? (
                <ul className="mt-2 space-y-2">
                  {phones.map((p) => (
                    <li key={p.digits}>
                      <span className="block text-sm font-semibold text-muted">{t(`phone.${p.label}`)} · {t("help.fromLetter")}</span>
                      {p.label === "fax" ? <span className="text-lg font-semibold">{p.display}</span> : (
                        <a href={telHref(p)} className="inline-flex min-h-12 items-center gap-2 text-lg font-bold text-primary-strong"><Phone aria-hidden className="size-5" />{p.display}{p.ext ? ` ext. ${p.ext}` : ""}</a>
                      )}
                      {p.check ? <span className="block text-sm font-semibold text-action">{t("plan.phoneCheck")}</span> : null}
                      {p.confirmed ? <span className="block text-sm font-semibold text-good">{t("phone.confirmed")}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : <p className="mt-2">{t("missing.officePhone")}</p>}
              {plan.caseIds[0] ? <p className="mt-3"><span className="font-semibold">{t("plan.caseNumber")}:</span> <span translate="no">{plan.caseIds[0].value}</span></p> : null}
              <CallScript plan={plan} />
            </Card>
          ) : null}
          <Card>
            <h3 className="text-lg font-bold">{t("help.legal")}</h3>
            <p className="mt-1">{t("help.legalBody")}</p>
            {plan.legalHelp.urgent ? <p className="mt-2 font-semibold text-action">{t("help.urgent")}</p> : null}
            <p className="mt-3"><ExternalLink href="https://www.lawhelp.org/">{t("plan.lawhelp")}</ExternalLink></p>
            <p className="mt-3">{t("help.211")}</p>
            <a href="tel:211" className="inline-flex min-h-12 items-center gap-2 font-bold text-primary-strong"><Phone aria-hidden className="size-5" />{t("plan.call211")}</a>
          </Card>
        </div>
      </section>

      <section className="mt-10 space-y-3">
        <div className="no-print flex flex-col gap-3 sm:flex-row">
          <Button variant="secondary" onClick={() => window.print()}><Printer aria-hidden className="size-5" />{t("plan.print")}</Button>
          <Button variant="secondary" onClick={onClear}><Trash2 aria-hidden className="size-5" />{t("plan.done")}</Button>
        </div>
        <p className="no-print text-muted">{t("plan.doneHint")}</p>
        <p className="font-semibold">{t("note.letterFirst")}</p>
        <p className="text-muted">{t("note.notLegalAdvice")}</p>
      </section>
    </main>
  );
}
