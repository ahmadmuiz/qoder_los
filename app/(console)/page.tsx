import Link from "next/link";
import { getCurrentUser, visibleApplications } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { myTasks, portfolioSummary, slaState } from "@/lib/queries";
import { PIPELINE_LABEL, STATUS_LABEL, SEGMENT_LABEL, fmtShort, fmtDate, relativeTime, fmtNum, fmtPct } from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, Flash, PageHeader, Progress, Stat, StatusBadge } from "@/components/ui";
import type { PipelineStage } from "@/lib/types";

export const dynamic = "force-dynamic";

const OPEN_STAGES: PipelineStage[] = ["PROSPECT", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON"];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const apps = visibleApplications(db, user);
  const s = portfolioSummary(db, apps);
  const tasks = myTasks(db, user);

  const funnel = OPEN_STAGES.map((st) => {
    const list = db.opportunities.filter((o) => o.stage === st);
    return { stage: st, count: list.length, value: list.reduce((a, o) => a + o.expectedAmount, 0) };
  });
  const maxFunnel = Math.max(...funnel.map((f) => f.value), 1);

  const byStatus = Object.keys(STATUS_LABEL)
    .map((k) => ({ status: k as keyof typeof STATUS_LABEL, count: apps.filter((a) => a.status === k).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  const segmentMix = (["CORPORATE", "SOE", "MUNICIPAL"] as const).map((seg) => {
    const list = apps.filter((a) => a.segment === seg && !["REJECTED", "CANCELLED"].includes(a.status));
    return { seg, count: list.length, value: list.reduce((a, x) => a + x.requestedAmount, 0) };
  });
  const mixTotal = segmentMix.reduce((a, x) => a + x.value, 0) || 1;

  const slaWatch = db.approvalSteps
    .filter((st) => st.status === "PENDING")
    .map((st) => ({ st, app: db.applications.find((a) => a.id === st.applicationId) }))
    .filter((x) => x.app)
    .map((x) => ({ ...x, sla: slaState(x.st) }))
    .filter((x) => x.sla.days <= 3)
    .sort((a, b) => a.sla.days - b.sla.days);

  const recent = db.audits.slice(0, 7);

  return (
    <>
      <PageHeader title={`Selamat pagi, ${user.name.split(" ")[0]}`} subtitle={`${user.title} · ${user.unit} — ringkasan origination per ${fmtDate(new Date().toISOString())}`}>
        {user.role === "RM" ? <Link href="/pipeline" className="btn-primary">+ Prospek Baru</Link> : null}
        {user.role === "ANALYST" ? <Link href="/applications?status=SUBMITTED" className="btn-primary">Review Masuk</Link> : null}
        {tasks.length > 0 ? <Link href="/tasks" className="btn-secondary">{tasks.length} tugas persetujuan</Link> : null}
      </PageHeader>
      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Pipeline terbuka" value={fmtShort(s.pipelineValue)} sub={`${s.pipelineCount} prospek aktif`} tone="navy" />
        <Stat label="Dalam persetujuan" value={fmtShort(s.inApprovalValue)} sub={`${s.inApprovalCount} pengajuan berjalan`} tone="violet" />
        <Stat label="Disetujui (kumulatif)" value={fmtShort(s.approvedValue)} sub={`${s.approvedCount} pengajuan lolos approve`} tone="emerald" />
        <Stat label="Realisasi pencairan" value={fmtShort(s.disbursedValue)} sub={`${s.disbursedCount} instruksi acknowledged LMS`} tone="teal" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Tugas persetujuan saya" subtitle="Berdasarkan peran dan delegasi yang aktif" action={<Link href="/tasks" className="text-xs font-medium text-navy-700 hover:underline">Semua tugas →</Link>} />
          {tasks.length === 0 ? (
            <Empty title="Tidak ada tugas menunggu" hint="Tugas akan muncul di sini ketika pengajuan mencapai tahap wewenang Anda." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {tasks.map(({ step, app, actingFor }) => {
                const borrower = db.borrowers.find((b) => b.id === app.borrowerId)!;
                const sla = slaState(step);
                return (
                  <li key={step.id}>
                    <Link href={`/applications/${app.id}?tab=approval`} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50/60">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold text-navy-950">{borrower.name}</span>
                          <Badge tone="navy">{SEGMENT_LABEL[app.segment]}</Badge>
                          <span className="text-[11px] text-slate-400">{app.code}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {step.title} · {fmtShort(app.requestedAmount)}
                          {actingFor ? ` · atas nama ${actingFor.name}` : ""}
                        </p>
                      </div>
                      <StatusBadge value={step.status} tone={sla.tone} label={sla.label} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Perhatian SLA" subtitle="Tahap persetujuan jatuh tempo ≤ 3 hari" />
          {slaWatch.length === 0 ? (
            <Empty title="Semua tahap dalam SLA" hint="Tidak ada tahap yang mendekati batas waktu." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {slaWatch.slice(0, 6).map(({ st, app, sla }) => (
                <li key={st.id} className="px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <Link href={`/applications/${app!.id}?tab=approval`} className="text-[12.5px] font-medium text-slate-800 hover:text-navy-800">
                      {app!.code}
                    </Link>
                    <Badge tone={sla.tone}>{sla.label}</Badge>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">{st.title} · {st.role}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Corong pipeline" subtitle="Nilai ekspektasi per tahap (semua unit)" action={<Link href="/pipeline" className="text-xs font-medium text-navy-700 hover:underline">Buka pipeline →</Link>} />
          <div className="space-y-3.5 px-5 py-5">
            {funnel.map((f) => (
              <div key={f.stage}>
                <div className="mb-1.5 flex items-baseline justify-between text-xs">
                  <span className="font-medium text-slate-600">{PIPELINE_LABEL[f.stage]}</span>
                  <span className="text-slate-500">{f.count} prospek · <span className="font-semibold text-navy-900">{fmtShort(f.value)}</span></span>
                </div>
                <Progress value={f.value} max={maxFunnel} tone={f.stage === "WON" ? "emerald" : "navy"} className="h-2" />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Pengajuan per status" subtitle={`${apps.length} pengajuan dalam cakupan Anda`} />
          <div className="px-5 py-4">
            <ul className="space-y-2">
              {byStatus.map((x) => (
                <li key={x.status} className="flex items-center justify-between gap-2">
                  <Link href={`/applications?status=${x.status}`} className="flex-1 text-[12.5px] text-slate-600 hover:text-navy-800">
                    <StatusBadge value={x.status} label={STATUS_LABEL[x.status]} />
                  </Link>
                  <span className="text-xs font-semibold text-slate-700">{x.count}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader title="Komposisi segmen" subtitle="Berdasarkan nilai pengajuan aktif" />
          <div className="px-5 py-4">
            {segmentMix.map((x) => (
              <div key={x.seg} className="mb-3.5 last:mb-0">
                <div className="mb-1 flex items-baseline justify-between text-xs">
                  <span className="font-medium text-slate-600">{SEGMENT_LABEL[x.seg]}</span>
                  <span className="text-slate-500">{x.count} · {fmtShort(x.value)}</span>
                </div>
                <Progress value={x.value} max={mixTotal} tone={x.seg === "MUNICIPAL" ? "amber" : x.seg === "SOE" ? "teal" : "navy"} />
                <p className="mt-1 text-[10.5px] text-slate-400">{fmtPct(x.value / mixTotal)} dari portofolio pengajuan</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Aktivitas terbaru" subtitle="Jejak audit lintas modul" action={<Link href="/admin/audit" className="text-xs font-medium text-navy-700 hover:underline">Audit trail →</Link>} />
          <ul className="divide-y divide-slate-100">
            {recent.map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-5 py-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brass-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] text-slate-700">{a.summary}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{a.actorName} · {a.action} · {relativeTime(a.at)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <p className="mt-6 text-[11px] text-slate-400">
        Angka portofolio dihitung dari {fmtNum(db.applications.length, 0)} pengajuan dan {db.opportunities.length} prospek pada dataset demonstrasi.
      </p>
    </>
  );
}
