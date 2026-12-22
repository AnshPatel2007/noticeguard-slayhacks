"use client";

import { useState } from "react";
import { AlertTriangle, CalendarPlus, CheckCircle2, Search } from "lucide-react";
import { useLang } from "@/i18n/lang";
import { dueDate, type PlanDate } from "@/engine/plan/types";
import type { Span } from "@/engine/types";
import { daysBetween } from "@/engine/dates/civil";
import { downloadIcs } from "@/lib/ics";
import { Button, Chip } from "../ui";

type T = ReturnType<typeof useLang>["t"];

export function daysLeftLabel(t: T, due: string, today: string): { text: string; tone: "urgent" | "action" | "muted" } {
  const n = daysBetween(today, due);
  if (n < 0) return { text: n === -1 ? t("date.daysLeft.pastOne") : t("date.daysLeft.past", { n: -n }), tone: "muted" };
  if (n === 0) return { text: t("date.daysLeft.today"), tone: "urgent" };
  return { text: n === 1 ? t("date.daysLeft.one") : t("date.daysLeft.many", { n }), tone: n <= 3 ? "urgent" : "action" };
}

export function CalendarButton({ date, variant = "secondary" }: { date: PlanDate; variant?: "primary" | "secondary" }) {
  const { t } = useLang();
  return (
    <Button variant={variant} onClick={() => downloadIcs({
      date: dueDate(date),
      time: date.role === "appointment" ? date.time : undefined,
      title: t("ics.title"),
      description: t("ics.description"),
    })}>
      <CalendarPlus aria-hidden className="size-5" />{t("plan.addCalendar")}
    </Button>
  );
}

/** How this date was worked out, in one or two plain sentences. */
export function DateExplanation({ date, className = "" }: { date: PlanDate; className?: string }) {
  const { t, date: fmt } = useLang();
  const due = dueDate(date);
  const lines: string[] = [];
  if (date.superseded) lines.push(t("date.superseded"));
  if (date.role === "keepBenefitsBy" && date.derivedFrom && date.actBy) lines.push(t("plan.keepBefore", { date: fmt(date.iso, "plain"), due: fmt(due) }));
  else if (date.actBy) lines.push(t("plan.before", { date: fmt(date.iso, "plain"), due: fmt(due) }));
  if (date.math && date.basis === "relative") lines.push(t(date.math.unit === "business" ? "date.math.business" : "date.math.calendar", { days: date.math.days, from: fmt(date.math.from, "plain") }));
  if (date.basis === "rule" && date.math?.rule) lines.push(t("date.math.rule", { days: date.math.days, from: fmt(date.math.from, "plain") }), t("plan.estimate"));
  if (!lines.length) return null;
  return <div className={`space-y-1 ${className}`}>{lines.map((l) => <p key={l}>{l}</p>)}</div>;
}

export function DateCard({ date, today, primary = false, source, showProgram = false, onSee, onFix }: {
  date: PlanDate;
  today: string;
  primary?: boolean;
  /** On letters about two programs, say which program each date is for. */
  showProgram?: boolean;
  /** The date in the letter this one is worked out from; a correction goes there. */
  source?: PlanDate;
  onSee?: (span: Span) => void;
  onFix?: (id: string, iso: string) => void;
}) {
  const { t, date: fmt, time } = useLang();
  const target = source ?? date;
  const [fixing, setFixing] = useState(false);
  const [value, setValue] = useState(target.iso);
  const due = dueDate(date);
  const left = daysLeftLabel(t, due, today);
  const passed = daysBetween(today, due) < 0;
  const isNotice = date.role === "noticeDate";
  const actionable = !passed && !date.superseded && !isNotice;
  const program = showProgram && date.program ? t(date.program === "snap" ? "program.snap" : "program.medicaid") : null;
  const evidence = target.evidence ?? date.evidence;

  const frame = date.superseded ? "border-line bg-paper opacity-80"
    : primary ? (left.tone === "urgent" ? "border-urgent/50 bg-urgent-soft" : passed ? "border-line bg-paper" : "border-action/40 bg-action-soft")
      : "border-line bg-card";

  return (
    <div className={`rounded-card border-2 p-4 sm:p-5 ${frame}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className={`font-bold ${primary ? "text-sm uppercase tracking-wide" : ""} ${primary ? (left.tone === "urgent" ? "text-urgent" : "text-action") : "text-ink"}`}>
          {primary ? t("plan.doFirst") : t(date.label)}
        </p>
        {program ? <Chip>{program}</Chip> : null}
        {date.basis === "rule" ? <Chip>{t("date.estimate")}</Chip> : null}
      </div>
      {primary ? <p className="mt-1 text-lg font-semibold">{t(date.label)}</p> : null}
      <p className={`mt-1 font-bold ${primary ? "text-2xl sm:text-3xl" : "text-xl"} ${date.superseded ? "line-through decoration-2" : ""}`}>
        {fmt(due)}{date.time && date.role === "appointment" ? `, ${time(date.time)}` : ""}
      </p>
      {!isNotice && !date.superseded ? (
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`inline-flex rounded-full px-3 py-0.5 text-sm font-bold ${left.tone === "urgent" ? "bg-urgent text-white" : left.tone === "action" ? "bg-card text-action" : "bg-card text-muted"}`}>{left.text}</span>
          {date.confirmed && date.basis !== "rule" ? <span className="inline-flex items-center gap-1 text-sm font-semibold text-good"><CheckCircle2 aria-hidden className="size-4" />{t("date.confirmed")}</span> : null}
        </p>
      ) : null}

      <DateExplanation date={date} className="mt-3" />
      {date.closed && actionable ? (
        <p className="mt-2">{date.closed.kind === "holiday"
          ? t("date.holiday", { holiday: date.closed.name ?? "", before: fmt(date.closed.before) })
          : t("date.weekend", { weekday: fmt(due, "weekday"), before: fmt(date.closed.before) })}</p>
      ) : null}
      {passed && primary ? <p className="mt-2 font-semibold">{t("plan.passed")}</p> : null}

      {date.certainty === "check" && !date.confirmed ? (
        <div className="mt-3 rounded-control bg-card p-3">
          <p className="flex items-center gap-2 font-bold text-action"><AlertTriangle aria-hidden className="size-5" />{t("date.check")}</p>
          <ul className="mt-1 list-disc pl-6">
            {date.checkReasons.map((r) => <li key={r}>{t(`check.${r}`)}</li>)}
          </ul>
        </div>
      ) : null}

      <div className="no-print mt-4 flex flex-wrap gap-2">
        {actionable ? <CalendarButton date={date} variant={primary ? "primary" : "secondary"} /> : null}
        {evidence && onSee ? (
          <Button variant="quiet" onClick={() => onSee(evidence)}><Search aria-hidden className="size-5" />{t("plan.seeInLetter")}</Button>
        ) : null}
        {onFix && !date.superseded ? (
          <Button variant="quiet" aria-expanded={fixing} onClick={() => { setValue(target.iso); setFixing((f) => !f); }}>{t("confirm.fix")}</Button>
        ) : null}
      </div>
      {fixing && onFix ? (
        <form className="no-print mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{4}-\d{2}-\d{2}$/.test(value)) { onFix(target.id, value); setFixing(false); }
        }}>
          <label className="flex flex-col gap-1 font-semibold">
            {t("confirm.fixLabel")}
            <input type="date" required value={value} onChange={(e) => setValue(e.target.value)} className="min-h-12 rounded-control border-2 border-line-strong bg-card px-3" />
          </label>
          <Button type="submit" variant="secondary">{t("confirm.save")}</Button>
        </form>
      ) : null}
    </div>
  );
}
