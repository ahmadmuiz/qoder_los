import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { toggleUser } from "@/lib/actions";
import { ROLE_LABEL, SEGMENT_LABEL, fmtShort } from "@/lib/labels";
import { Badge, Card, CardHeader, Flash, PageHeader, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const canManage = user.role === "ADMIN";

  return (
    <>
      <PageHeader title="Pengguna & peran" subtitle="Kontrol akses berbasis peran (RBAC) dan batas kewenangan pejabat" />
      <Flash ok={sp.ok} err={sp.err} />

      <Card>
        <CardHeader title="Direktori pengguna" subtitle={`${db.users.filter((u) => u.active).length} aktif dari ${db.users.length} akun`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead><tr><th className="th">Nama</th><th className="th">Peran</th><th className="th">Unit</th><th className="th">Segmen</th><th className="th text-right">Limit kewenangan</th><th className="th">Status</th><th className="th"></th></tr></thead>
            <tbody>
              {db.users.map((u) => (
                <tr key={u.id} className="table-row">
                  <td className="td">
                    <p className="font-medium text-slate-800">{u.name}</p>
                    <p className="text-[11px] text-slate-400">{u.email}</p>
                  </td>
                  <td className="td"><Badge tone="navy">{ROLE_LABEL[u.role]}</Badge><p className="mt-1 text-[10.5px] text-slate-400">{u.title}</p></td>
                  <td className="td text-[12px]">{u.unit}</td>
                  <td className="td text-[10.5px] text-slate-500">{u.segments.map((s) => SEGMENT_LABEL[s]).join(", ")}</td>
                  <td className="td text-right text-[12px]">{u.approvalLimit ? fmtShort(u.approvalLimit) : "—"}</td>
                  <td className="td"><StatusBadge value={u.active ? "ACTIVE" : "SUSPENDED"} label={u.active ? "Aktif" : "Nonaktif"} /></td>
                  <td className="td">
                    {canManage && u.id !== user.id ? (
                      <form action={toggleUser}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="returnTo" value="/admin/users" />
                        <button className="btn-secondary btn-sm">{u.active ? "Nonaktifkan" : "Aktifkan"}</button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="mt-4 text-[11px] text-slate-400">Peran: RM, Analis Kredit, Kepala Kredit, Komite Kredit, Legal, Operasional, Kepatuhan, Admin, Audit. Audit bersifat read-only.</p>
    </>
  );
}
