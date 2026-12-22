"use client";

import { useLang } from "@/i18n/lang";
import { LinkButton } from "./ui";

export function NotFoundPage() {
  const { t } = useLang();
  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold">{t("notFound.title")}</h1>
      <p className="mt-4 text-lg text-muted">{t("notFound.body")}</p>
      <LinkButton href="/check/" className="mt-6">{t("ui.nav.check")}</LinkButton>
    </main>
  );
}
