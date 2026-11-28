import { readDB } from "@/lib/db";
import { fmtDateTime } from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const db = readDB();
  const q = (sp.q ?? "").toLowerCase();
  const rows = db.audits.filter((a) => !q || a.summary.toLowerCase().includes(q) || a.actorName.toLowerCase().includes(q) || a.action.toLowerCase().includes(q));

  return (
    <>
      <PageHeader title="Audit trail" subtitle="Catatan peristiwa yang tidak dapat diubah untuk seluruh modul" />
      <Card>
        <CardHeader
          title="Log peristiwa"
          subtitle={`${rows.length} entri`}
          action={
            <form className="flex items-center gap-2">
              <input name="q" defaultValue={sp.q} placeholder="Cari aksi, aktor, ringkasan…" className="input w-56 py-1.5 text-[12px]" />
              <button className="btn-secondary btn-sm">Cari</button>
            </form>
          }
        />
        {rows.length === 0 ? <Empty title="Tidak ada entri" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead><tr><th className="th">Waktu</th><th className="th">Aktor</th><th className="th">Aksi</th><th className="th">Entitas</th><th className="th">Ringkasan</th></tr></thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="table-row">
                    <td className="td whitespace-nowrap text-[11.5px] text-slate-500">{fmtDateTime(a.at)}</td>
                    <td className="td text-[12px]">{a.actorName}</td>
                    <td className="td"><Badge tone="navy">{a.action}</Badge></td>
                    <td className="td font-mono text-[10.5px] text-slate-400">{a.entity}</td>
                    <td className="td text-[12px]">{a.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-4 text-[11px] text-slate-400">
        Audit menyimpan aktor, waktu, aksi, dan entitas. Pada produksi, entri dikirim append-only ke SIEM/WORM storage (lihat TRD).
      </p>
    </>
  );
}
