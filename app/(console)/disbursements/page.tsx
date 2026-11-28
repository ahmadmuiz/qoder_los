import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { checkDisbursement, approveDisbursement, rejectDisbursement } from "@/lib/actions";
import { fmtDate, fmtShort } from "@/lib/labels";
import { Card, CardHeader, Empty, Flash, PageHeader, Stat, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function DisbursementsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string; status?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const isOps = ["OPS", "ADMIN"].includes(user.role);
  const isApprover = ["OPS", "CREDIT_HEAD", "ADMIN"].includes(user.role);

  let rows = db.disbursements.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  if (sp.status) rows = rows.filter((d) => d.status === sp.status);

  const pending = db.disbursements.filter((d) => ["REQUESTED", "CHECKED", "APPROVED", "SENT"].includes(d.status));
  const settled = db.disbursements.filter((d) => d.status === "ACKNOWLEDGED");
  const failed = db.disbursements.filter((d) => d.status === "FAILED");

  return (
    <>
      <PageHeader title="Pencairan kredit" subtitle="Maker–checker: pengajuan RM → verifikasi & persetujuan Operasional → instruksi LMS" />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Instruksi berjalan" value={pending.length} sub={fmtShort(pending.reduce((s, d) => s + d.amount, 0))} tone="amber" />
        <Stat label="Realisasi (acknowledged)" value={settled.length} sub={fmtShort(settled.reduce((s, d) => s + d.amount, 0))} tone="emerald" />
        <Stat label="Gagal terkirim" value={failed.length} sub="perlu retry di antrian LMS" tone={failed.length ? "rose" : "navy"} />
        <Stat label="Menunggu saya" value={rows.filter((d) => (isOps && d.status === "REQUESTED") || (isApprover && d.status === "CHECKED")).length} sub="sesuai peran aktif" tone="violet" />
      </div>

      <Card>
        <CardHeader title="Daftar instruksi pencairan" subtitle={`${rows.length} instruksi`} action={
          <div className="flex gap-1 text-[11px]">
            {["", "REQUESTED", "CHECKED", "ACKNOWLEDGED", "FAILED"].map((s) => (
              <Link key={s} href={s ? `/disbursements?status=${s}` : "/disbursements"} className={`rounded-md px-2 py-1 ${sp.status === s || (!sp.status && !s) ? "bg-navy-800 text-white" : "bg-slate-100 text-slate-600"}`}>
                {s || "Semua"}
              </Link>
            ))}
          </div>
        } />
        {rows.length === 0 ? <Empty title="Tidak ada instruksi" hint="Pencairan diajukan oleh RM dari workspace pengajuan." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1020px]">
              <thead>
                <tr><th className="th">Referensi</th><th className="th">Nasabah</th><th className="th text-right">Nominal</th><th className="th">Penerima</th><th className="th">Value date</th><th className="th">Status</th><th className="th">Maker / Checker</th><th className="th">LMS</th><th className="th">Aksi</th></tr>
              </thead>
              <tbody>
                {rows.map((d) => {
                  const app = db.applications.find((a) => a.id === d.applicationId);
                  const b = app ? db.borrowers.find((x) => x.id === app.borrowerId) : undefined;
                  const maker = db.users.find((u) => u.id === d.requestedBy);
                  const checker = db.users.find((u) => u.id === d.checkedBy);
                  return (
                    <tr key={d.id} className="table-row">
                      <td className="td font-mono text-[11.5px]">{d.reference}</td>
                      <td className="td text-[12px]">{b?.name}<p className="text-[10.5px] text-slate-400">{app?.code}</p></td>
                      <td className="td text-right font-semibold">{fmtShort(d.amount)}</td>
                      <td className="td text-[11.5px]">{d.beneficiaryName}<p className="text-[10.5px] text-slate-400">{d.beneficiaryBank}</p></td>
                      <td className="td text-[11.5px]">{fmtDate(d.valueDate)}</td>
                      <td className="td"><StatusBadge value={d.status} /></td>
                      <td className="td text-[11px]">{maker?.name.split(" ")[0]}{checker ? ` / ${checker.name.split(" ")[0]}` : ""}</td>
                      <td className="td font-mono text-[10px] text-slate-500">
                        {d.lmsTxnId ?? "—"}
                        {d.lmsScheduleUrl ? <a href={d.lmsScheduleUrl} target="_blank" rel="noreferrer" className="ml-1 text-navy-700 underline">jadwal</a> : null}
                      </td>
                      <td className="td">
                        <div className="flex flex-wrap gap-1">
                          {isOps && d.status === "REQUESTED" ? (
                            <form action={checkDisbursement}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="returnTo" value="/disbursements" /><button className="btn-secondary btn-sm">Verifikasi</button></form>
                          ) : null}
                          {isApprover && d.status === "CHECKED" ? (
                            <form action={approveDisbursement}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="returnTo" value="/disbursements" /><button className="btn-primary btn-sm">Setujui</button></form>
                          ) : null}
                          {isApprover && ["REQUESTED", "CHECKED"].includes(d.status) ? (
                            <form action={rejectDisbursement} className="flex gap-1">
                              <input type="hidden" name="id" value={d.id} /><input type="hidden" name="returnTo" value="/disbursements" />
                              <input name="reason" placeholder="alasan" className="w-24 rounded border border-slate-200 px-1.5 text-[10px]" />
                              <button className="btn-danger btn-sm">Tolak</button>
                            </form>
                          ) : null}
                          {d.status === "ACKNOWLEDGED" && d.lmsTxnId ? <span className="text-[10px] text-emerald-600">terkirim</span> : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-4 text-[11px] text-slate-400">
        Akses: {user.role}. Tidak ada pencairan yang dikirim ke LMS tanpa persetujuan; pengiriman dan acknowledgment diproses melalui modul Interface LMS.
      </p>
    </>
  );
}
