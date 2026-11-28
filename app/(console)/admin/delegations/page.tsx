import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { createDelegation, revokeDelegation } from "@/lib/actions";
import { fmtDate, fmtShort, ROLE_LABEL } from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, Field, Flash, PageHeader, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function DelegationsPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const canManage = ["ADMIN", "CREDIT_HEAD"].includes(user.role);
  const now = Date.now();
  const rows = db.delegations.slice().sort((a, b) => new Date(b.from).getTime() - new Date(a.from).getTime());
  const today = new Date();
  const nextWeek = new Date(Date.now() + 7 * 86400000);

  return (
    <>
      <PageHeader title="Delegasi wewenang" subtitle="Pengalihan kewenangan persetujuan/limit kepada pejabat pengganti" />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Register delegasi" subtitle="Berlaku otomatis pada rentang tanggal dan batas nominal" />
          {rows.length === 0 ? <Empty title="Belum ada delegasi" /> : (
            <ul className="divide-y divide-slate-100">
              {rows.map((d) => {
                const delegator = db.users.find((u) => u.id === d.delegatorId);
                const delegate = db.users.find((u) => u.id === d.delegateId);
                const active = d.active && new Date(d.from).getTime() <= now && new Date(d.to).getTime() >= now;
                return (
                  <li key={d.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-navy-900">{delegator?.name}</p>
                      <span className="text-slate-400">→</span>
                      <p className="text-[13px] font-semibold text-navy-900">{delegate?.name}</p>
                      <StatusBadge value={active ? "ACTIVE" : d.active ? "EXPIRED" : "CANCELLED"} label={active ? "Berlaku" : d.active ? "Di luar periode" : "Dicabut"} />
                      <Badge tone="navy">{d.scope}</Badge>
                      <span className="ml-auto text-[11px] text-slate-400">{fmtShort(d.maxAmount)}</span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-slate-500">{fmtDate(d.from)} — {fmtDate(d.to)} · {ROLE_LABEL[delegator?.role ?? "ADMIN"]}</p>
                    <p className="mt-1 text-[11.5px] text-slate-600">{d.reason}</p>
                    {canManage && d.active ? (
                      <form action={revokeDelegation} className="mt-2">
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="returnTo" value="/admin/delegations" />
                        <button className="btn-danger btn-sm">Cabut delegasi</button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Buat delegasi" subtitle={canManage ? "Tercatat pada audit trail" : "Hanya Admin / Kepala Kredit"} />
          {canManage ? (
            <form action={createDelegation} className="card-pad space-y-3">
              <input type="hidden" name="returnTo" value="/admin/delegations" />
              <Field label="Pemberi delegasi">
                <select name="delegatorId" className="input">
                  {db.users.filter((u) => ["CREDIT_HEAD", "COMMITTEE", "OPS"].includes(u.role)).map((u) => <option key={u.id} value={u.id}>{u.name} — {ROLE_LABEL[u.role]}</option>)}
                </select>
              </Field>
              <Field label="Penerima delegasi">
                <select name="delegateId" className="input" defaultValue="u_comm2">
                  {db.users.filter((u) => ["COMMITTEE", "CREDIT_HEAD", "OPS"].includes(u.role)).map((u) => <option key={u.id} value={u.id}>{u.name} — {ROLE_LABEL[u.role]}</option>)}
                </select>
              </Field>
              <Field label="Lingkup">
                <select name="scope" className="input">
                  <option value="ALL">Semua (approval, limit, pencairan)</option>
                  <option value="APPROVAL">Persetujuan kredit</option>
                  <option value="LIMIT">Pembentukan limit</option>
                  <option value="DISBURSEMENT">Pencairan</option>
                </select>
              </Field>
              <Field label="Batas nominal (Rp)"><input name="maxAmount" type="number" defaultValue={1000000000000} className="input" /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Mulai"><input name="from" type="date" defaultValue={today.toISOString().slice(0, 10)} className="input" /></Field>
                <Field label="Berakhir"><input name="to" type="date" defaultValue={nextWeek.toISOString().slice(0, 10)} className="input" /></Field>
              </div>
              <Field label="Alasan / dasar"><textarea name="reason" rows={2} className="input" placeholder="Cuti, perjalanan dinas, …" required /></Field>
              <button className="btn-primary w-full">Aktifkan delegasi</button>
            </form>
          ) : (
            <div className="card-pad text-[12px] text-slate-500">Anda tidak memiliki wewenang membuat delegasi.</div>
          )}
        </Card>
      </div>
    </>
  );
}
