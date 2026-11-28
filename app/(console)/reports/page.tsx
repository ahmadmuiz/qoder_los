import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { fmtNum, fmtShort, PRODUCT_LABEL, SEGMENT_LABEL, STATUS_LABEL } from "@/lib/labels";
import { Card, CardHeader, PageHeader, Progress, Stat } from "@/components/ui";

export const dynamic = "force-dynamic";

function pct(n: number, d: number) {
  return d === 0 ? "—" : `${Math.round((n / d) * 100)}%`;
}

export default async function ReportsPage() {
  const user = (await getCurrentUser())!;
  const db = readDB();
  const apps = db.applications;

  const segments = (["CORPORATE", "SOE", "MUNICIPAL"] as const).map((seg) => {
    const list = apps.filter((a) => a.segment === seg);
    const approved = list.filter((a) => ["APPROVED", "LEGAL_BINDING", "LIMIT_ESTABLISHED", "CLOSED"].includes(a.status));
    return {
      seg, count: list.length, value: list.reduce((s, a) => s + a.requestedAmount, 0),
      approvedValue: approved.reduce((s, a) => s + a.requestedAmount, 0), approvedCount: approved.length,
    };
  });
  const totalValue = segments.reduce((s, x) => s + x.value, 0) || 1;

  const products = Object.keys(PRODUCT_LABEL).map((p) => {
    const list = apps.filter((a) => a.product === p);
    return { p, count: list.length, value: list.reduce((s, a) => s + a.requestedAmount, 0) };
  }).filter((x) => x.count > 0).sort((a, b) => b.value - a.value);
  const maxProduct = Math.max(...products.map((p) => p.value), 1);

  const approved = apps.filter((a) => a.decidedAt && a.submittedAt && a.status !== "REJECTED");
  const avgCycle = approved.length
    ? approved.reduce((s, a) => s + (new Date(a.decidedAt!).getTime() - new Date(a.submittedAt!).getTime()) / 86400000, 0) / approved.length
    : 0;

  const decidedSteps = db.approvalSteps.filter((s) => s.completedAt && s.status === "APPROVED");
  const withinSla = decidedSteps.filter((s) => new Date(s.completedAt!).getTime() <= new Date(s.dueAt).getTime()).length;
  const slaPct = decidedSteps.length ? Math.round((withinSla / decidedSteps.length) * 100) : 0;

  const byStatus = Object.keys(STATUS_LABEL).map((k) => ({
    status: k, count: apps.filter((a) => a.status === k).length,
    value: apps.filter((a) => a.status === k).reduce((s, a) => s + a.requestedAmount, 0),
  })).filter((x) => x.count > 0);

  const limits = db.limits;
  const totalLimit = limits.reduce((s, l) => s + l.approvedAmount, 0);
  const usedLimit = limits.reduce((s, l) => s + l.utilized, 0);

  return (
    <>
      <PageHeader title="Laporan portofolio & proses" subtitle="Indikator origination — volume, konversi, siklus persetujuan, dan kepatuhan SLA" />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Volume pengajuan" value={fmtShort(totalValue)} sub={`${apps.length} pengajuan`} tone="navy" />
        <Stat label="Rata-rata siklus persetujuan" value={`${fmtNum(avgCycle, 1)} hari`} sub="dari pengajuan hingga keputusan" tone="violet" />
        <Stat label="Kepatuhan SLA tahap" value={`${slaPct}%`} sub={`${withinSla}/${decidedSteps.length} tahap tepat waktu`} tone={slaPct >= 80 ? "emerald" : "amber"} />
        <Stat label="Utilisasi limit" value={pct(usedLimit, totalLimit)} sub={`${fmtShort(usedLimit)} dari ${fmtShort(totalLimit)}`} tone="teal" />
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader title="Volume per segmen" subtitle="Nilai pengajuan dan yang lolos persetujuan" />
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">Segmen</th><th className="th text-right">Pengajuan</th><th className="th text-right">Nilai</th><th className="th text-right">Disetujui</th><th className="th">Porsi</th></tr></thead>
              <tbody>
                {segments.map((x) => (
                  <tr key={x.seg} className="table-row">
                    <td className="td font-medium">{SEGMENT_LABEL[x.seg]}</td>
                    <td className="td text-right">{x.count}</td>
                    <td className="td text-right">{fmtShort(x.value)}</td>
                    <td className="td text-right">{x.approvedCount} · {fmtShort(x.approvedValue)}</td>
                    <td className="td min-w-[110px]"><Progress value={x.value} max={totalValue} /><span className="text-[10px] text-slate-400">{pct(x.value, totalValue)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Volume per produk" />
          <div className="space-y-3 px-5 py-4">
            {products.map((x) => (
              <div key={x.p}>
                <div className="mb-1 flex justify-between text-[11.5px]">
                  <span className="text-slate-600">{PRODUCT_LABEL[x.p as keyof typeof PRODUCT_LABEL]}</span>
                  <span className="text-slate-500">{x.count} · {fmtShort(x.value)}</span>
                </div>
                <Progress value={x.value} max={maxProduct} tone="navy" />
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader title="Sebaran status" subtitle="Posisi seluruh pengajuan saat ini" />
          <ul className="divide-y divide-slate-100">
            {byStatus.map((x) => (
              <li key={x.status} className="flex items-center justify-between px-5 py-2.5">
                <span className="text-[12px] text-slate-600">{STATUS_LABEL[x.status as keyof typeof STATUS_LABEL]}</span>
                <span className="text-[12px] text-slate-500">{x.count} · {fmtShort(x.value)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Konversi proses" subtitle="Dari prospek sampai pencairan" />
          <div className="space-y-3 px-5 py-4">
            {[
              ["Prospek aktif", db.opportunities.filter((o) => !["WON", "LOST"].includes(o.stage)).length, db.opportunities.filter((o) => !["WON", "LOST"].includes(o.stage)).reduce((s, o) => s + o.expectedAmount, 0)],
              ["Pengajuan dibuat", apps.length, apps.reduce((s, a) => s + a.requestedAmount, 0)],
              ["Lolos persetujuan", apps.filter((a) => ["APPROVED", "LEGAL_BINDING", "LIMIT_ESTABLISHED", "CLOSED"].includes(a.status)).length, apps.filter((a) => ["APPROVED", "LEGAL_BINDING", "LIMIT_ESTABLISHED", "CLOSED"].includes(a.status)).reduce((s, a) => s + a.requestedAmount, 0)],
              ["Limit terbentuk", limits.length, limits.reduce((s, l) => s + l.approvedAmount, 0)],
              ["Sudah dicairkan", db.disbursements.filter((d) => d.status === "ACKNOWLEDGED").length, db.disbursements.filter((d) => d.status === "ACKNOWLEDGED").reduce((s, d) => s + d.amount, 0)],
            ].map(([label, count, value]) => (
              <div key={label as string} className="flex items-center justify-between">
                <span className="text-[12px] text-slate-600">{label as string}</span>
                <span className="text-[12px] text-slate-500">{count as number} · {fmtShort(value as number)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <p className="mt-5 text-[11px] text-slate-400">
        Laporan dihitung langsung dari data operasional ({user.unit}). Untuk kebutuhan regulator, ekspor dilakukan melalui modul pelaporan terpisah (lihat BRD).
      </p>
    </>
  );
}
