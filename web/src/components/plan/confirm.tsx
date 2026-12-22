"use client";

// "Check 2 things before we start": what the letter is about, and the date that matters most,
// each next to the letter's own words (and a crop of the photo). One tap when all is right.
// Corrections are saved as the person makes them, so the plan below is always recomputed.

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useLang } from "@/i18n/lang";
import { dueDate, type Answers, type Plan, type PlanDate, type PlanPhone } from "@/engine/plan/types";
import type { NoticeType } from "@/engine/classify/types.data";
import type { Letter, Span } from "@/engine/types";
import type { PhotoPage } from "@/store/current";
import { headlineFor } from "@/lib/program";
import { Button, Callout, Card } from "../ui";
import { DateExplanation } from "./date-card";
import { PhotoCrop } from "./letter-view";
import { Quote } from "./quote";

const ALL_TYPES: NoticeType[] = ["interview", "documents", "renewal", "denied", "adverse", "work", "approval", "overpayment", "periodic", "other", "scam"];

function TypeChoices({ options, value, onChange }: { options: NoticeType[]; value?: NoticeType; onChange: (t: NoticeType) => void }) {
  const { t } = useLang();
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {options.map((type) => (
        <label key={type} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-control border-2 px-4 py-2 font-semibold ${value === type ? "border-primary bg-primary-soft" : "border-line bg-card hover:border-primary"}`}>
          <input type="radio" name="letter-type" className="size-5 shrink-0 accent-[var(--primary)]" checked={value === type} onChange={() => onChange(type)} />
          {t(`type.${type}`)}
        </label>
      ))}
    </div>
  );
}

function KeyDate({ plan, letter, photos, answers, onAnswer }: {
  plan: Plan; letter: Letter; photos: PhotoPage[]; answers: Answers; onAnswer: (a: Partial<Answers>) => void;
}) {
  const { t, date: fmt, time } = useLang();
  const primary = plan.dates.find((d) => d.id === plan.primaryDateId);
  const source = primary?.derivedFrom ? plan.dates.find((d) => d.id === primary.derivedFrom) : undefined;
  const target = source ?? primary;
  const [fixing, setFixing] = useState(false);
  const [value, setValue] = useState(target?.iso ?? "");

  if (!primary || !target) return <p className="mt-2 text-lg">{t("confirm.noDate")}</p>;
  return (
    <div className="mt-2">
      <p className="text-lg font-semibold">{t(primary.label)}</p>
      <p className="text-2xl font-bold sm:text-3xl">{fmt(dueDate(primary))}{primary.time && primary.role === "appointment" ? `, ${time(primary.time)}` : ""}</p>
      <DateExplanation date={primary} className="mt-2" />
      {source ? <p className="mt-4 font-semibold">{t("confirm.derived")} <span className="whitespace-nowrap">{fmt(source.iso, "plain")}</span></p> : null}
      <p className="mt-4 font-semibold">{t("confirm.quote")}</p>
      <Quote className="mt-1" sentence={target.sentence} highlight={target.evidence} />
      {target.evidence ? <PhotoCrop letter={letter} photos={photos} span={target.evidence} label={target.evidence.quote} /> : null}
      {target.certainty === "check" && !target.confirmed ? (
        <Callout tone="warning" className="mt-3">
          <p className="font-bold">{t("date.check")}</p>
          <ul className="mt-1 list-disc pl-5">{target.checkReasons.map((r) => <li key={r}>{t(`check.${r}`)}</li>)}</ul>
        </Callout>
      ) : null}
      {target.confirmed ? <p className="mt-3 flex items-center gap-2 font-semibold text-good"><CheckCircle2 aria-hidden className="size-5" />{t("date.confirmed")}</p> : null}
      <Button variant="quiet" className="mt-2" aria-expanded={fixing} onClick={() => { setValue(target.iso); setFixing((f) => !f); }}>{t("confirm.fix")}</Button>
      {fixing ? (
        <form className="mt-2 flex flex-wrap items-end gap-3" onSubmit={(e) => {
          e.preventDefault();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
          onAnswer({ dates: { ...answers.dates, [target.id]: value } });
          setFixing(false);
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

/**
 * The letter counts a deadline from its own date ("within 30 days of the date of this notice") and
 * we couldn't find that date: the person types it, and the deadline is counted from their answer.
 */
function LetterDate({ windows, answers, onAnswer }: { windows: Span[]; answers: Answers; onAnswer: (a: Partial<Answers>) => void }) {
  const { t, date } = useLang();
  const [value, setValue] = useState(answers.noticeDate ?? "");
  return (
    <div className="mt-5 border-t border-line pt-4" data-letter-date>
      <h3 className="text-lg font-bold">{t("confirm.letterDate")}</h3>
      <p className="mt-1">{t("confirm.letterDateLead")}</p>
      {windows.map((w) => <Quote key={`${w.page}-${w.start}`} sentence={w} />)}
      {answers.noticeDate ? (
        <p className="mt-3 flex items-center gap-2 font-semibold text-good"><CheckCircle2 aria-hidden className="size-5" />{date(answers.noticeDate, "plain")}</p>
      ) : null}
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (/^\d{4}-\d{2}-\d{2}$/.test(value)) onAnswer({ noticeDate: value }); }}>
        <label className="flex flex-col gap-1 font-semibold">
          {t("confirm.letterDateLabel")}
          <input type="date" required value={value} onChange={(e) => setValue(e.target.value)} className="min-h-12 rounded-control border-2 border-line-strong bg-card px-3" />
        </label>
        <Button type="submit" variant="secondary">{t("confirm.letterDateSave")}</Button>
      </form>
    </div>
  );
}

/** The office number from a photo: misread digits send people to a wrong number, so it is checked too. */
function KeyPhone({ phone, letter, photos, answers, onAnswer }: {
  phone: PlanPhone; letter: Letter; photos: PhotoPage[]; answers: Answers; onAnswer: (a: Partial<Answers>) => void;
}) {
  const { t } = useLang();
  const [fixing, setFixing] = useState(false);
  const [value, setValue] = useState(phone.digits);
  const [invalid, setInvalid] = useState(false);
  return (
    <div className="mt-2">
      <p className="text-muted">{t("confirm.phoneLead")}</p>
      <p className="mt-2 text-2xl font-bold sm:text-3xl" translate="no">{phone.display}</p>
      <PhotoCrop letter={letter} photos={photos} span={phone.evidence} label={phone.evidence.quote} />
      {phone.check ? <Callout tone="warning" className="mt-3"><p>{t("plan.phoneCheck")}</p></Callout> : null}
      {phone.confirmed ? <p className="mt-3 flex items-center gap-2 font-semibold text-good"><CheckCircle2 aria-hidden className="size-5" />{t("phone.confirmed")}</p> : null}
      <Button variant="quiet" className="mt-2" aria-expanded={fixing} onClick={() => { setValue(phone.digits); setInvalid(false); setFixing((f) => !f); }}>{t("confirm.phoneFix")}</Button>
      {fixing ? (
        <form className="mt-2 flex flex-wrap items-end gap-3" onSubmit={(e) => {
          e.preventDefault();
          let digits = value.replace(/\D/g, "");
          if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
          if (!/^[2-9]\d{9}$/.test(digits)) { setInvalid(true); return; }
          onAnswer({ phones: { ...answers.phones, [phone.digits]: digits } });
          setFixing(false);
        }}>
          <label className="flex flex-col gap-1 font-semibold">
            {t("confirm.phoneLabel")}
            <input type="tel" inputMode="tel" autoComplete="off" spellCheck={false} required value={value} aria-invalid={invalid}
              onChange={(e) => setValue(e.target.value)} className="min-h-12 rounded-control border-2 border-line-strong bg-card px-3 text-lg" />
          </label>
          <Button type="submit" variant="secondary">{t("confirm.savePhone")}</Button>
          {invalid ? <p role="alert" className="w-full font-semibold text-urgent">{t("confirm.phoneInvalid")}</p> : null}
        </form>
      ) : null}
    </div>
  );
}

function PickDate({ plan, options, chosen, onChoose }: { plan: Plan; options: string[]; chosen: string; onChoose: (id: string) => void }) {
  const { t, date: fmt } = useLang();
  const dates = options.map((id) => plan.dates.find((d) => d.id === id)).filter((d): d is PlanDate => Boolean(d))
    .sort((a, b) => dueDate(a).localeCompare(dueDate(b)));
  return (
    <fieldset className="mt-2">
      <legend className="text-lg font-semibold">{t("confirm.pickDate")}</legend>
      <p className="mt-1 text-muted">{t("check.conflict")}</p>
      <div className="mt-3 space-y-3">
        {dates.map((d) => (
          <label key={d.id} className={`block cursor-pointer rounded-control border-2 p-4 ${chosen === d.id ? "border-primary bg-primary-soft" : "border-line bg-card"}`}>
            <span className="flex items-center gap-3">
              <input type="radio" name="key-date" className="size-5 shrink-0 accent-[var(--primary)]" checked={chosen === d.id} onChange={() => onChoose(d.id)} />
              <span className="text-xl font-bold">{fmt(dueDate(d))}</span>
            </span>
            <Quote className="mt-2" sentence={d.sentence} highlight={d.evidence} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Confirm({ plan, letter, photos, answers, onAnswer, onConfirm }: {
  plan: Plan;
  letter: Letter;
  photos: PhotoPage[];
  answers: Answers;
  onAnswer: (a: Partial<Answers>) => void;
  onConfirm: (a: Partial<Answers>) => void;
}) {
  const { t, lang } = useLang();
  const heading = useRef<HTMLHeadingElement>(null);
  const [typeOpen, setTypeOpen] = useState(false);
  const pickType = plan.questions.find((q) => q.kind === "pickType");
  const pickDate = plan.questions.find((q) => q.kind === "pickDate");
  const letterDate = plan.questions.find((q) => q.kind === "noticeDate");
  const dateOptions = pickDate?.kind === "pickDate" ? pickDate.options.map((o) => o.dateId) : [];
  const earliest = dateOptions.map((id) => plan.dates.find((d) => d.id === id)!).filter(Boolean).sort((a, b) => dueDate(a).localeCompare(dueDate(b)))[0];
  const [chosenDate, setChosenDate] = useState<string | undefined>();
  const primary = plan.dates.find((d) => d.id === plan.primaryDateId);
  const target = primary?.derivedFrom ? plan.dates.find((d) => d.id === primary.derivedFrom) ?? primary : primary;
  // Letters read from a photo: the office number is checked too.
  const fromPhoto = letter.pages.some((p) => p.source === "photo-ocr");
  const phone = fromPhoto ? plan.phones.find((p) => p.label === "office") ?? plan.phones.find((p) => p.label === "other") : undefined;

  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, []);

  const finish = () => {
    const dates = { ...answers.dates };
    if (pickDate && (chosenDate ?? earliest?.id)) {
      const d = plan.dates.find((x) => x.id === (chosenDate ?? earliest!.id))!;
      dates[d.id] = d.iso;
    } else if (target && !dates[target.id]) {
      dates[target.id] = target.iso;
    }
    const phones = phone && !answers.phones?.[phone.digits] ? { ...answers.phones, [phone.digits]: phone.digits } : answers.phones;
    onConfirm({ type: answers.type ?? plan.type, dates, ...(phones ? { phones } : {}) });
  };

  // With fewer than two likely kinds (for example when no program was found), offer every kind.
  const typeOptions = pickType?.kind === "pickType" && pickType.options.length >= 2 ? [...pickType.options, "other" as NoticeType] : ALL_TYPES;

  return (
    <main id="main" className="mx-auto max-w-2xl px-4 py-8 sm:py-10">
      <h1 ref={heading} tabIndex={-1} className="text-3xl font-bold outline-none sm:text-4xl">{t(phone ? "confirm.title3" : "confirm.title")}</h1>
      <p className="mt-2 text-lg text-muted">{t("confirm.lead")}</p>
      {plan.reading.weak ? <Callout tone="warning" className="mt-4"><p>{t("confirm.weak")}</p></Callout> : null}
      {plan.damagedDates.map((d) => (
        <Callout key={`${d.page}-${d.start}`} tone="warning" className="mt-4"><p translate="no">{t("plan.damagedDate", { text: d.quote.replace(/\s+/g, " ") })}</p></Callout>
      ))}

      <Card className="mt-6" aria-labelledby="confirm-type">
        <h2 id="confirm-type" className="flex items-center gap-3 text-xl font-bold">
          <span aria-hidden className="grid size-8 place-items-center rounded-full bg-primary text-base text-white">1</span>{t("confirm.type")}
        </h2>
        {pickType ? (
          <fieldset className="mt-3">
            <legend className="text-lg font-semibold">{t("confirm.pickType")}</legend>
            <TypeChoices options={typeOptions} value={answers.type} onChange={(type) => onAnswer({ type })} />
          </fieldset>
        ) : (
          <>
            <p className="mt-3 text-xl font-bold leading-snug">{t(headlineFor(plan, lang))}</p>
            <Button variant="quiet" className="mt-1" aria-expanded={typeOpen} onClick={() => setTypeOpen((o) => !o)}>{t("confirm.typeChange")}</Button>
            {typeOpen ? (
              <fieldset className="mt-1">
                <legend className="font-semibold">{t("confirm.pickType")}</legend>
                <TypeChoices options={ALL_TYPES} value={answers.type ?? plan.type} onChange={(type) => onAnswer({ type })} />
              </fieldset>
            ) : null}
          </>
        )}
      </Card>

      <Card className="mt-4" aria-labelledby="confirm-date">
        <h2 id="confirm-date" className="flex items-center gap-3 text-xl font-bold">
          <span aria-hidden className="grid size-8 place-items-center rounded-full bg-primary text-base text-white">2</span>{t("confirm.date")}
        </h2>
        {pickDate && earliest ? (
          <PickDate plan={plan} options={dateOptions} chosen={chosenDate ?? earliest.id} onChoose={setChosenDate} />
        ) : (
          <KeyDate key={target?.id ?? "none"} plan={plan} letter={letter} photos={photos} answers={answers} onAnswer={onAnswer} />
        )}
        {letterDate?.kind === "noticeDate" || answers.noticeDate ? (
          <LetterDate windows={letterDate?.kind === "noticeDate" ? letterDate.windows : []} answers={answers} onAnswer={onAnswer} />
        ) : null}
      </Card>

      {phone ? (
        <Card className="mt-4" aria-labelledby="confirm-phone">
          <h2 id="confirm-phone" className="flex items-center gap-3 text-xl font-bold">
            <span aria-hidden className="grid size-8 place-items-center rounded-full bg-primary text-base text-white">3</span>{t("confirm.phone")}
          </h2>
          <KeyPhone key={phone.digits} phone={phone} letter={letter} photos={photos} answers={answers} onAnswer={onAnswer} />
        </Card>
      ) : null}

      <div className="mt-6">
        <Button className="w-full sm:w-auto" disabled={Boolean(pickType)} onClick={finish}>{t("confirm.yes")}</Button>
        {pickType ? <p className="mt-2 flex items-center gap-2 text-muted"><AlertTriangle aria-hidden className="size-5" />{t("confirm.choose")}</p> : null}
      </div>
    </main>
  );
}
