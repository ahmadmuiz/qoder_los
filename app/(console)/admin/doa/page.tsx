import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { previewMatrix } from "@/lib/actions";
import { resolveApprovalMatrix } from "@/lib/workflow";
import { fmtShort, ROLE_LABEL, SEGMENT_LABEL } from "@/lib/labels";
import { Badge, Card, CardHeader, Flash, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function DoaPage({
  searchParams,
}: {
  searchParams: Promise<{ amount?: string; segment?: string; grade?: string; ok?: string; err?: string }>;
}) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const amount = Number(sp.amount || 0);
  const segment = (sp.segment as "CORPORATE" | "SOE" | "MUNICIPAL") || "CORPORATE";
  const grade = Number(sp.grade || 3);
  const result = amount > 0 ? resolveApprovalMatrix(db.doaRules, segment, amount, grade).flat() : null;

  return (
    <>
      <PageHeader title="Matriks kewenangan (DoA)" subtitle="Aturan jenjang persetujuan berdasarkan nominal, segmen, dan grade risiko" />
      <Flash ok={sp.ok} err={sp.err} />

      <Card className="mb-5">
        <CardHeader title="Aturan aktif" subtitle="Eskalasi otomatis: grade ≥ 7 menambah tanda tangan, municipal selalu memerlukan Kepatuhan" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead><tr><th className="th">Aturan</th><th className="th">Segmen</th><th className="th">Rentang nominal</th><th className="th">Jenjang persetujuan</th><th className="th">Kepatuhan</th></tr></thead>
            <tbody>
              {db.doaRules.map((r) => (
                <tr key={r.id} className="table-row align-top">
                  <td className="td"><p className="font-mono text-[11px] text-slate-500">{r.id}</p><p className="text-[11px] text-slate-400">{r.note}</p></td>
                  <td className="td"><Badge tone={r.segment === "MUNICIPAL" ? "amber" : "navy"}>{r.segment === "ALL" ? "Semua" : SEGMENT_LABEL[r.segment]}</Badge></td>
                  <td className="td text-[12px]">{fmtShort(r.amountFrom)} — {r.amountTo >= 1e13 ? "∞" : fmtShort(r.amountTo)}</td>
                  <td className="td">
                    <div className="flex flex-wrap items-center gap-1">
                      {r.steps.map((s, i) => (
                        <span key={i} className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[10.5px] text-slate-600">
                          {i + 1}. {s.title} <span className="text-slate-400">({s.signatures} ttd)</span>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="td">{r.requiresCompliance ? <Badge tone="amber">wajib</Badge> : <span className="text-[11px] text-slate-400">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card>
          <CardHeader title="Simulator matriks" subtitle="Hitung jalur persetujuan untuk skenario tertentu" />
          <form action={previewMatrix} className="card-pad space-y-3">
            <input type="hidden" name="returnTo" value="/admin/doa" />
            <label className="block"><span className="label">Nominal (Rp)</span><input name="amount" type="number" defaultValue={sp.amount ?? 750000000000} className="input" /></label>
            <label className="block"><span className="label">Segmen</span>
              <select name="segment" defaultValue={segment} className="input">
                {Object.entries(SEGMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="block"><span className="label">Grade risiko (1 terbaik – 10 terburuk)</span><input name="grade" type="number" min={1} max={10} defaultValue={grade} className="input" /></label>
            <button className="btn-primary w-full">Hitung jalur</button>
          </form>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader title="Hasil simulasi" subtitle={result ? `${SEGMENT_LABEL[segment]} · ${fmtShort(amount)} · grade ${grade}` : "Isi simulator untuk melihat jalur"} />
          {result ? (
            <div className="card-pad">
              <ol className="space-y-2">
                {result.map((s, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy-800 text-[10px] font-bold text-white">{i + 1}</span>
                    <div className="flex-1">
                      <p className="text-[12.5px] font-medium text-slate-800">{s.title}</p>
                      <p className="text-[10.5px] text-slate-400">{ROLE_LABEL[s.role]} · SLA {s.slaHours} jam</p>
                    </div>
                    <Badge tone="navy">{s.signatures} tanda tangan</Badge>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-[11px] text-slate-500">
                Total {result.reduce((a, s) => a + s.signatures, 0)} tanda tangan pada {result.length} tahap.
                {grade >= 7 ? " Eskalasi aktif: +1 tanda tangan Komite." : ""}
                {segment === "MUNICIPAL" ? " Clearance Kepatuhan wajib." : ""}
              </p>
            </div>
          ) : (
            <div className="card-pad text-[12px] text-slate-500">Jalur dihitung otomatis saat pengajuan diteruskan ke persetujuan.</div>
          )}
        </Card>
      </div>
      <p className="mt-4 text-[11px] text-slate-400">Akses: {user.role}. Perubahan aturan dilakukan melalui proses change management di luar aplikasi demo.</p>
    </>
  );
}
