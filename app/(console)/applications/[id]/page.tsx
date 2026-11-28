import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser, canSeeApplication } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { documentSummary } from "@/lib/workflow";
import { APP_FLOW, fmtShort, PRODUCT_LABEL, SEGMENT_LABEL, STATUS_LABEL } from "@/lib/labels";
import { Badge, Flash, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { submitApplication, claimForReview, markReadyForApproval, sendToApproval, resubmitApplication } from "@/lib/actions";
import { OverviewPanel, ProfilePanel, FacilitiesPanel, EvaluationPanel, DocumentsPanel, ApprovalPanel, LegalPanel, LimitPanel, DisbursementPanel, AuditPanel } from "./panels";

export const dynamic = "force-dynamic";

const TAB_KEYS = ["overview", "profil", "facilities", "evaluation", "documents", "approval", "legal", "limit", "disbursement", "audit"] as const;

export default async function ApplicationDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; ok?: string; err?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = (TAB_KEYS.includes((sp.tab ?? "overview") as (typeof TAB_KEYS)[number]) ? sp.tab : "overview") as (typeof TAB_KEYS)[number];
  const user = (await getCurrentUser())!;
  const db = readDB();
  const app = db.applications.find((a) => a.id === id);
  if (!app || !canSeeApplication(db, user, app)) notFound();
  const borrower = db.borrowers.find((b) => b.id === app.borrowerId)!;
  const docs = db.documents.filter((d) => d.applicationId === app.id);
  const docStat = documentSummary(docs);
  const steps = db.approvalSteps.filter((s) => s.applicationId === app.id && s.cycle === app.cycle);
  const pendingStep = steps.find((s) => s.status === "PENDING");
  const isOwner = app.ownerId === user.id;

  const flowIndex = app.status === "RETURNED" ? 2 : app.status === "REJECTED" ? 4 : APP_FLOW.indexOf(app.status as (typeof APP_FLOW)[number]);

  const tabs = [
    { key: "overview", label: "Ringkasan" },
    { key: "profil", label: "Profil Debitur" },
    { key: "facilities", label: "Fasilitas" },
    { key: "evaluation", label: "Evaluasi Kredit", count: app.rating ? undefined : 1 },
    { key: "documents", label: "Dokumen", count: docStat.blocking.length || undefined },
    { key: "approval", label: "Persetujuan", count: pendingStep ? 1 : undefined },
    { key: "legal", label: "Legal & CP" },
    { key: "limit", label: "Limit" },
    { key: "disbursement", label: "Pencairan" },
    { key: "audit", label: "Jejak Audit" },
  ].map((t) => ({ href: `/applications/${id}?tab=${t.key}`, label: t.label, active: t.key === tab, count: t.count }));

  return (
    <>
      <div className="mb-4 flex items-center gap-2 text-[11.5px] text-slate-400">
        <Link href="/applications" className="hover:text-navy-700">Pengajuan</Link>
        <span>/</span>
        <span className="font-mono text-slate-600">{app.code}</span>
      </div>

      <PageHeader title={borrower.name} subtitle={app.purpose}>
        <StatusBadge value={app.status} label={STATUS_LABEL[app.status]} />
      </PageHeader>

      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-slate-500">
        <span><span className="text-slate-400">Nilai</span> <strong className="text-navy-900">{fmtShort(app.requestedAmount)}</strong></span>
        <span><span className="text-slate-400">Produk</span> {PRODUCT_LABEL[app.product]}</span>
        <span><span className="text-slate-400">Segmen</span> {SEGMENT_LABEL[app.segment]}</span>
        <span><span className="text-slate-400">Tenor</span> {app.tenorMonths} bulan</span>
        <span><span className="text-slate-400">RM</span> {db.users.find((u) => u.id === app.ownerId)?.name}</span>
        <span><span className="text-slate-400">Analis</span> {db.users.find((u) => u.id === app.analystId)?.name ?? "—"}</span>
      </div>

      <Flash ok={sp.ok} err={sp.err} />

      <div className="card mb-5 overflow-x-auto px-5 py-4">
        <ol className="flex min-w-[760px] items-center">
          {APP_FLOW.map((st, i) => {
            const done = flowIndex > i;
            const active = flowIndex === i;
            const failed = app.status === "REJECTED" && i >= flowIndex;
            return (
              <li key={st} className="flex flex-1 items-center last:flex-none">
                <div className="flex flex-col items-center gap-1.5">
                  <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[9.5px] font-bold ${failed ? "bg-rose-100 text-rose-500" : done ? "bg-navy-800 text-white" : active ? "bg-brass-500 text-navy-950 ring-4 ring-brass-400/25" : "bg-slate-100 text-slate-400"}`}>
                    {done ? "✓" : i + 1}
                  </span>
                  <span className={`whitespace-nowrap text-[10px] font-medium ${active ? "text-navy-900" : done ? "text-slate-600" : "text-slate-400"}`}>
                    {STATUS_LABEL[st]}
                  </span>
                </div>
                {i < APP_FLOW.length - 1 ? <span className={`mx-2 h-px flex-1 ${done ? "bg-navy-600" : "bg-slate-200"}`} /> : null}
              </li>
            );
          })}
        </ol>
        {["RETURNED", "REJECTED"].includes(app.status) ? (
          <p className={`mt-3 rounded-md px-3 py-2 text-[11.5px] ${app.status === "RETURNED" ? "bg-orange-50 text-orange-800" : "bg-rose-50 text-rose-800"}`}>
            {app.status === "RETURNED" ? "Pengajuan dikembalikan pada tahap persetujuan — menunggu revisi." : "Pengajuan ditolak pada jalur persetujuan."}
          </p>
        ) : null}
      </div>

      {app.status === "DRAFT" && isOwner ? (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-navy-200 bg-navy-50 px-4 py-3">
          <p className="flex-1 text-[12.5px] text-navy-900">
            Lengkapi dokumen intake dan data fasilitas. {docStat.blocking.length > 0 ? `${docStat.blocking.length} dokumen wajib belum terverifikasi.` : "Dokumen intake lengkap."}
          </p>
          <form action={submitApplication}>
            <input type="hidden" name="id" value={app.id} />
            <input type="hidden" name="returnTo" value={`/applications/${app.id}`} />
            <button className="btn-primary">Ajukan untuk review kredit</button>
          </form>
        </div>
      ) : null}

      {app.status === "SUBMITTED" && ["ANALYST", "ADMIN"].includes(user.role) ? (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
          <p className="flex-1 text-[12.5px] text-indigo-900">Pengajuan baru masuk. Ambil alih sebagai analis penanggung jawab.</p>
          <form action={claimForReview}>
            <input type="hidden" name="id" value={app.id} />
            <input type="hidden" name="returnTo" value={`/applications/${app.id}`} />
            <button className="btn-primary">Mulai review kredit</button>
          </form>
        </div>
      ) : null}

      {app.status === "CREDIT_REVIEW" && ["ANALYST", "ADMIN"].includes(user.role) ? (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <p className="flex-1 text-[12.5px] text-slate-600">
            Review berjalan. Prasyarat: rating {app.rating ? "✓" : "✗"} · memo {app.memo ? "✓" : "✗"} · dokumen wajib {docStat.blocking.length === 0 ? "✓" : `✗ (${docStat.blocking.length} tersisa)`}.
          </p>
          <form action={markReadyForApproval}>
            <input type="hidden" name="id" value={app.id} />
            <input type="hidden" name="returnTo" value={`/applications/${app.id}`} />
            <button className="btn-primary" disabled={docStat.blocking.length > 0 || !app.rating || !app.memo}>Tandai siap persetujuan</button>
          </form>
        </div>
      ) : null}

      {app.status === "READY_FOR_APPROVAL" && ["CREDIT_HEAD", "ANALYST", "ADMIN"].includes(user.role) ? (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-brass-400/40 bg-brass-400/10 px-4 py-3">
          <p className="flex-1 text-[12.5px] text-navy-900">
            Siap persetujuan{app.rating ? ` · grade ${app.rating.grade} (${app.rating.band})` : ""}. Klik untuk membuat jalur persetujuan sesuai matriks DoA.
          </p>
          <form action={sendToApproval}>
            <input type="hidden" name="id" value={app.id} />
            <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=approval`} />
            <button className="btn-primary">Kirim ke persetujuan</button>
          </form>
        </div>
      ) : null}

      {app.status === "RETURNED" && isOwner ? (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3">
          <p className="flex-1 text-[12.5px] text-orange-900">Pengajuan dikembalikan. Perbarui data/dokumen lalu kirim ulang ke analis.</p>
          <form action={resubmitApplication}>
            <input type="hidden" name="id" value={app.id} />
            <input type="hidden" name="returnTo" value={`/applications/${app.id}`} />
            <button className="btn-primary">Kirim revisi</button>
          </form>
        </div>
      ) : null}

      {app.status === "IN_APPROVAL" && pendingStep ? (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3">
          <p className="flex-1 text-[12.5px] text-violet-900">
            Menunggu <strong>{pendingStep.title}</strong> — {pendingStep.requiredSignatures} tanda tangan. SLA {new Date(pendingStep.dueAt).toLocaleDateString("id-ID")}.
          </p>
          <Link href={`/applications/${app.id}?tab=approval`} className="btn-primary">Buka jalur persetujuan</Link>
        </div>
      ) : null}

      {app.status === "APPROVED" ? (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] text-emerald-900">
          Disetujui final. Menunggu Legal memulai pengikatan dokumen kredit.
        </div>
      ) : null}

      <Tabs items={tabs} />

      {tab === "overview" ? <OverviewPanel db={db} app={app} user={user} /> : null}
      {tab === "profil" ? <ProfilePanel db={db} app={app} user={user} /> : null}
      {tab === "facilities" ? <FacilitiesPanel db={db} app={app} user={user} /> : null}
      {tab === "evaluation" ? <EvaluationPanel db={db} app={app} user={user} /> : null}
      {tab === "documents" ? <DocumentsPanel db={db} app={app} user={user} /> : null}
      {tab === "approval" ? <ApprovalPanel db={db} app={app} user={user} /> : null}
      {tab === "legal" ? <LegalPanel db={db} app={app} user={user} /> : null}
      {tab === "limit" ? <LimitPanel db={db} app={app} user={user} /> : null}
      {tab === "disbursement" ? <DisbursementPanel db={db} app={app} user={user} /> : null}
      {tab === "audit" ? <AuditPanel db={db} app={app} user={user} /> : null}

      <div className="mt-6 flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
        <Badge tone="slate">{app.code}</Badge>
        <span>Siklus {app.cycle || "—"}</span>
        <span>Dibuat {new Date(app.createdAt).toLocaleDateString("id-ID")}</span>
        <span>Diperbarui {new Date(app.updatedAt).toLocaleDateString("id-ID")}</span>
      </div>
    </>
  );
}
