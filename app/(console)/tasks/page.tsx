import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { myTasks, slaState } from "@/lib/queries";
import { fmtShort, fmtDate, SEGMENT_LABEL, STATUS_LABEL } from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, Flash, PageHeader, Stat, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const tasks = myTasks(db, user);
  const mine = db.applications.filter((a) => a.ownerId === user.id && ["DRAFT", "RETURNED", "CREDIT_REVIEW"].includes(a.status));
  const overdue = tasks.filter((t) => slaState(t.step).days < 0).length;

  return (
    <>
      <PageHeader title="Tugas saya" subtitle="Antrean kerja berdasarkan peran, delegasi, dan status pengajuan" />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="Tanda tangan menunggu" value={tasks.length} sub={`${overdue} melewati SLA`} tone={overdue ? "rose" : "violet"} />
        <Stat label="Pengajuan saya" value={mine.length} sub="draf / revisi / dalam review" tone="navy" />
        <Stat label="Peran aktif" value={user.role.replaceAll("_", " ")} sub={user.title} tone="teal" />
      </div>

      <Card className="mb-5">
        <CardHeader title="Antrean persetujuan" subtitle="Tahap yang sah untuk Anda tanda tangani" />
        {tasks.length === 0 ? (
          <Empty title="Antrean kosong" hint="Tidak ada pengajuan yang menunggu keputusan Anda saat ini." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {tasks.map(({ step, app, actingFor }) => {
              const b = db.borrowers.find((x) => x.id === app.borrowerId)!;
              const sla = slaState(step);
              const sigs = db.approvalDecisions.filter((d) => d.stepId === step.id && d.decision === "APPROVE").length;
              return (
                <li key={step.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/applications/${app.id}?tab=approval`} className="text-[13.5px] font-semibold text-navy-900 hover:underline">{b.name}</Link>
                      <Badge tone="navy">{SEGMENT_LABEL[app.segment]}</Badge>
                      <span className="text-[11px] text-slate-400">{app.code}</span>
                      {actingFor ? <Badge tone="amber">atas nama {actingFor.name}</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-[12px] text-slate-500">
                      {step.title} · {fmtShort(app.requestedAmount)} · {sigs}/{step.requiredSignatures} tanda tangan · jatuh tempo {fmtDate(step.dueAt)}
                    </p>
                  </div>
                  <StatusBadge value={step.status} tone={sla.tone} label={sla.label} />
                  <Link href={`/applications/${app.id}?tab=approval`} className="btn-primary btn-sm">Tinjau</Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader title="Pengajuan milik saya" subtitle="Perlu tindakan dari Relationship Manager" />
        {mine.length === 0 ? (
          <Empty title="Tidak ada pengajuan aktif milik Anda" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {mine.map((a) => {
              const b = db.borrowers.find((x) => x.id === a.borrowerId)!;
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-slate-800">{b.name}</p>
                    <p className="text-[11.5px] text-slate-400">{a.code} · {fmtShort(a.requestedAmount)}</p>
                  </div>
                  <StatusBadge value={a.status} label={STATUS_LABEL[a.status]} />
                  <Link href={`/applications/${a.id}`} className="btn-secondary btn-sm">Buka</Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
