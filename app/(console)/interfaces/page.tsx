import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { processOutbox, retryOutbox } from "@/lib/actions";
import { fmtDateTime, fmtShort } from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, Flash, PageHeader, Stat, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

const CONTRACT = `POST /api/v1/integrations/los/limit-booking
POST /api/v1/integrations/los/disbursement
GET  /api/v1/drawdowns/{id}/schedule

Headers
  Content-Type: application/json
  Idempotency-Key: <deterministic key>
  x-api-key: <LMS_API_KEY, bila diaktifkan>

Response limit booking 201
{ "data": { "facilityId": "FAC-2026-0001",
            "lmsFacilityRef": "FAC-2026-0001",
            "status": "ACTIVE", "idempotent": false } }

Response pencairan 201
{ "data": { "drawdownId": "DD-2026-0001",
            "firstDueDate": "2026-03-15",
            "totalDue": 138750000000,
            "scheduleUrl": "/api/v1/drawdowns/DD-2026-0001/schedule" } }`;

const SAMPLE = `{
  "txnRef": "DIS-2026-0191",
  "limitRef": "FAC-2026-0001",
  "amount": 25000000000,
  "valueDate": "2026-11-30",
  "beneficiary": "CV Mitra Tani Sejahtera",
  "account": "987-00-0112233-4",
  "bank": "Bank Nusa Cab. Sidoarjo",
  "method": "TRANSFER",
  "tenorMonths": 24
}`;

export default async function InterfacesPage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const canOperate = ["OPS", "ADMIN"].includes(user.role);
  const lmsBase = process.env.LMS_API_URL?.trim();
  const msgs = db.outbox.slice().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const counts = {
    queued: msgs.filter((m) => m.status === "QUEUED").length,
    acked: msgs.filter((m) => m.status === "ACKED").length,
    failed: msgs.filter((m) => m.status === "FAILED").length,
  };

  return (
    <>
      <PageHeader title="Interface Loan Management System" subtitle="Transactional outbox — setiap perubahan limit & pencairan dijembatani ke LMS secara idempotent" />
      <Flash ok={sp.ok} err={sp.err} />

      <div className="mb-5 grid gap-3 sm:grid-cols-4">
        <Stat label="Antrian" value={counts.queued} sub="menunggu diproses" tone="amber" />
        <Stat label="Acknowledged" value={counts.acked} sub="diterima LMS" tone="emerald" />
        <Stat label="Gagal" value={counts.failed} sub="perlu retry / investigasi" tone={counts.failed ? "rose" : "navy"} />
        <Stat label="Mode gateway" value={lmsBase ? "LIVE" : "SIM"} sub={lmsBase ?? "set LMS_API_URL untuk koneksi nyata"} tone={lmsBase ? "emerald" : "navy"} />
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Antrian pesan" subtitle="Outbox pattern: ditulis dalam transaksi yang sama dengan perubahan limit/pencairan" />
          {msgs.length === 0 ? <Empty title="Antrian kosong" /> : (
            <ul className="divide-y divide-slate-100">
              {msgs.map((m) => {
                const app = db.applications.find((a) => a.id === m.applicationId);
                return (
                  <li key={m.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="navy">{m.kind}</Badge>
                      <StatusBadge value={m.status} />
                      <span className="font-mono text-[11px] text-slate-500">{m.idempotencyKey}</span>
                      {app ? <Link href={`/applications/${app.id}`} className="text-[11px] text-navy-700 hover:underline">{app.code}</Link> : null}
                      <span className="ml-auto text-[11px] text-slate-400">{fmtDateTime(m.updatedAt)} · {m.attempts} percobaan</span>
                    </div>
                    <p className="mt-1 text-[12px] text-slate-600">
                      {m.kind === "LIMIT_BOOKING" ? "Pembukuan limit" : "Instruksi pencairan"} · {fmtShort(Number((m.payload as { amount?: number }).amount ?? 0))}
                    </p>
                    {m.lastError ? <p className="mt-1 rounded bg-rose-50 px-2 py-1 text-[11px] text-rose-700">{m.lastError}</p> : null}
                    <details className="mt-2">
                      <summary className="cursor-pointer text-[11px] text-slate-500">Lihat payload</summary>
                      <pre className="mt-1.5 overflow-x-auto rounded-lg bg-navy-950 p-3 text-[10.5px] leading-relaxed text-navy-100">{JSON.stringify(m.payload, null, 2)}</pre>
                    </details>
                    {canOperate && m.status === "QUEUED" ? (
                      <form action={processOutbox} className="mt-2">
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="returnTo" value="/interfaces" />
                        <button className="btn-primary btn-sm">Kirim ke LMS</button>
                      </form>
                    ) : null}
                    {canOperate && m.status === "FAILED" ? (
                      <form action={retryOutbox} className="mt-2">
                        <input type="hidden" name="id" value={m.id} />
                        <input type="hidden" name="returnTo" value="/interfaces" />
                        <button className="btn-secondary btn-sm">Retry</button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Kontrak integrasi" subtitle="LOS sebagai producer; LMS sebagai consumer" />
            <pre className="overflow-x-auto px-5 py-4 text-[10.5px] leading-relaxed text-slate-600">{CONTRACT}</pre>
          </Card>
          <Card>
            <CardHeader title="Contoh payload pencairan" />
            <pre className="overflow-x-auto px-5 py-4 text-[10.5px] leading-relaxed text-slate-600">{SAMPLE}</pre>
          </Card>
          <Card>
            <CardHeader title="Prinsip" />
            <ul className="space-y-1.5 px-5 py-4 text-[11.5px] leading-relaxed text-slate-600">
              <li>• Idempotency key mencegah pencatatan ganda saat retry.</li>
              <li>• Pesan ditulis di transaksi yang sama dengan perubahan status (transactional outbox).</li>
              <li>• Acknowledgment menyimpan referensi LMS pada limit / pencairan.</li>
              <li>• Kegagalan tidak membatalkan pencairan; status tetap FAILED hingga retry berhasil.</li>
              <li>• Kalkulasi angsuran, bunga, dan amortisasi sepenuhnya milik LMS.</li>
            </ul>
          </Card>
        </div>
      </div>
      <p className="mt-4 text-[11px] text-slate-400">Akses: {user.role}. Pengiriman antrian hanya untuk Operasional Kredit. {lmsBase ? `Gateway aktif ke ${lmsBase}; acknowledgment dan drawdown ID disimpan dari respons LMS.` : "LMS_API_URL belum diset — pengiriman memakai acknowledgment simulasi lokal."}</p>
    </>
  );
}
