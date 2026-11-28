import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { fmtDate, fmtShort, daysUntil } from "@/lib/labels";
import { Card, CardHeader, Empty, Flash, PageHeader, Progress, Stat, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function LimitsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const limits = db.limits.slice().sort((a, b) => b.approvedAmount - a.approvedAmount);
  const total = limits.reduce((s, l) => s + l.approvedAmount, 0);
  const used = limits.reduce((s, l) => s + l.utilized, 0);
  const expiring = limits.filter((l) => l.status === "ACTIVE" && daysUntil(l.expiryDate) <= 90);

  return (
    <>
      <PageHeader title="Limit & fasilitas" subtitle="Limit kredit yang telah dibukukan dan siap dicairkan" />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total limit aktif" value={fmtShort(total)} sub={`${limits.length} fasilitas`} tone="navy" />
        <Stat label="Terealisasi" value={fmtShort(used)} sub={`${Math.round((used / (total || 1)) * 100)}% utilisasi`} tone="teal" />
        <Stat label="Tersedia" value={fmtShort(total - used)} sub="plafon belum terpakai" tone="emerald" />
        <Stat label="Jatuh tempo ≤ 90 hari" value={expiring.length} sub="perlu perpanjangan" tone={expiring.length ? "amber" : "navy"} />
      </div>

      <Card className="mb-5">
        <CardHeader title="Register limit" subtitle="Tersinkronisasi ke Loan Management System melalui referensi LMS" />
        {limits.length === 0 ? <Empty title="Belum ada limit" hint="Limit terbentuk setelah pengikatan legal selesai." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px]">
              <thead>
                <tr>
                  <th className="th">Fasilitas</th><th className="th">Nasabah</th><th className="th text-right">Plafon</th>
                  <th className="th text-right">Terpakai</th><th className="th">Utilisasi</th><th className="th">Efektif</th>
                  <th className="th">Jatuh tempo</th><th className="th">Status</th><th className="th">Ref LMS</th>
                </tr>
              </thead>
              <tbody>
                {limits.map((l) => {
                  const app = db.applications.find((a) => a.id === l.applicationId)!;
                  const b = db.borrowers.find((x) => x.id === app.borrowerId)!;
                  const d = daysUntil(l.expiryDate);
                  return (
                    <tr key={l.id} className="table-row">
                      <td className="td"><Link href={`/applications/${app.id}?tab=limit`} className="text-[12.5px] font-medium text-navy-800 hover:underline">{l.facilityName}</Link><p className="text-[10.5px] text-slate-400">{app.code}</p></td>
                      <td className="td text-[12px]">{b.name}</td>
                      <td className="td text-right">{fmtShort(l.approvedAmount)}</td>
                      <td className="td text-right">{fmtShort(l.utilized)}</td>
                      <td className="td min-w-[130px]">
                        <Progress value={l.utilized} max={l.approvedAmount} tone="teal" />
                        <span className="text-[10px] text-slate-400">{Math.round((l.utilized / l.approvedAmount) * 100)}%</span>
                      </td>
                      <td className="td text-[11.5px]">{fmtDate(l.effectiveFrom)}</td>
                      <td className="td text-[11.5px]"><span className={d <= 90 ? "font-medium text-amber-700" : ""}>{fmtDate(l.expiryDate)}</span></td>
                      <td className="td"><StatusBadge value={l.status} /></td>
                      <td className="td font-mono text-[10.5px] text-slate-500">{l.lmsRef ?? "pending"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Limit mendekati jatuh tempo" subtitle="≤ 90 hari — koordinasi perpanjangan dengan RM" />
          {expiring.length === 0 ? <Empty title="Tidak ada limit yang akan jatuh tempo" /> : (
            <ul className="divide-y divide-slate-100">
              {expiring.map((l) => (
                <li key={l.id} className="flex items-center justify-between px-5 py-3">
                  <div>
                    <p className="text-[12.5px] font-medium text-slate-800">{l.facilityName}</p>
                    <p className="text-[11px] text-slate-400">jatuh tempo {fmtDate(l.expiryDate)}</p>
                  </div>
                  <span className="text-[11.5px] font-semibold text-amber-700">{daysUntil(l.expiryDate)} hari</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Kebijakan pembentukan limit" />
          <ul className="space-y-2 px-5 py-4 text-[12px] leading-relaxed text-slate-600">
            <li className="flex gap-2"><span className="text-brass-600">1.</span> Limit hanya dibukukan setelah perjanjian kredit ditandatangani dan seluruh CP wajib terpenuhi.</li>
            <li className="flex gap-2"><span className="text-brass-600">2.</span> Pembukuan limit menghasilkan pesan idempotent ke LMS; acknowledgment menyimpan referensi limit LMS.</li>
            <li className="flex gap-2"><span className="text-brass-600">3.</span> Pencairan mengurangi plafon tersedia, bukan mengubah nilai limit.</li>
            <li className="flex gap-2"><span className="text-brass-600">4.</span> Perubahan limit (amandemen) memerlukan jalur persetujuan baru.</li>
          </ul>
        </Card>
      </div>
      <p className="mt-4 text-[11px] text-slate-400">Akses: {user.role} — pembukuan limit hanya oleh Operasional Kredit.</p>
    </>
  );
}
