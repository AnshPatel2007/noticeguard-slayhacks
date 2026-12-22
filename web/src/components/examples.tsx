"use client";

import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import { useLang } from "@/i18n/lang";
import { useToday } from "@/lib/today";
import { useCurrentLetter } from "@/store/current";
import { EXAMPLES, type Example } from "@/examples/letters";
import { Button, Card, Chip } from "./ui";

export function Examples() {
  const { t } = useLang();
  const today = useToday();
  const router = useRouter();
  const { start } = useCurrentLetter();

  const open = (example: Example) => {
    if (!today) return;
    start({ letter: { lang: example.lang, pages: [{ n: 1, source: "example", raw: example.text(today) }] }, source: "example", exampleId: example.id });
    router.push("/plan/");
  };

  return (
    <main id="main" className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold sm:text-4xl">{t("examples.title")}</h1>
      <p className="mt-2 max-w-2xl text-lg text-muted">{t("examples.lead")}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {EXAMPLES.map((example) => (
          <li key={example.id}>
            <Card className="flex h-full flex-col">
              <div className="flex flex-wrap gap-2">
                <Chip><FileText aria-hidden className="size-4" />{t("examples.made")}</Chip>
                {example.lang === "es" ? <Chip><span lang="es">Español</span></Chip> : null}
              </div>
              <h2 className="mt-3 text-xl font-bold">{t(example.title)}</h2>
              <p className="mt-1 flex-1 text-muted">{t(example.body)}</p>
              {today ? (
                <details className="mt-3">
                  <summary className="cursor-pointer font-semibold text-primary-strong underline underline-offset-4">{t("plan.showLetter")}</summary>
                  <pre translate="no" lang={example.lang} className="letter-text mt-2 max-h-72 overflow-y-auto rounded-control border border-line bg-paper p-3 font-mono text-sm leading-relaxed">{example.text(today)}</pre>
                </details>
              ) : null}
              <Button className="mt-4 w-full" disabled={!today} onClick={() => open(example)}>{t("examples.open")}</Button>
            </Card>
          </li>
        ))}
      </ul>
    </main>
  );
}
