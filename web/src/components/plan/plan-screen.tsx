"use client";

import Link from "next/link";
import { useMemo } from "react";
import { analyze } from "@/engine/analyze";
import type { Answers, Plan } from "@/engine/plan/types";
import { useLang } from "@/i18n/lang";
import { useToday } from "@/lib/today";
import { useCurrentLetter } from "@/store/current";
import { Callout, Card, LinkButton } from "../ui";
import { Confirm } from "./confirm";
import { PlanView } from "./plan-view";

export function EmptyPlan({ error = false }: { error?: boolean }) {
  const { t } = useLang();
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-12">
      <Card>
        <h1 className="text-2xl font-bold">{t("plan.empty.title")}</h1>
        {error ? <Callout tone="danger" className="mt-3"><p>{t("check.error.read")}</p></Callout> : <p className="mt-2 text-lg">{t("plan.empty.body")}</p>}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <LinkButton href="/check/">{t("ui.nav.check")}</LinkButton>
          <Link href="/examples/" className="inline-flex min-h-12 items-center font-semibold text-primary-strong">{t("home.example")}</Link>
        </div>
      </Card>
    </main>
  );
}

/** Shared by the plan and the hearing request: the current letter, analysed for today. */
export function useAnalysis(): { status: "loading" } | { status: "empty" } | { status: "error" } | { status: "ready"; plan: Plan; today: string } {
  const { current, ready } = useCurrentLetter();
  const today = useToday();
  return useMemo(() => {
    if (!ready || !today) return { status: "loading" };
    if (!current) return { status: "empty" };
    try {
      return { status: "ready", plan: analyze(current.letter, current.answers, { today }).plan, today };
    } catch {
      return { status: "error" };
    }
  }, [current, ready, today]);
}

export function Loading() {
  return <main id="main" className="mx-auto min-h-[60vh] max-w-3xl px-4 py-10" aria-busy="true" />;
}

export function PlanScreen() {
  const { current, photos, update, clear } = useCurrentLetter();
  const analysis = useAnalysis();

  if (analysis.status === "loading") return <Loading />;
  if (analysis.status === "empty" || !current) return <EmptyPlan />;
  if (analysis.status === "error") return <EmptyPlan error />;
  const { plan, today } = analysis;

  const answer = (a: Partial<Answers>) => update((c) => ({ ...c, answers: { ...c.answers, ...a } }));

  if (!current.confirmed && plan.type !== "scam") {
    return (
      <Confirm
        plan={plan}
        letter={current.letter}
        photos={photos}
        answers={current.answers}
        onAnswer={answer}
        onConfirm={(a) => update((c) => ({ ...c, answers: { ...c.answers, ...a }, confirmed: true }))}
      />
    );
  }
  return (
    <PlanView
      plan={plan}
      letter={current.letter}
      photos={photos}
      answers={current.answers}
      today={today}
      onAnswer={answer}
      onChangeType={() => update((c) => ({ ...c, confirmed: false }))}
      onClear={clear}
    />
  );
}
