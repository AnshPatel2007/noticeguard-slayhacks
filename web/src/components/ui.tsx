// Small building blocks shared by every screen. Touch targets are at least 48 px; every status
// has an icon and a word, never colour alone.

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, Clock } from "lucide-react";
import type { Status } from "@/engine/plan/types";

type Variant = "primary" | "secondary" | "quiet";

const BASE = "inline-flex items-center justify-center gap-2 rounded-control font-semibold text-center transition-colors disabled:opacity-50 disabled:cursor-not-allowed no-underline";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-white hover:bg-primary-strong min-h-14 px-6 text-lg shadow-sm",
  secondary: "bg-card text-primary-strong border-2 border-primary hover:bg-primary-soft min-h-12 px-5",
  quiet: "bg-transparent text-primary-strong underline underline-offset-4 decoration-2 hover:decoration-4 min-h-12 px-2",
};

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button type="button" className={`${BASE} ${VARIANTS[variant]} ${className}`} {...props} />;
}

export function LinkButton({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${BASE} ${VARIANTS[variant]} ${className}`} {...props} />;
}

/** A link to another website: opens in a new tab and sends no referrer. */
export function ExternalLink({ className = "", children, ...props }: ComponentProps<"a">) {
  return (
    <a target="_blank" rel="noopener noreferrer" className={`font-semibold text-primary-strong underline underline-offset-4 ${className}`} {...props}>
      {children}
    </a>
  );
}

export function Card({ className = "", children, ...props }: ComponentProps<"section">) {
  return (
    <section className={`rounded-card border border-line bg-card p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04),0_4px_16px_rgba(0,0,0,0.03)] sm:p-6 ${className}`} {...props}>
      {children}
    </section>
  );
}

const CALLOUT: Record<"info" | "warning" | "danger" | "good", { box: string; icon: ReactNode }> = {
  info: { box: "bg-info-soft text-ink border-info/30", icon: <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-info" /> },
  warning: { box: "bg-action-soft text-ink border-action/30", icon: <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-action" /> },
  danger: { box: "bg-urgent-soft text-ink border-urgent/30", icon: <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-urgent" /> },
  good: { box: "bg-good-soft text-ink border-good/30", icon: <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-good" /> },
};

export function Callout({ tone = "info", children, className = "" }: { tone?: keyof typeof CALLOUT; children: ReactNode; className?: string }) {
  const c = CALLOUT[tone];
  return (
    <div className={`flex gap-3 rounded-control border p-4 ${c.box} ${className}`}>
      {c.icon}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

const STATUS: Record<Status, { cls: string; icon: ReactNode }> = {
  urgent: { cls: "bg-urgent-soft text-urgent", icon: <Clock aria-hidden className="size-4" /> },
  action: { cls: "bg-action-soft text-action", icon: <AlertTriangle aria-hidden className="size-4" /> },
  good: { cls: "bg-good-soft text-good", icon: <CheckCircle2 aria-hidden className="size-4" /> },
  info: { cls: "bg-info-soft text-info", icon: <Info aria-hidden className="size-4" /> },
  caution: { cls: "bg-urgent-soft text-urgent", icon: <ShieldAlert aria-hidden className="size-4" /> },
};

export function StatusPill({ status, label }: { status: Status; label: string }) {
  const s = STATUS[status];
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${s.cls}`}>{s.icon}{label}</span>;
}

export function Chip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full border border-line bg-paper px-3 py-1 text-sm font-semibold text-muted ${className}`}>{children}</span>;
}

export function SectionTitle({ id, children, lead }: { id?: string; children: ReactNode; lead?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 id={id} className="text-xl font-bold leading-snug sm:text-2xl">{children}</h2>
      {lead ? <p className="mt-1 text-muted">{lead}</p> : null}
    </div>
  );
}
