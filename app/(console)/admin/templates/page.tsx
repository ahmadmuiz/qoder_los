import { readDB } from "@/lib/db";
import { SEGMENT_LABEL } from "@/lib/labels";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function TemplatesPage() {
  const db = readDB();
  return (
    <>
      <PageHeader title="Master dokumen" subtitle="Checklist dokumen per segmen; dipakai saat pengajuan dibuat" />
      <Card>
        <CardHeader title="Template checklist dokumen" subtitle={`${db.docTemplates.length} template`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead><tr><th className="th">Kode</th><th className="th">Dokumen</th><th className="th">Segmen</th><th className="th">Kategori</th><th className="th">Tahap</th><th className="th">Wajib</th><th className="th">Deskripsi</th></tr></thead>
            <tbody>
              {db.docTemplates.map((t) => (
                <tr key={t.id} className="table-row">
                  <td className="td font-mono text-[11px]">{t.code}</td>
                  <td className="td text-[12.5px] font-medium text-slate-800">{t.name}</td>
                  <td className="td"><Badge tone={t.segment === "MUNICIPAL" ? "amber" : t.segment === "SOE" ? "teal" : "navy"}>{t.segment === "ALL" ? "Semua" : SEGMENT_LABEL[t.segment]}</Badge></td>
                  <td className="td text-[11.5px]">{t.category}</td>
                  <td className="td text-[11.5px]">{t.stage}</td>
                  <td className="td">{t.mandatory ? <Badge tone="rose">wajib</Badge> : <Badge tone="slate">opsional</Badge>}</td>
                  <td className="td text-[11.5px] text-slate-500">{t.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
