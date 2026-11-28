import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { fmtDate, fmtShort, STATUS_LABEL } from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, Flash, PageHeader, Progress, Stat, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function LegalPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();

  const pipeline = db.applications.filter((a) => ["APPROVED", "LEGAL_BINDING", "LIMIT_ESTABLISHED"].includes(a.status));
  const bindings = db.legalBindings;
  const openCPs = db.conditions.filter((c) => c.type === "CP" && c.mandatory && c.status === "OPEN").length;

  return (
    <>
      <PageHeader title="Legal & conditions precedent" subtitle="Pengikatan dokumen kredit dan pemenuhan syarat sebelum limit" />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Stat label="Pengikatan berjalan" value={pipeline.filter((a) => a.status === "LEGAL_BINDING").length} sub="pengajuan pada tahap legal" tone="teal" />
        <Stat label="Perjanjian ditandatangani" value={bindings.filter((b) => ["SIGNED", "REGISTERED"].includes(b.status)).length} sub={`dari ${bindings.length} dokumen`} tone="emerald" />
        <Stat label="CP wajib terbuka" value={openCPs} sub="menghalangi pembentukan limit" tone={openCPs ? "amber" : "emerald"} />
      </div>

      <Card className="mb-5">
        <CardHeader title="Antrean pengikatan" subtitle="Pengajuan disetujui yang menuju pembentukan limit" />
        {pipeline.length === 0 ? <Empty title="Tidak ada pengajuan pada tahap legal" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead><tr><th className="th">Pengajuan</th><th className="th">Nasabah</th><th className="th text-right">Nilai</th><th className="th">Status</th><th className="th">Dokumen legal</th><th className="th">CP</th><th className="th"></th></tr></thead>
              <tbody>
                {pipeline.map((a) => {
                  const b = db.borrowers.find((x) => x.id === a.borrowerId)!;
                  const lb = bindings.find((l) => l.applicationId === a.id);
                  const cps = db.conditions.filter((c) => c.applicationId === a.id && c.type === "CP");
                  const done = cps.filter((c) => c.status !== "OPEN").length;
                  return (
                    <tr key={a.id} className="table-row">
                      <td className="td font-mono text-[11.5px]">{a.code}</td>
                      <td className="td font-medium text-slate-800">{b.name}</td>
                      <td className="td text-right">{fmtShort(a.requestedAmount)}</td>
                      <td className="td"><StatusBadge value={a.status} label={STATUS_LABEL[a.status]} /></td>
                      <td className="td">{lb ? <StatusBadge value={lb.status} /> : <span className="text-[11px] text-slate-400">belum dimulai</span>}</td>
                      <td className="td min-w-[110px]">
                        <Progress value={done} max={cps.length || 1} tone={done === cps.length ? "emerald" : "amber"} />
                        <span className="text-[10px] text-slate-400">{done}/{cps.length} terpenuhi</span>
                      </td>
                      <td className="td"><Link href={`/applications/${a.id}?tab=legal`} className="btn-secondary btn-sm">Kelola</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Register dokumen pengikatan" subtitle="Seluruh perjanjian kredit yang tercatat" />
        {bindings.length === 0 ? <Empty title="Belum ada dokumen" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead><tr><th className="th">Pengajuan</th><th className="th">Jenis perjanjian</th><th className="th">No. akta</th><th className="th">Notaris</th><th className="th">Tanda tangan</th><th className="th">Materai</th><th className="th">Status</th></tr></thead>
              <tbody>
                {bindings.map((l) => {
                  const app = db.applications.find((a) => a.id === l.applicationId)!;
                  return (
                    <tr key={l.id} className="table-row">
                      <td className="td"><Link href={`/applications/${app.id}?tab=legal`} className="font-mono text-[11.5px] text-navy-700 hover:underline">{app.code}</Link></td>
                      <td className="td text-[12px]">{l.agreementType}</td>
                      <td className="td text-[12px]">{l.docNo ?? "—"}</td>
                      <td className="td text-[12px]">{l.notary ?? "—"}</td>
                      <td className="td text-[12px]">{fmtDate(l.signingDate)}</td>
                      <td className="td">{l.stampDuty ? <Badge tone="emerald">ya</Badge> : <Badge tone="slate">belum</Badge>}</td>
                      <td className="td"><StatusBadge value={l.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-4 text-[11px] text-slate-400">Akses: {user.role} — pengelolaan dokumen hanya untuk Legal &amp; Dokumentasi.</p>
    </>
  );
}
