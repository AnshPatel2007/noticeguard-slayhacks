"use client";

// A written fair-hearing request, built from what the person types here. Nothing is saved or
// sent: the person copies or prints it and sends it the way their letter says.
// Continued benefits are a real choice with a cost (repayment if the person loses), so there is
// no default answer, and "ask legal aid first" is always offered.

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { ArrowLeft, Copy, Lock, Phone, Printer } from "lucide-react";
import { useLang } from "@/i18n/lang";
import { formatDate, t as translate } from "@/i18n/t";
import type { MessageKey } from "@/i18n/en";
import { dueDate, type Plan } from "@/engine/plan/types";
import { telHref } from "@/engine/extract/phones";
import type { Lang } from "@/engine/types";
import { daysBetween } from "@/engine/dates/civil";
import { programParam } from "@/lib/program";
import { Button, Callout, Card } from "../ui";
import { EmptyPlan, Loading, useAnalysis } from "./plan-screen";

const REASONS = ["reason", "sent", "noLetter", "income", "amount"] as const;
type Continue = "yes" | "no" | "unsure";

function Field({ label, value, onChange, type = "text", autoComplete }: { label: string; value: string; onChange: (v: string) => void; type?: string; autoComplete?: string }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <input id={id} type={type} value={value} autoComplete={autoComplete} spellCheck={false} onChange={(e) => onChange(e.target.value)}
        className="min-h-12 rounded-control border-2 border-line-strong bg-card px-3 text-lg" />
    </div>
  );
}

export function requestText(plan: Plan, lang: Lang, form: { name: string; caseNo: string; phone: string; address: string; reasons: string[]; own: string; cont?: Continue }): string {
  const tr = (key: MessageKey, params?: Record<string, string | number | { key: MessageKey }>) => translate(lang, key, params);
  const notice = plan.dates.find((d) => d.role === "noticeDate" && !d.superseded);
  const program = programParam(plan, lang);
  const ask = plan.program
    ? notice ? translate(lang, { key: "hearing.letter.ask", params: { date: formatDate(notice.iso, lang, "plain"), program } }) : translate(lang, { key: "hearing.letter.askNoDate", params: { program } })
    : notice ? tr("hearing.letter.askGeneric", { date: formatDate(notice.iso, lang, "plain") }) : tr("hearing.letter.askGenericNoDate");
  const reasons = [...form.reasons.map((r) => tr(`hearing.why.${r}` as MessageKey)), form.own.trim()].filter(Boolean).join(". ");
  const lines: (string | null)[] = [
    tr("hearing.letter.to"),
    "",
    ask,
    form.caseNo.trim() ? tr("hearing.letter.caseLine", { case: form.caseNo.trim() }) : null,
    form.cont === "yes" ? tr("hearing.letter.continueYes") : form.cont === "no" ? tr("hearing.letter.continueNo") : null,
    reasons ? tr("hearing.letter.reason", { reason: reasons }) : null,
    tr("hearing.letter.contact"),
    "",
    form.name.trim() || "______________________",
    form.address.trim() || null,
    form.phone.trim() ? tr("hearing.letter.phoneLine", { phone: form.phone.trim() }) : null,
    "",
    tr("hearing.letter.signature"),
    tr("hearing.letter.dateLine"),
  ];
  return lines.filter((l): l is string => l !== null).join("\n");
}

function Builder({ plan, today }: { plan: Plan; today: string }) {
  const { t, date: fmt } = useLang();
  const [name, setName] = useState("");
  const [caseNo, setCaseNo] = useState(plan.caseIds[0]?.value ?? "");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [reasons, setReasons] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [cont, setCont] = useState<Continue | undefined>();
  const [reqLang, setReqLang] = useState<Lang>("en");
  const [copied, setCopied] = useState(false);
  const ownId = useId();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const continuedApplies = plan.rights.some((r) => r.id === "snapContinued" || r.id === "mcdContinued" || r.id === "mcdReinstate");
  const keep = plan.dates.find((d) => d.role === "keepBenefitsBy" && !d.superseded && daysBetween(today, dueDate(d)) >= 0);
  const hearingPhone = plan.phones.find((p) => p.label === "hearings") ?? plan.phones.find((p) => p.label === "office");
  const text = requestText(plan, reqLang, { name, caseNo, phone, address, reasons, own, cont });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: the text is still on screen to select by hand.
    }
  };

  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
      <Link href="/plan/" className="no-print inline-flex min-h-12 items-center gap-2 font-semibold text-primary-strong"><ArrowLeft aria-hidden className="size-5" />{t("hearing.back")}</Link>
      <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{t("hearing.title")}</h1>
      <p className="mt-2 text-lg">{t("hearing.lead")}</p>
      <Callout tone="info" className="no-print mt-4">
        <p>{t("hearing.fastest")}</p>
        {hearingPhone ? (
          <a href={telHref(hearingPhone)} className="mt-2 inline-flex min-h-12 items-center gap-2 font-bold text-primary-strong">
            <Phone aria-hidden className="size-5" />{t("plan.call", { number: hearingPhone.display })}
          </a>
        ) : null}
        {hearingPhone?.check ? <p className="text-sm font-semibold text-action">{t("plan.phoneCheck")}</p> : null}
      </Callout>

      <div className="no-print">
        <Card className="mt-6">
          <h2 className="text-xl font-bold">{t("hearing.details")}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label={t("hearing.name")} value={name} onChange={setName} autoComplete="name" />
            <Field label={t("hearing.case")} value={caseNo} onChange={setCaseNo} autoComplete="off" />
            <Field label={t("hearing.phone")} value={phone} onChange={setPhone} type="tel" autoComplete="tel" />
            <Field label={t("hearing.address")} value={address} onChange={setAddress} autoComplete="street-address" />
          </div>
        </Card>

        <Card className="mt-4">
          <fieldset>
            <legend className="text-xl font-bold">{t("hearing.why")}</legend>
            <div className="mt-3 space-y-2">
              {REASONS.map((r) => (
                <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-line px-3 py-2">
                  <input type="checkbox" className="size-5 shrink-0 accent-[var(--primary)]" checked={reasons.includes(r)}
                    onChange={(e) => setReasons((all) => (e.target.checked ? [...all, r] : all.filter((x) => x !== r)))} />
                  {t(`hearing.why.${r}`)}
                </label>
              ))}
            </div>
            <label htmlFor={ownId} className="mt-4 block font-semibold">{t("hearing.why.own")}</label>
            <textarea id={ownId} value={own} spellCheck={false} onChange={(e) => setOwn(e.target.value)} rows={3}
              className="mt-1 w-full rounded-control border-2 border-line-strong bg-card p-3 text-lg" />
          </fieldset>
        </Card>

        {continuedApplies ? (
          <Card className="mt-4">
            <fieldset>
              <legend className="text-xl font-bold">{t("hearing.continue.title")}</legend>
              <p className="mt-1">{t("hearing.continue.lead")}</p>
              {keep ? <p className="mt-1 font-semibold text-action">{t(keep.label)}: {fmt(dueDate(keep))}</p> : null}
              <div className="mt-3 space-y-2">
                {(["yes", "no", "unsure"] as const).map((c) => (
                  <label key={c} className={`block cursor-pointer rounded-control border-2 px-4 py-3 ${cont === c ? "border-primary bg-primary-soft" : "border-line"}`}>
                    <span className="flex items-center gap-3 font-semibold">
                      <input type="radio" name="continue" className="size-5 shrink-0 accent-[var(--primary)]" checked={cont === c} onChange={() => setCont(c)} />
                      {t(`hearing.continue.${c}`)}
                    </span>
                    {c === "yes" ? <span className="mt-1 block pl-8 text-action">{t("hearing.continue.yesNote")}</span> : null}
                    {c === "unsure" ? <span className="mt-1 block pl-8">{t("hearing.continue.unsureNote")}</span> : null}
                  </label>
                ))}
              </div>
            </fieldset>
          </Card>
        ) : null}

        <fieldset className="mt-6">
          <legend className="font-bold">{t("hearing.language")}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {(["en", "es"] as const).map((l) => (
              <label key={l} className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-control border-2 px-4 font-semibold ${reqLang === l ? "border-primary bg-primary-soft" : "border-line"}`}>
                <input type="radio" name="request-language" className="size-5 accent-[var(--primary)]" checked={reqLang === l} onChange={() => setReqLang(l)} />
                <span lang={l}>{l === "en" ? "English" : "Español"}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <section className="mt-6" aria-labelledby="preview">
        <h2 id="preview" className="no-print text-xl font-bold">{t("hearing.preview")}</h2>
        <pre lang={reqLang} translate="no" className="mt-2 whitespace-pre-wrap rounded-card border-2 border-line-strong bg-card p-5 font-[inherit] text-lg leading-relaxed">{text}</pre>
      </section>

      <div className="no-print mt-4 flex flex-col gap-3 sm:flex-row">
        <Button onClick={() => void copy()}><Copy aria-hidden className="size-5" />{copied ? t("hearing.copied") : t("hearing.copy")}</Button>
        <Button variant="secondary" onClick={() => window.print()}><Printer aria-hidden className="size-5" />{t("hearing.print")}</Button>
      </div>
      <p role="status" className="sr-only">{copied ? t("hearing.copied") : ""}</p>

      <Card className="no-print mt-6">
        <h2 className="text-xl font-bold">{t("hearing.send")}</h2>
        <p className="mt-1">{t("hearing.send.body")}</p>
        <p className="mt-3 flex items-start gap-2 text-muted"><Lock aria-hidden className="mt-0.5 size-5 shrink-0" />{t("hearing.private")}</p>
      </Card>
    </main>
  );
}

export function HearingRequest() {
  const analysis = useAnalysis();
  const { t } = useLang();
  if (analysis.status === "loading") return <Loading />;
  if (analysis.status !== "ready") {
    return analysis.status === "error" ? <EmptyPlan error /> : (
      <main id="main" className="mx-auto max-w-xl px-4 py-12">
        <Card>
          <h1 className="text-2xl font-bold">{t("hearing.title")}</h1>
          <p className="mt-2 text-lg">{t("hearing.empty")}</p>
          <Link href="/check/" className="mt-4 inline-flex min-h-12 items-center font-semibold text-primary-strong">{t("ui.nav.check")}</Link>
        </Card>
      </main>
    );
  }
  return <Builder plan={analysis.plan} today={analysis.today} />;
}
