import Link from "next/link";
import { getCurrentUser, visibleApplications } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { PRODUCT_LABEL, SEGMENT_LABEL, STATUS_LABEL, fmtShort, fmtDate, relativeTime } from "@/lib/labels";
import { Badge, Card, Empty, Flash, PageHeader, Progress, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function ApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; segment?: string; ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const q = (sp.q ?? "").toLowerCase();

  let apps = visibleApplications(db, user);
  if (sp.status) apps = apps.filter((a) => a.status === sp.status);
  if (sp.segment) apps = apps.filter((a) => a.segment === sp.segment);
  if (q) {
    apps = apps.filter((a) => {
      const b = db.borrowers.find((x) => x.id === a.borrowerId);
      return a.code.toLowerCase().includes(q) || a.purpose.toLowerCase().includes(q) || (b?.name ?? "").toLowerCase().includes(q);
    });
  }
  apps.sort((x, y) => new Date(y.updatedAt).getTime() - new Date(x.updatedAt).getTime());

  const totalValue = apps.reduce((s, a) => s + a.requestedAmount, 0);

  return (
    <>
      <PageHeader title="Pengajuan kredit" subtitle={`${apps.length} pengajuan · total ${fmtShort(totalValue)}`}>
        {user.role === "RM" ? <Link href="/pipeline" className="btn-primary">Dari pipeline</Link> : null}
      </PageHeader>
      <Flash ok={sp.ok} err={sp.err} />

      <Card className="mb-4">
        <form className="flex flex-wrap items-end gap-3 px-5 py-4">
          <div className="min-w-[220px] flex-1">
            <label className="label">Pencarian</label>
            <input name="q" defaultValue={sp.q} className="input" placeholder="Kode pengajuan, nama nasabah, tujuan…" />
          </div>
          <div>
            <label className="label">Status</label>
            <select name="status" defaultValue={sp.status ?? ""} className="input min-w-[170px]">
              <option value="">Semua status</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Segmen</label>
            <select name="segment" defaultValue={sp.segment ?? ""} className="input min-w-[160px]">
              <option value="">Semua segmen</option>
              {Object.entries(SEGMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <button className="btn-secondary">Terapkan</button>
          <Link href="/applications" className="btn-ghost">Reset</Link>
        </form>
      </Card>

      <Card>
        {apps.length === 0 ? (
          <Empty title="Tidak ada pengajuan yang cocok" hint="Ubah filter atau mulai pengajuan baru dari pipeline." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr>
                  <th className="th">Pengajuan</th>
                  <th className="th">Nasabah</th>
                  <th className="th">Fasilitas</th>
                  <th className="th text-right">Nilai</th>
                  <th className="th">Status</th>
                  <th className="th">Progres</th>
                  <th className="th">Pemilik / Analis</th>
                  <th className="th">Diperbarui</th>
                </tr>
              </thead>
              <tbody>
                {apps.map((a) => {
                  const b = db.borrowers.find((x) => x.id === a.borrowerId)!;
                  const owner = db.users.find((u) => u.id === a.ownerId);
                  const analyst = db.users.find((u) => u.id === a.analystId);
                  const steps = db.approvalSteps.filter((s) => s.applicationId === a.id && s.cycle === a.cycle);
                  const done = steps.filter((s) => s.status === "APPROVED").length;
                  const activeStep = steps.find((s) => s.status === "PENDING");
                  return (
                    <tr key={a.id} className="table-row cursor-pointer">
                      <td className="td">
                        <Link href={`/applications/${a.id}`} className="font-semibold text-navy-900 hover:underline">{a.code}</Link>
                        <p className="text-[11px] text-slate-400">{fmtDate(a.createdAt)}</p>
                      </td>
                      <td className="td">
                        <p className="font-medium text-slate-800">{b.name}</p>
                        <div className="mt-1 flex gap-1.5"><Badge tone="navy">{SEGMENT_LABEL[a.segment]}</Badge><span className="text-[11px] text-slate-400">{b.city}</span></div>
                      </td>
                      <td className="td text-[12.5px]">{PRODUCT_LABEL[a.product]}<p className="text-[11px] text-slate-400">{a.tenorMonths} bulan</p></td>
                      <td className="td text-right font-semibold text-navy-900">{fmtShort(a.requestedAmount)}</td>
                      <td className="td"><StatusBadge value={a.status} label={STATUS_LABEL[a.status]} /></td>
                      <td className="td min-w-[130px]">
                        {steps.length > 0 ? (
                          <>
                            <Progress value={done} max={steps.length} tone={a.status === "APPROVED" ? "emerald" : "violet"} />
                            <p className="mt-1 text-[10.5px] text-slate-400">{activeStep ? activeStep.title : `${done}/${steps.length} tahap`}</p>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                      <td className="td text-[11.5px]">
                        <p className="text-slate-700">{owner?.name}</p>
                        <p className="text-slate-400">{analyst ? analyst.name : "belum ditugaskan"}</p>
                      </td>
                      <td className="td text-[11.5px] text-slate-500">{relativeTime(a.updatedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
