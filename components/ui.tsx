import Link from "next/link";
import type { ReactNode } from "react";

const TONES: Record<string, string> = {
  slate: "bg-slate-100 text-slate-600 ring-slate-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  indigo: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  amber: "bg-amber-50 text-amber-700 ring-amber-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  orange: "bg-orange-50 text-orange-700 ring-orange-200",
  rose: "bg-rose-50 text-rose-700 ring-rose-200",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  teal: "bg-teal-50 text-teal-700 ring-teal-200",
  cyan: "bg-cyan-50 text-cyan-700 ring-cyan-200",
  navy: "bg-navy-50 text-navy-700 ring-navy-200",
};

const STATUS_TONE: Record<string, string> = {
  DRAFT: "slate", SUBMITTED: "sky", CREDIT_REVIEW: "indigo", READY_FOR_APPROVAL: "amber",
  IN_APPROVAL: "violet", RETURNED: "orange", REJECTED: "rose", APPROVED: "emerald",
  LEGAL_BINDING: "teal", LIMIT_ESTABLISHED: "cyan", CLOSED: "slate", CANCELLED: "slate",
  MISSING: "rose", RECEIVED: "amber", VERIFIED: "emerald",
  PENDING: "amber", SATISFIED: "emerald", WAIVED: "slate", OPEN: "amber",
  ACTIVE: "emerald", PROPOSED: "amber", SUSPENDED: "rose", EXPIRED: "slate",
  REQUESTED: "amber", CHECKED: "sky", SENT: "violet", ACKNOWLEDGED: "emerald", FAILED: "rose",
  QUEUED: "amber", ACKED: "emerald", SIGNED: "emerald", REGISTERED: "teal", DRAFTED: "sky",
  STRONG: "emerald", SATISFACTORY: "sky", WATCH: "amber", SUBSTANDARD: "rose",
  PROSPECT: "slate", QUALIFIED: "sky", PROPOSAL: "indigo", NEGOTIATION: "violet", WON: "emerald", LOST: "rose",
};

export function Badge({ children, tone = "slate", className = "" }: { children: ReactNode; tone?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ring-1 ring-inset ${TONES[tone] ?? TONES.slate} ${className}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ value, label, tone }: { value: string; label?: string; tone?: string }) {
  return <Badge tone={tone ?? STATUS_TONE[value] ?? "slate"}>{label ?? value.replaceAll("_", " ")}</Badge>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function CardHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h3 className="text-sm font-semibold text-navy-900">{title}</h3>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-navy-950">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function Stat({ label, value, sub, tone = "navy" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: string }) {
  const bar: Record<string, string> = {
    navy: "bg-navy-700", emerald: "bg-emerald-500", amber: "bg-amber-500", rose: "bg-rose-500", violet: "bg-violet-500", teal: "bg-teal-500",
  };
  return (
    <div className="card card-pad relative overflow-hidden">
      <div className={`absolute inset-x-0 top-0 h-0.5 ${bar[tone] ?? bar.navy}`} />
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1.5 text-[22px] font-semibold leading-tight tracking-tight text-navy-950">{value}</p>
      {sub ? <p className="mt-1 text-xs text-slate-500">{sub}</p> : null}
    </div>
  );
}

export function Progress({ value, max = 100, tone = "navy", className = "" }: { value: number; max?: number; tone?: string; className?: string }) {
  const pct = Math.min(100, Math.max(0, (value / (max || 1)) * 100));
  const colors: Record<string, string> = {
    navy: "bg-navy-600", emerald: "bg-emerald-500", amber: "bg-amber-500", rose: "bg-rose-500", violet: "bg-violet-500", teal: "bg-teal-500",
  };
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-slate-100 ${className}`}>
      <div className={`h-full rounded-full ${colors[tone] ?? colors.navy}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" /></svg>
      </div>
      <p className="text-sm font-medium text-slate-600">{title}</p>
      {hint ? <p className="mt-1 max-w-sm text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

export function Flash({ ok, err }: { ok?: string; err?: string }) {
  if (!ok && !err) return null;
  const isErr = Boolean(err);
  return (
    <div className={`mb-5 flex items-start gap-2 rounded-lg border px-4 py-3 text-sm ${isErr ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
      <span className="mt-0.5 font-bold">{isErr ? "!" : "✓"}</span>
      <span>{err ?? ok}</span>
    </div>
  );
}

export function KeyValue({ rows, cols = 2 }: { rows: Array<[ReactNode, ReactNode]>; cols?: number }) {
  return (
    <dl className={`grid gap-x-6 gap-y-3 ${cols === 3 ? "sm:grid-cols-3" : cols === 1 ? "" : "sm:grid-cols-2"}`}>
      {rows.map(([k, v], i) => (
        <div key={i}>
          <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k}</dt>
          <dd className="mt-0.5 text-sm text-slate-700">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Avatar({ name, className = "" }: { name: string; className?: string }) {
  const initials = name.split(" ").filter(Boolean).slice(0, 2).map((s) => s[0]).join("").toUpperCase();
  return (
    <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-100 text-[10.5px] font-bold text-navy-700 ${className}`}>
      {initials}
    </span>
  );
}

export function Tabs({ items }: { items: Array<{ href: string; label: string; active: boolean; count?: number }> }) {
  return (
    <div className="scroll-thin mb-5 flex gap-1 overflow-x-auto border-b border-slate-200">
      {items.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-medium transition ${t.active ? "border-navy-700 text-navy-900" : "border-transparent text-slate-500 hover:text-navy-800"}`}
        >
          {t.label}
          {typeof t.count === "number" ? (
            <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${t.active ? "bg-navy-100 text-navy-700" : "bg-slate-100 text-slate-500"}`}>{t.count}</span>
          ) : null}
        </Link>
      ))}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-slate-500">{children}</h2>
      {action}
    </div>
  );
}

export function Actor({ name, subtitle }: { name: string; subtitle?: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Avatar name={name} />
      <span className="leading-tight">
        <span className="block text-[13px] font-medium text-slate-800">{name}</span>
        {subtitle ? <span className="block text-[11px] text-slate-400">{subtitle}</span> : null}
      </span>
    </span>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-slate-400">{hint}</span> : null}
    </label>
  );
}
