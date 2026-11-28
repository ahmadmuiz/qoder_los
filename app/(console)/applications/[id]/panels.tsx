import Link from "next/link";
import { actingFor } from "@/lib/auth";
import { attachDocument, reviewDocument, runRating, saveMemo, setCondition, updateApplicationDraft, updateLegalBinding, bookLimit, requestDisbursement, checkDisbursement, approveDisbursement, rejectDisbursement, startLegalBinding, sendToApproval, decideStep, processOutbox, updateProfile, addShareholder, updateShareholder, removeShareholder } from "@/lib/actions";
import { computeRatios, documentSummary, latestFinancials, profileCompleteness } from "@/lib/workflow";
import {
  AKAD_LABEL, BORROWER_STATUS_LABEL, BUSINESS_SCALE_LABEL, CONTRACT_TYPE_LABEL, DEBTOR_CATEGORY_LABEL,
  FINANCING_CATEGORY_LABEL, FINANCING_SCHEME_LABEL, LEGAL_FORM_LABEL, OWNERSHIP_LABEL, SHAREHOLDER_TYPE_LABEL,
  fmtDate, fmtDateTime, fmtIDR, fmtNum, fmtShort, PRODUCT_LABEL, ROLE_LABEL, SEGMENT_LABEL, STATUS_LABEL, fmtPct,
} from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, Field, KeyValue, Progress, SectionTitle, StatusBadge } from "@/components/ui";
import type { Application, DB, User } from "@/lib/types";

type Ctx = { db: DB; app: Application; user: User };

export function OverviewPanel({ db, app }: Ctx) {
  const b = db.borrowers.find((x) => x.id === app.borrowerId)!;
  const owner = db.users.find((u) => u.id === app.ownerId);
  const analyst = db.users.find((u) => u.id === app.analystId);
  const facilities = db.facilities.filter((f) => f.applicationId === app.id);
  const conds = db.conditions.filter((c) => c.applicationId === app.id);
  const colls = db.collaterals.filter((c) => c.applicationId === app.id);
  const cover = colls.reduce((s, c) => s + c.appraisalValue, 0);
  const steps = db.approvalSteps.filter((s) => s.applicationId === app.id && s.cycle === app.cycle);
  const audits = db.audits.filter((a) => a.entityId === app.id).slice(0, 6);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader title="Ringkasan permohonan" subtitle={app.purpose} />
          <div className="card-pad">
            <KeyValue
              cols={3}
              rows={[
                ["Kode pengajuan", <span className="font-mono text-[12.5px]">{app.code}</span>],
                ["Segmen", SEGMENT_LABEL[app.segment]],
                ["Produk", PRODUCT_LABEL[app.product]],
                ["Nilai diminta", <span className="font-semibold">{fmtIDR(app.requestedAmount)}</span>],
                ["Tenor", `${app.tenorMonths} bulan`],
                ["Harga indikatif", app.pricingNote || "—"],
                ["Relationship Manager", owner?.name ?? "—"],
                ["Analis kredit", analyst?.name ?? "Belum ditugaskan"],
                ["Siklus persetujuan", app.cycle ? `Siklus ${app.cycle}` : "—"],
                ["Diajukan", fmtDate(app.submittedAt)],
                ["Diputuskan", fmtDate(app.decidedAt)],
                ["Diperbarui", fmtDateTime(app.updatedAt)],
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Profil proyek & klasifikasi pembiayaan" subtitle="Data pelaporan SLIK OJK dan struktur fasilitas" />
          <div className="card-pad">
            <KeyValue
              cols={3}
              rows={[
                ["Nama proyek", app.projectName],
                ["Lokasi proyek", app.projectLocation],
                ["Nilai proyek", fmtShort(app.projectValue)],
                ["Pemilik proyek", app.projectOwner],
                ["Periode proyek", `${fmtDate(app.projectStartDate)} – ${fmtDate(app.projectEndDate)}`],
                ["Sumber dana", app.fundingSource],
                ["Kategori pembiayaan", FINANCING_CATEGORY_LABEL[app.financingCategory]],
                ["Jenis kontrak", CONTRACT_TYPE_LABEL[app.contractType]],
                ["Skema", FINANCING_SCHEME_LABEL[app.financingScheme]],
                ["Akad", app.akadType ? AKAD_LABEL[app.akadType] : "—"],
                ["Take over", app.isTakeOver ? "Ya" : "Tidak"],
                ["Restrukturisasi", app.isRestructuring ? "Ya" : "Tidak"],
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Fasilitas yang dimohon" action={<span className="text-[11px] text-slate-400">{facilities.length} transaksi</span>} />
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr><th className="th">No</th><th className="th">Fasilitas</th><th className="th">Jenis kontrak</th><th className="th text-right">Plafon</th><th className="th">Tenor</th><th className="th">Harga</th></tr></thead>
              <tbody>
                {facilities.map((f) => (
                  <tr key={f.id} className="table-row">
                    <td className="td text-[11.5px] text-slate-500">{f.transactionNo}</td>
                    <td className="td">
                      <span className="font-medium text-slate-800">{f.name}</span>
                      <span className={`ml-1.5 rounded px-1 py-0.5 text-[9px] font-semibold ${f.isMain ? "bg-navy-100 text-navy-700" : "bg-slate-100 text-slate-500"}`}>{f.isMain ? "UTAMA" : "SUB"}</span>
                    </td>
                    <td className="td">{CONTRACT_TYPE_LABEL[f.contractType]}</td>
                    <td className="td text-right font-semibold">{fmtShort(f.amount)}</td>
                    <td className="td">{f.tenorMonths} bln</td>
                    <td className="td text-[12px]">{f.rateType === "FIXED" ? `Fixed ${f.ratePct}%` : "Floating (JIBOR + margin)"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader title="Jejak aktivitas pengajuan" action={<span className="text-[11px] text-slate-400">{audits.length} terbaru</span>} />
          {audits.length === 0 ? <Empty title="Belum ada aktivitas" /> : (
            <ul className="divide-y divide-slate-100">
              {audits.map((a) => (
                <li key={a.id} className="flex gap-3 px-5 py-3">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brass-500" />
                  <div>
                    <p className="text-[12.5px] text-slate-700">{a.summary}</p>
                    <p className="text-[11px] text-slate-400">{a.actorName} · {a.action} · {fmtDateTime(a.at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader title="Profil nasabah" action={<Link href={`/applications/${app.id}?tab=profil`} className="text-[11px] text-navy-700 hover:underline">kelola →</Link>} />
          <div className="card-pad space-y-3">
            <div>
              <p className="text-sm font-semibold text-navy-900">{b.name}</p>
              <p className="text-[11.5px] text-slate-500">{b.groupName} · {b.city}</p>
            </div>
            <KeyValue
              cols={1}
              rows={[
                ["Bentuk badan", LEGAL_FORM_LABEL[b.legalForm]],
                ["Kepemilikan", OWNERSHIP_LABEL[b.ownershipType]],
                ["Kategori / skala", `${DEBTOR_CATEGORY_LABEL[b.debtorCategory]} · ${BUSINESS_SCALE_LABEL[b.businessScale]}`],
                ["KBLI", <span className="font-mono text-[11.5px]">{b.industryCode} — {b.industryName}</span>],
                ["Status debitur", BORROWER_STATUS_LABEL[b.status]],
                ["NPWP", <span className="font-mono text-[12px]">{b.npwp || "—"}</span>],
                ["Rating eksternal", b.externalRating],
                ["Status KYC", <Badge tone={b.kycStatus === "VERIFIED" ? "emerald" : "amber"}>{b.kycStatus}</Badge>],
                ["Alamat", `${b.address}, ${b.city} ${b.postalCode}`],
                ["Provinsi", b.province],
                ["Pemegang saham", `${b.shareholders.length} pemegang saham · ${b.shareholders.reduce((s, x) => s + x.ownershipPct, 0).toFixed(1)}%`],
                ["Kesiapan profil SLIK", (() => {
                  const p = profileCompleteness(b);
                  return <Badge tone={p.ok ? "emerald" : "amber"}>{p.ok ? "Lengkap" : `${p.missing.length} item kurang`}</Badge>;
                })()],
                ...(b.apbdRegion ? [["Wilayah APBD", b.apbdRegion] as [string, string]] : []),
              ]}
            />
          </div>
        </Card>
        <Card>
          <CardHeader title="Kesiapan dokumen" />
          <div className="card-pad">
            {(() => {
              const docs = db.documents.filter((d) => d.applicationId === app.id);
              const ds = documentSummary(docs);
              return (
                <>
                  <div className="flex items-end justify-between">
                    <span className="text-2xl font-semibold text-navy-950">{ds.pct}%</span>
                    <span className="text-[11.5px] text-slate-500">{ds.mandatoryVerified}/{ds.mandatoryTotal} wajib terverifikasi</span>
                  </div>
                  <Progress className="mt-2" value={ds.pct} tone={ds.pct === 100 ? "emerald" : "amber"} />
                  <p className="mt-2 text-[11.5px] text-slate-500">{ds.blocking.length} dokumen wajib belum terverifikasi</p>
                </>
              );
            })()}
          </div>
        </Card>
        <Card>
          <CardHeader title="Agunan" />
          <div className="card-pad">
            <p className="text-2xl font-semibold text-navy-950">{fmtShort(cover)}</p>
            <p className="text-[11.5px] text-slate-500">nilai appraisal · cover {colls.reduce((s, c) => s + c.coveragePct, 0)}%</p>
            <ul className="mt-3 space-y-1.5">
              {colls.map((c) => (
                <li key={c.id} className="flex justify-between gap-2 text-[11.5px]">
                  <span className="truncate text-slate-600">{c.description}</span>
                  <span className="shrink-0 text-slate-400">{c.coveragePct}%</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        {steps.length > 0 ? (
          <Card>
            <CardHeader title="Status persetujuan" />
            <div className="card-pad">
              <Progress value={steps.filter((s) => s.status === "APPROVED").length} max={steps.length} tone="violet" />
              <p className="mt-2 text-[11.5px] text-slate-500">
                {steps.filter((s) => s.status === "APPROVED").length} dari {steps.length} tahap selesai pada siklus {app.cycle}.
              </p>
            </div>
          </Card>
        ) : null}
        <Card>
          <CardHeader title="Kondisi kredit" />
          <div className="card-pad space-y-1">
            <p className="text-[11.5px] text-slate-500">{conds.filter((c) => c.type === "CP").length} CP · {conds.filter((c) => c.type === "COVENANT").length} covenant</p>
            <p className="text-[11.5px] text-slate-500">{conds.filter((c) => c.status === "OPEN").length} masih terbuka</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function FacilitiesPanel({ db, app, user }: Ctx) {
  const facilities = db.facilities.filter((f) => f.applicationId === app.id).sort((a, b) => a.transactionNo - b.transactionNo);
  const main = facilities.find((f) => f.isMain);
  const editable = (app.ownerId === user.id || user.role === "ADMIN") && ["DRAFT", "RETURNED", "CREDIT_REVIEW"].includes(app.status);
  const total = facilities.reduce((s, f) => s + f.amount, 0);
  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardHeader title="Struktur fasilitas" subtitle={`${facilities.length} transaksi · total plafon ${fmtShort(total)} · plafon utama ${main ? fmtShort(main.amount) : "—"}`} />
          <div className="divide-y divide-slate-100">
            {facilities.map((f) => {
              const parent = f.subLimitOf ? facilities.find((x) => x.id === f.subLimitOf) : undefined;
              return (
                <div key={f.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">TRX {f.transactionNo}</span>
                        <Badge tone={f.isMain ? "navy" : "slate"}>{f.isMain ? "Plafon utama" : "Sub-limit"}</Badge>
                        <p className="text-sm font-semibold text-navy-900">{f.name}</p>
                      </div>
                      <p className="mt-1 text-[11.5px] text-slate-500">
                        {CONTRACT_TYPE_LABEL[f.contractType]} · {FINANCING_CATEGORY_LABEL[f.financingCategory]} · {FINANCING_SCHEME_LABEL[f.financingScheme]}
                        {f.akadType ? ` · ${AKAD_LABEL[f.akadType]}` : ""}
                      </p>
                      {parent ? <p className="mt-1 text-[10.5px] text-slate-400">Sub-limit dari: {parent.name}</p> : null}
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-semibold text-navy-950">{fmtIDR(f.amount)}</p>
                      <p className="text-[10.5px] text-slate-400">{f.tenorMonths} bulan · {f.rateType === "FIXED" ? `fixed ${f.ratePct}%` : "floating"}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-[12px] text-slate-600">{f.purpose}</p>
                  <div className="mt-3 grid gap-x-5 gap-y-1.5 text-[11.5px] sm:grid-cols-2 lg:grid-cols-3">
                    <span><span className="text-slate-400">Masa tersedia</span> {f.availabilityMonths} bln</span>
                    <span><span className="text-slate-400">Grace period</span> {f.gracePeriodMonths} bln</span>
                    <span><span className="text-slate-400">Mulai penarikan</span> {fmtDate(f.drawdownStartDate)}</span>
                    <span><span className="text-slate-400">Target pencairan</span> {fmtDate(f.targetDisbursementDate)}</span>
                    <span><span className="text-slate-400">Asuransi</span> {f.insuranceRequired ? `${f.insuranceProvider ?? "wajib"} (${f.insuranceCoveragePct ?? 0}%)` : "Tidak wajib"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
      <Card>
        <CardHeader title="Ubah data pengajuan" subtitle={editable ? "Perubahan dicatat pada audit trail" : "Tidak dapat diubah pada status ini"} />
        <form action={updateApplicationDraft} className="card-pad space-y-3">
          <input type="hidden" name="id" value={app.id} />
          <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=facilities`} />
          <Field label="Tujuan fasilitas">
            <textarea name="purpose" rows={3} defaultValue={app.purpose} className="input" disabled={!editable} />
          </Field>
          <Field label="Plafon total (Rp)">
            <input name="requestedAmount" type="number" defaultValue={app.requestedAmount} className="input" disabled={!editable} />
          </Field>
          <Field label="Tenor (bulan)">
            <input name="tenorMonths" type="number" defaultValue={app.tenorMonths} className="input" disabled={!editable} />
          </Field>
          <Field label="Harga / struktur indikatif">
            <input name="pricingNote" defaultValue={app.pricingNote} className="input" disabled={!editable} />
          </Field>
          {editable ? <button className="btn-primary w-full">Simpan perubahan</button> : null}
        </form>
      </Card>
    </div>
  );
}

export function ProfilePanel({ db, app, user }: Ctx) {
  const b = db.borrowers.find((x) => x.id === app.borrowerId)!;
  const p = profileCompleteness(b);
  const canEdit = (app.ownerId === user.id || user.role === "ADMIN") && !["CLOSED", "CANCELLED"].includes(app.status);
  const dt = (iso?: string) => (iso ? iso.slice(0, 10) : "");
  const totalPct = b.shareholders.reduce((s, x) => s + x.ownershipPct, 0);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader title="Identitas dan klasifikasi debitur" subtitle="Data master debitur untuk pelaporan SLIK OJK" />
          <form action={updateProfile} className="card-pad space-y-4">
            <input type="hidden" name="applicationId" value={app.id} />
            <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=profil`} />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Field label="Nama debitur"><input name="name" defaultValue={b.name} className="input" disabled={!canEdit} required /></Field>
              <Field label="Nama grup"><input name="groupName" defaultValue={b.groupName} className="input" disabled={!canEdit} /></Field>
              <Field label="Kode grup"><input name="groupCode" defaultValue={b.groupCode ?? ""} className="input" disabled={!canEdit} /></Field>
              <Field label="NPWP"><input name="npwp" defaultValue={b.npwp} className="input" disabled={!canEdit} /></Field>
              <Field label="Kota"><input name="city" defaultValue={b.city} className="input" disabled={!canEdit} /></Field>
              <Field label="Hubungan sejak"><input name="relationshipSince" defaultValue={b.relationshipSince} className="input" disabled={!canEdit} /></Field>
              <Field label="Bentuk badan hukum">
                <select name="legalForm" defaultValue={b.legalForm} className="input" disabled={!canEdit}>
                  {Object.entries(LEGAL_FORM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Jenis kepemilikan">
                <select name="ownershipType" defaultValue={b.ownershipType} className="input" disabled={!canEdit}>
                  {Object.entries(OWNERSHIP_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Status debitur">
                <select name="borrowerStatus" defaultValue={b.status} className="input" disabled={!canEdit}>
                  {Object.entries(BORROWER_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Kategori debitur">
                <select name="debtorCategory" defaultValue={b.debtorCategory} className="input" disabled={!canEdit}>
                  {Object.entries(DEBTOR_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Skala usaha">
                <select name="businessScale" defaultValue={b.businessScale} className="input" disabled={!canEdit}>
                  {Object.entries(BUSINESS_SCALE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
              <Field label="Kode KBLI"><input name="industryCode" defaultValue={b.industryCode} className="input" disabled={!canEdit} placeholder="42101" /></Field>
              <Field label="Nama industri"><input name="industryName" defaultValue={b.industryName} className="input" disabled={!canEdit} /></Field>
              <Field label="Tanggal pendirian"><input name="establishmentDate" type="date" defaultValue={dt(b.establishmentDate)} className="input" disabled={!canEdit} /></Field>
              <Field label="NIB"><input name="nib" defaultValue={b.nib} className="input" disabled={!canEdit} /></Field>
              <Field label="Telepon"><input name="phone" defaultValue={b.phone} className="input" disabled={!canEdit} /></Field>
              <Field label="Email"><input name="email" type="email" defaultValue={b.email} className="input" disabled={!canEdit} /></Field>
              <Field label="Alamat"><input name="address" defaultValue={b.address} className="input" disabled={!canEdit} /></Field>
              <Field label="Provinsi"><input name="province" defaultValue={b.province} className="input" disabled={!canEdit} /></Field>
              <Field label="Kode pos"><input name="postalCode" defaultValue={b.postalCode} className="input" disabled={!canEdit} /></Field>
              {app.segment === "MUNICIPAL" ? <Field label="Wilayah APBD"><input name="apbdRegion" defaultValue={b.apbdRegion ?? ""} className="input" disabled={!canEdit} /></Field> : null}
            </div>
            <label className="flex items-center gap-2 text-[12px] text-slate-600">
              <input type="checkbox" name="goPublic" defaultChecked={b.goPublic} disabled={!canEdit} /> Perusahaan terbuka (Tbk)
            </label>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-3 text-[12px] font-semibold text-navy-900">Profil proyek dan klasifikasi pembiayaan</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Nama proyek"><input name="projectName" defaultValue={app.projectName} className="input" disabled={!canEdit} /></Field>
                <Field label="Lokasi proyek"><input name="projectLocation" defaultValue={app.projectLocation} className="input" disabled={!canEdit} /></Field>
                <Field label="Nilai proyek (Rp)"><input name="projectValue" type="number" defaultValue={app.projectValue} className="input" disabled={!canEdit} /></Field>
                <Field label="Pemilik proyek"><input name="projectOwner" defaultValue={app.projectOwner} className="input" disabled={!canEdit} /></Field>
                <Field label="Mulai proyek"><input name="projectStartDate" type="date" defaultValue={dt(app.projectStartDate)} className="input" disabled={!canEdit} /></Field>
                <Field label="Selesai proyek"><input name="projectEndDate" type="date" defaultValue={dt(app.projectEndDate)} className="input" disabled={!canEdit} /></Field>
                <Field label="Sumber dana"><input name="fundingSource" defaultValue={app.fundingSource} className="input" disabled={!canEdit} /></Field>
                <Field label="Kategori pembiayaan">
                  <select name="financingCategory" defaultValue={app.financingCategory} className="input" disabled={!canEdit}>
                    {Object.entries(FINANCING_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Jenis kontrak">
                  <select name="contractType" defaultValue={app.contractType} className="input" disabled={!canEdit}>
                    {Object.entries(CONTRACT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Skema pembiayaan">
                  <select name="financingScheme" defaultValue={app.financingScheme} className="input" disabled={!canEdit}>
                    {Object.entries(FINANCING_SCHEME_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Jenis akad (syariah)">
                  <select name="akadType" defaultValue={app.akadType ?? "MURABAHAH"} className="input" disabled={!canEdit}>
                    {Object.entries(AKAD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-slate-600">
                <label className="flex items-center gap-2"><input type="checkbox" name="isTakeOver" defaultChecked={app.isTakeOver} disabled={!canEdit} /> Take over</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="isRestructuring" defaultChecked={app.isRestructuring} disabled={!canEdit} /> Restrukturisasi</label>
              </div>
            </div>

            {canEdit ? <button className="btn-primary">Simpan profil & klasifikasi</button> : <p className="text-[11.5px] text-slate-400">Hanya RM pemilik pengajuan atau Administrator yang dapat mengubah profil.</p>}
          </form>
        </Card>
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader title="Kesiapan profil SLIK" action={<Badge tone={p.ok ? "emerald" : "amber"}>{p.ok ? "Lengkap" : "Belum lengkap"}</Badge>} />
          <div className="card-pad space-y-2">
            <div className="flex justify-between text-[12px]">
              <span className="text-slate-500">Total kepemilikan</span>
              <span className={Math.abs(100 - totalPct) < 1 ? "font-semibold text-emerald-600" : "font-semibold text-amber-600"}>{totalPct.toFixed(1)}%</span>
            </div>
            <Progress value={Math.min(100, totalPct)} tone={Math.abs(100 - totalPct) < 1 ? "emerald" : "amber"} />
            <p className="text-[11.5px] text-slate-500">{b.shareholders.filter((s) => s.controller).length} pemegang saham pengendali (UBO)</p>
            {p.missing.length > 0 ? (
              <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                {p.missing.map((m) => <li key={m} className="text-[11.5px] text-amber-700">• {m}</li>)}
              </ul>
            ) : <p className="border-t border-slate-100 pt-2 text-[11.5px] text-emerald-700">Seluruh data wajib tersedia. Prospek dapat dikonversi menjadi pengajuan.</p>}
          </div>
        </Card>

        <Card>
          <CardHeader title="Struktur pemegang saham" action={<span className="text-[11px] text-slate-400">{b.shareholders.length} entri</span>} />
          <div className="card-pad space-y-3">
            {b.shareholders.map((s, idx) => (
              <div key={`${s.name}-${idx}`} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[12.5px] font-semibold text-navy-900">{s.name}</p>
                    <p className="text-[10.5px] text-slate-500">{SHAREHOLDER_TYPE_LABEL[s.type]} · {s.country}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[13px] font-semibold text-navy-900">{s.ownershipPct}%</p>
                    {s.controller ? <Badge tone="brass">UBO</Badge> : null}
                  </div>
                </div>
                {canEdit ? (
                  <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                    <details>
                      <summary className="cursor-pointer text-[10.5px] font-medium text-navy-700">Ubah</summary>
                      <form action={updateShareholder} className="mt-2 grid gap-1.5">
                        <input type="hidden" name="applicationId" value={app.id} />
                        <input type="hidden" name="index" value={idx} />
                        <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=profil`} />
                        <input name="name" defaultValue={s.name} className="input py-1 text-[11.5px]" required />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input name="ownershipPct" type="number" step="0.1" defaultValue={s.ownershipPct} className="input py-1 text-[11.5px]" required />
                          <input name="country" defaultValue={s.country} className="input py-1 text-[11.5px]" />
                        </div>
                        <select name="type" defaultValue={s.type} className="input py-1 text-[11.5px]">
                          {Object.entries(SHAREHOLDER_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <label className="flex items-center gap-1.5 text-[10.5px] text-slate-600"><input type="checkbox" name="controller" defaultChecked={s.controller} /> Pengendali (UBO)</label>
                        <button className="btn-secondary btn-sm">Simpan baris</button>
                      </form>
                    </details>
                    <form action={removeShareholder}>
                      <input type="hidden" name="applicationId" value={app.id} />
                      <input type="hidden" name="index" value={idx} />
                      <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=profil`} />
                      <button className="text-[10.5px] text-rose-600 hover:underline">Hapus pemegang saham</button>
                    </form>
                  </div>
                ) : null}
              </div>
            ))}
            {canEdit ? (
              <form action={addShareholder} className="space-y-1.5 border-t border-slate-100 pt-3">
                <input type="hidden" name="applicationId" value={app.id} />
                <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=profil`} />
                <p className="text-[11px] font-semibold text-navy-900">Tambah pemegang saham</p>
                <input name="name" className="input py-1 text-[11.5px]" placeholder="Nama pemegang saham" required />
                <div className="grid grid-cols-2 gap-1.5">
                  <input name="ownershipPct" type="number" step="0.1" className="input py-1 text-[11.5px]" placeholder="%" required />
                  <input name="country" defaultValue="ID" className="input py-1 text-[11.5px]" placeholder="Negara" />
                </div>
                <select name="type" className="input py-1 text-[11.5px]">
                  {Object.entries(SHAREHOLDER_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <label className="flex items-center gap-1.5 text-[10.5px] text-slate-600"><input type="checkbox" name="controller" /> Pengendali (UBO)</label>
                <button className="btn-primary btn-sm w-full">Tambah</button>
              </form>
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}

export function EvaluationPanel({ db, app, user }: Ctx) {
  const b = db.borrowers.find((x) => x.id === app.borrowerId)!;
  const fins = db.financials.filter((f) => f.borrowerId === b.id).sort((x, y) => y.year - x.year);
  const colls = db.collaterals.filter((c) => c.applicationId === app.id);
  const canAssess = ["ANALYST", "ADMIN"].includes(user.role);

  const rows: Array<[string, (r: ReturnType<typeof computeRatios>) => string]> = [
    ["Pendapatan", (r) => fmtShort(r.revenue)],
    ["EBITDA", (r) => fmtShort(r.ebitda)],
    ["EBITDA margin", (r) => fmtPct(r.ebitdaMargin)],
    ["Debt / EBITDA", (r) => `${fmtNum(r.leverage)}x`],
    ["Interest coverage", (r) => `${fmtNum(r.interestCover)}x`],
    ["Current ratio", (r) => `${fmtNum(r.currentRatio)}x`],
    ["DSCR", (r) => `${fmtNum(r.dscr)}x`],
  ];

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Spreading laporan keuangan" subtitle={latestFinancials(db.financials, b.id)?.audited ? "Laporan keuangan audited" : "Belum diaudit"} />
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="th">Metrik</th>
                  {fins.map((f) => <th key={f.id} className="th text-right">{f.year}{f.audited ? "" : " (unaudited)"}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, fn]) => (
                  <tr key={label} className="table-row">
                    <td className="td text-[12.5px] font-medium text-slate-700">{label}</td>
                    {fins.map((f) => <td key={f.id} className="td text-right text-[12.5px]">{fn(computeRatios(f))}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-100 px-5 py-3 text-[11px] leading-relaxed text-slate-400">
            Rasio dihitung otomatis dari data spreading. Kalkulasi jadwal angsuran, bunga, dan amortisasi berada pada Loan Management System (lihat kontrak integrasi).
          </div>
        </Card>

        <Card>
          <CardHeader title="Rating risiko internal" action={canAssess ? <form action={runRating}><input type="hidden" name="id" value={app.id} /><input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=evaluation`} /><button className="btn-secondary btn-sm">Hitung ulang</button></form> : null} />
          {!app.rating ? (
            <Empty title="Belum dinilai" hint="Analis kredit perlu menghitung rating internal." />
          ) : (
            <div className="card-pad">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Grade</p>
                  <p className="text-4xl font-semibold leading-none text-navy-950">{app.rating.grade}<span className="text-base text-slate-400">/10</span></p>
                </div>
                <div className="text-right">
                  <StatusBadge value={app.rating.band} />
                  <p className="mt-1 text-[11px] text-slate-400">skor {fmtNum(app.rating.score)}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                {app.rating.factors.map((f) => (
                  <div key={f.name}>
                    <div className="flex items-baseline justify-between text-[11px]">
                      <span className="text-slate-600">{f.name}</span>
                      <span className="text-slate-400">{f.note}</span>
                    </div>
                    <div className="mt-1 flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} className={`h-1.5 flex-1 rounded-sm ${n <= f.score ? (f.score >= 4 ? "bg-rose-400" : f.score === 3 ? "bg-amber-400" : "bg-emerald-500") : "bg-slate-100"}`} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[10.5px] text-slate-400">Dinilai oleh {db.users.find((u) => u.id === app.rating!.assessedBy)?.name ?? "—"} · {fmtDate(app.rating.assessedAt)}</p>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Memo kredit" subtitle={app.memo ? `Disusun ${app.memo.preparedBy} · ${fmtDate(app.memo.preparedAt)}` : "Belum disusun"} />
        {app.memo ? (
          <div className="card-pad prose-doc">
            <p>{app.memo.summary}</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div><h3>Kekuatan</h3><ul>{app.memo.strengths.map((x) => <li key={x}>{x}</li>)}</ul></div>
              <div><h3>Kelemahan</h3><ul>{app.memo.weaknesses.map((x) => <li key={x}>{x}</li>)}</ul></div>
              <div><h3>Mitigasi</h3><ul>{app.memo.mitigants.map((x) => <li key={x}>{x}</li>)}</ul></div>
            </div>
            <h3 className="mt-4">Rekomendasi</h3>
            <p>{app.memo.recommendation}</p>
          </div>
        ) : (
          <Empty title="Memo belum tersedia" hint="Memo kredit wajib sebelum pengajuan dapat diteruskan ke persetujuan." />
        )}
        {canAssess ? (
          <details className="border-t border-slate-100">
            <summary className="cursor-pointer px-5 py-3 text-[12.5px] font-medium text-navy-800">{app.memo ? "Perbarui memo kredit" : "Susun memo kredit"}</summary>
            <form action={saveMemo} className="grid gap-3 px-5 pb-5 pt-1">
              <input type="hidden" name="id" value={app.id} />
              <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=evaluation`} />
              <Field label="Ringkasan usulan"><textarea name="summary" rows={3} defaultValue={app.memo?.summary} className="input" required /></Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Kekuatan (1 per baris)"><textarea name="strengths" rows={4} defaultValue={app.memo?.strengths.join("\n")} className="input" /></Field>
                <Field label="Kelemahan (1 per baris)"><textarea name="weaknesses" rows={4} defaultValue={app.memo?.weaknesses.join("\n")} className="input" /></Field>
                <Field label="Mitigasi (1 per baris)"><textarea name="mitigants" rows={4} defaultValue={app.memo?.mitigants.join("\n")} className="input" /></Field>
              </div>
              <Field label="Rekomendasi"><textarea name="recommendation" rows={2} defaultValue={app.memo?.recommendation} className="input" required /></Field>
              <div><button className="btn-primary">Simpan memo</button></div>
            </form>
          </details>
        ) : null}
      </Card>

      <Card>
        <CardHeader title="Agunan & coverage" subtitle="Nilai setelah haircut penilaian" />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px]">
            <thead><tr><th className="th">Jenis / deskripsi</th><th className="th">Penilai</th><th className="th text-right">Nilai appraisal</th><th className="th text-right">Cover</th><th className="th">Tanggal</th></tr></thead>
            <tbody>
              {colls.map((c) => (
                <tr key={c.id} className="table-row">
                  <td className="td"><p className="font-medium">{c.type.replaceAll("_", " ")}</p><p className="text-[11px] text-slate-400">{c.description}</p></td>
                  <td className="td text-[12px]">{c.appraiser}</td>
                  <td className="td text-right">{fmtShort(c.appraisalValue)}</td>
                  <td className="td text-right font-semibold">{c.coveragePct}%</td>
                  <td className="td text-[12px]">{fmtDate(c.appraisalDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function DocumentsPanel({ db, app, user }: Ctx) {
  const docs = db.documents.filter((d) => d.applicationId === app.id);
  const ds = documentSummary(docs);
  const stages: Array<[string, string]> = [["INTAKE", "Tahap intake"], ["CREDIT", "Analisis kredit"], ["LEGAL", "Pengikatan legal"], ["DISBURSEMENT", "Pencairan"]];
  const isOwner = app.ownerId === user.id;
  const canVerify = ["ANALYST", "LEGAL", "COMPLIANCE", "ADMIN"].includes(user.role);

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex flex-wrap items-center gap-4 px-5 py-4">
          <div className="flex-1">
            <p className="text-[12px] font-medium text-slate-600">Kelengkapan dokumen wajib</p>
            <Progress className="mt-2" value={ds.pct} tone={ds.pct === 100 ? "emerald" : "amber"} />
          </div>
          <p className="text-sm font-semibold text-navy-950">{ds.mandatoryVerified}/{ds.mandatoryTotal} terverifikasi</p>
          {app.segment === "MUNICIPAL" ? <Badge tone="amber">Kepatuhan daerah: {docs.filter((d) => d.category === "MUNICIPAL" && d.status === "VERIFIED").length}/{docs.filter((d) => d.category === "MUNICIPAL").length} dokumen publik</Badge> : null}
        </div>
      </Card>

      {stages.map(([stageKey, stageLabel]) => {
        const list = docs.filter((d) => d.stage === stageKey);
        if (list.length === 0) return null;
        return (
          <Card key={stageKey}>
            <CardHeader title={stageLabel} subtitle={`${list.filter((d) => d.status === "VERIFIED").length}/${list.length} terverifikasi`} />
            <ul className="divide-y divide-slate-100">
              {list.map((d) => (
                <li key={d.id} className="px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10.5px] text-slate-400">{d.templateCode}</span>
                    <span className="text-[13px] font-medium text-slate-800">{d.name}</span>
                    {d.mandatory ? <Badge tone="rose">wajib</Badge> : <Badge>opsional</Badge>}
                    <StatusBadge value={d.status} />
                    <span className="ml-auto text-[11px] text-slate-400">
                      {d.fileName ? `${d.fileName} · ${fmtDate(d.uploadedAt)}` : "belum diunggah"}
                    </span>
                  </div>
                  {d.remarks ? <p className="mt-1 text-[11.5px] text-rose-600">Catatan: {d.remarks}</p> : null}
                  {d.verifiedBy ? <p className="mt-0.5 text-[11px] text-slate-400">Diverifikasi {db.users.find((u) => u.id === d.verifiedBy)?.name} · {fmtDate(d.verifiedAt)}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {isOwner && ["MISSING", "REJECTED"].includes(d.status) ? (
                      <form action={attachDocument} className="flex items-center gap-1.5">
                        <input type="hidden" name="docId" value={d.id} />
                        <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=documents`} />
                        <input name="fileName" placeholder="nama_berkas.pdf" className="rounded-md border border-slate-200 px-2 py-1 text-[11px]" defaultValue={`${d.templateCode.toLowerCase()}.pdf`} />
                        <button className="btn-secondary btn-sm">Unggah</button>
                      </form>
                    ) : null}
                    {canVerify && d.status === "RECEIVED" ? (
                      <>
                        <form action={reviewDocument} className="flex items-center gap-1.5">
                          <input type="hidden" name="docId" value={d.id} />
                          <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=documents`} />
                          <input type="hidden" name="decision" value="VERIFY" />
                          <input name="remarks" placeholder="catatan verifikasi (opsional)" className="w-48 rounded-md border border-slate-200 px-2 py-1 text-[11px]" />
                          <button className="btn-secondary btn-sm text-emerald-700">Verifikasi</button>
                        </form>
                        <form action={reviewDocument} className="flex items-center gap-1.5">
                          <input type="hidden" name="docId" value={d.id} />
                          <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=documents`} />
                          <input type="hidden" name="decision" value="REJECT" />
                          <input name="remarks" placeholder="alasan penolakan" className="w-44 rounded-md border border-slate-200 px-2 py-1 text-[11px]" />
                          <button className="btn-danger btn-sm">Tolak</button>
                        </form>
                      </>
                    ) : null}
                    {d.status === "VERIFIED" && canVerify ? (
                      <form action={reviewDocument} className="flex items-center gap-1.5">
                        <input type="hidden" name="docId" value={d.id} />
                        <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=documents`} />
                        <input type="hidden" name="decision" value="REJECT" />
                        <input name="remarks" placeholder="catatan pembatalan verifikasi" className="w-52 rounded-md border border-slate-200 px-2 py-1 text-[11px]" />
                        <button className="btn-ghost btn-sm text-rose-600">Batalkan verifikasi</button>
                      </form>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
      {docs.length === 0 ? <Empty title="Tidak ada checklist dokumen" hint="Checklist dibuat otomatis saat pengajuan diinisiasi." /> : null}
    </div>
  );
}

export function ApprovalPanel({ db, app, user }: Ctx) {
  const steps = db.approvalSteps.filter((s) => s.applicationId === app.id).sort((a, b) => a.cycle - b.cycle || a.seq - b.seq);
  const current = steps.filter((s) => s.cycle === app.cycle);
  const pendingStep = current.find((s) => s.status === "PENDING");
  const canAct = pendingStep ? user.role === pendingStep.role || Boolean(actingFor(db, user, pendingStep.role, app.requestedAmount)) : false;
  const delegateFor = pendingStep ? actingFor(db, user, pendingStep.role, app.requestedAmount) : undefined;
  const decisions = db.approvalDecisions.filter((d) => d.applicationId === app.id);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title="Jalur persetujuan"
          subtitle={app.rating ? `Matriks DoA untuk ${fmtShort(app.requestedAmount)} · grade ${app.rating.grade} ${app.rating.band}` : "Rating belum tersedia"}
          action={app.status === "READY_FOR_APPROVAL" && ["CREDIT_HEAD", "ANALYST", "ADMIN"].includes(user.role) ? (
            <form action={sendToApproval}>
              <input type="hidden" name="id" value={app.id} />
              <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=approval`} />
              <button className="btn-primary">Kirim ke persetujuan</button>
            </form>
          ) : null}
        />
        {steps.length === 0 ? (
          <Empty title="Belum masuk jalur persetujuan" hint="Jalur dibuat otomatis dari matriks kewenangan ketika pengajuan siap disetujui." />
        ) : (
          <ol className="space-y-0 px-5 py-4">
            {steps.map((step, idx) => {
              const sigs = decisions.filter((d) => d.stepId === step.id && d.decision === "APPROVE");
              const own = decisions.filter((d) => d.stepId === step.id);
              const isLast = idx === steps.length - 1;
              return (
                <li key={step.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {!isLast ? <span className="absolute left-[13px] top-7 h-full w-px bg-slate-200" /> : null}
                  <span className={`relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${step.status === "APPROVED" ? "bg-emerald-500 text-white" : step.status === "PENDING" ? "bg-amber-400 text-white" : step.status === "RETURNED" ? "bg-orange-500 text-white" : step.status === "REJECTED" ? "bg-rose-500 text-white" : "bg-slate-200 text-slate-500"}`}>
                    {step.seq}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-semibold text-navy-900">{step.title}</p>
                      <Badge tone="navy">{ROLE_LABEL[step.role]}</Badge>
                      <StatusBadge value={step.status} />
                      {step.cycle < app.cycle ? <Badge tone="slate">siklus {step.cycle}</Badge> : null}
                      <span className="ml-auto text-[11px] text-slate-400">
                        {step.status === "PENDING" ? `SLA ${fmtDate(step.dueAt)}` : step.completedAt ? `Selesai ${fmtDate(step.completedAt)}` : ""}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-slate-500">
                      {step.requiredSignatures} tanda tangan dibutuhkan · {sigs.length} diperoleh
                    </p>
                    {own.length > 0 ? (
                      <ul className="mt-2 space-y-1.5">
                        {own.map((d) => {
                          const actor = db.users.find((u) => u.id === d.userId);
                          const acting = d.actingForUserId ? db.users.find((u) => u.id === d.actingForUserId) : null;
                          return (
                            <li key={d.id} className="rounded-lg bg-slate-50 px-3 py-2">
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-semibold text-slate-700">{actor?.name}</span>
                                {acting ? <Badge tone="amber">atas nama {acting.name}</Badge> : null}
                                <Badge tone={d.decision === "APPROVE" ? "emerald" : d.decision === "REJECT" ? "rose" : "orange"}>{d.decision}</Badge>
                                <span className="text-slate-400">{fmtDateTime(d.at)}</span>
                                <span className="ml-auto font-mono text-[9.5px] text-slate-400">{d.signatureRef}</span>
                              </div>
                              {d.comment ? <p className="mt-1 text-[11.5px] text-slate-600">“{d.comment}”</p> : null}
                            </li>
                          );
                        })}
                      </ul>
                    ) : null}
                    {pendingStep?.id === step.id && canAct ? (
                      <form action={decideStep} className="mt-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                        <input type="hidden" name="stepId" value={step.id} />
                        <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=approval`} />
                        {delegateFor ? <p className="mb-2 text-[11px] text-amber-800">Anda menandatangani atas nama <strong>{delegateFor.name}</strong> (delegasi aktif).</p> : null}
                        <textarea name="comment" rows={2} className="input" placeholder="Catatan persetujuan (wajib untuk tolak/kembalikan)" />
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button name="decision" value="APPROVE" className="btn-primary">Setujui</button>
                          <button name="decision" value="RETURN" className="btn-secondary text-orange-700">Kembalikan untuk revisi</button>
                          <button name="decision" value="REJECT" className="btn-danger">Tolak</button>
                        </div>
                      </form>
                    ) : null}
                    {pendingStep?.id === step.id && !canAct ? (
                      <p className="mt-2 text-[11px] text-slate-400">Menunggu {ROLE_LABEL[step.role]}. Anda tidak memiliki wewenang pada tahap ini.</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {app.status === "RETURNED" ? (
          <div className="mx-5 mb-5 rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-[12px] text-orange-800">
            Pengajuan dikembalikan. Revisi data/dokumen, lalu kirim ulang melalui tombol <strong>Kirim Revisi</strong> di atas.
          </div>
        ) : null}
      </Card>
    </div>
  );
}

export function LegalPanel({ db, app, user }: Ctx) {
  const lb = db.legalBindings.find((l) => l.applicationId === app.id);
  const conds = db.conditions.filter((c) => c.applicationId === app.id);
  const canManage = ["LEGAL", "ADMIN"].includes(user.role);
  const canCondition = ["LEGAL", "OPS", "COMPLIANCE", "ANALYST", "ADMIN"].includes(user.role);
  const cps = conds.filter((c) => c.type === "CP");
  const covs = conds.filter((c) => c.type === "COVENANT");
  const openMandatory = cps.filter((c) => c.mandatory && c.status === "OPEN").length;

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader title="Pengikatan dokumen kredit" subtitle={lb ? `${lb.agreementType} · ${lb.status}` : "Belum dimulai"} />
          {app.status === "APPROVED" && !lb && canManage ? (
            <div className="card-pad">
              <p className="mb-3 text-[12.5px] text-slate-600">Pengajuan telah disetujui final. Mulai proses penyusunan dan penandatanganan perjanjian kredit.</p>
              <form action={startLegalBinding}>
                <input type="hidden" name="id" value={app.id} />
                <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=legal`} />
                <button className="btn-primary">Mulai pengikatan legal</button>
              </form>
            </div>
          ) : null}
          {lb ? (
            <form action={updateLegalBinding} className="card-pad grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="id" value={lb.id} />
              <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=legal`} />
              <Field label="Jenis perjanjian"><input name="agreementType" defaultValue={lb.agreementType} className="input" disabled={!canManage} /></Field>
              <Field label="Nomor akta / dokumen"><input name="docNo" defaultValue={lb.docNo} className="input" placeholder="Akta No. …" disabled={!canManage} /></Field>
              <Field label="Notaris"><input name="notary" defaultValue={lb.notary} className="input" disabled={!canManage} /></Field>
              <Field label="Tanggal penandatanganan"><input name="signingDate" type="date" defaultValue={lb.signingDate?.slice(0, 10)} className="input" disabled={!canManage} /></Field>
              <Field label="Status">
                <select name="status" defaultValue={lb.status} className="input" disabled={!canManage}>
                  {["PENDING", "DRAFTED", "SIGNED", "REGISTERED"].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <label className="flex items-end gap-2 pb-2 text-[12.5px] text-slate-600">
                <input type="checkbox" name="stampDuty" defaultChecked={lb.stampDuty} disabled={!canManage} /> Meterai / bea materai dibubuhkan
              </label>
              <div className="sm:col-span-2">
                <Field label="Catatan legal"><textarea name="notes" rows={2} defaultValue={lb.notes} className="input" disabled={!canManage} /></Field>
              </div>
              {lb.updatedBy ? <p className="text-[11px] text-slate-400 sm:col-span-2">Terakhir diperbarui {db.users.find((u) => u.id === lb.updatedBy)?.name} · {fmtDateTime(lb.updatedAt)}</p> : null}
              {canManage ? <div className="sm:col-span-2"><button className="btn-primary">Simpan dokumen legal</button></div> : null}
            </form>
          ) : null}
          {!lb && app.status !== "APPROVED" ? <Empty title="Pengikatan belum dapat dimulai" hint="Perjanjian disusun setelah pengajuan disetujui final." /> : null}
        </Card>

        <Card>
          <CardHeader title="Conditions Precedent (CP)" subtitle={`${openMandatory} CP wajib masih terbuka — menghalangi pembentukan limit & pencairan`} />
          <ul className="divide-y divide-slate-100">
            {cps.map((c) => (
              <li key={c.id} className="px-5 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge value={c.status} />
                  <span className="text-[12.5px] text-slate-700">{c.text}</span>
                  {c.mandatory ? <Badge tone="rose">wajib</Badge> : null}
                </div>
                {c.evidence ? <p className="mt-1 text-[11px] text-slate-500">Bukti: {c.evidence}</p> : null}
                {canCondition && c.status === "OPEN" ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <form action={setCondition} className="flex items-center gap-1.5">
                      <input type="hidden" name="conditionId" value={c.id} />
                      <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=legal`} />
                      <input type="hidden" name="status" value="SATISFIED" />
                      <input name="evidence" placeholder="nomor dokumen / bukti" className="w-56 rounded-md border border-slate-200 px-2 py-1 text-[11px]" />
                      <button className="btn-secondary btn-sm text-emerald-700">Penuhi</button>
                    </form>
                    <form action={setCondition} className="flex items-center gap-1.5">
                      <input type="hidden" name="conditionId" value={c.id} />
                      <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=legal`} />
                      <input type="hidden" name="status" value="WAIVED" />
                      <input name="evidence" placeholder="alasan waiver (wajib)" required className="w-56 rounded-md border border-slate-200 px-2 py-1 text-[11px]" />
                      <button className="btn-ghost btn-sm">Waive</button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
            {cps.length === 0 ? <li><Empty title="Belum ada CP" hint="CP dibuat saat pengajuan masuk jalur persetujuan." /></li> : null}
          </ul>
        </Card>
      </div>

      <Card>
        <CardHeader title="Covenant" subtitle="Kewajiban berkelanjutan pasca pencairan" />
        <ul className="divide-y divide-slate-100">
          {covs.map((c) => (
            <li key={c.id} className="px-5 py-3">
              <div className="flex items-start gap-2">
                <StatusBadge value={c.status} />
                <div>
                  <p className="text-[12px] text-slate-700">{c.text}</p>
                  {c.evidence ? <p className="mt-0.5 text-[10.5px] text-slate-400">{c.evidence}</p> : null}
                </div>
              </div>
            </li>
          ))}
          {covs.length === 0 ? <li><Empty title="Belum ada covenant" /></li> : null}
        </ul>
      </Card>
    </div>
  );
}

export function LimitPanel({ db, app, user }: Ctx) {
  const limits = db.limits.filter((l) => l.applicationId === app.id).sort((a, b) => a.transactionNo - b.transactionNo);
  const facilities = db.facilities.filter((f) => f.applicationId === app.id).sort((a, b) => a.transactionNo - b.transactionNo);
  const lb = db.legalBindings.find((l) => l.applicationId === app.id);
  const cps = db.conditions.filter((c) => c.applicationId === app.id && c.type === "CP" && c.mandatory);
  const openCP = cps.filter((c) => c.status === "OPEN").length;
  const signed = Boolean(lb && ["SIGNED", "REGISTERED"].includes(lb.status));
  const canBook = ["OPS", "ADMIN"].includes(user.role);
  const statusOk = ["LEGAL_BINDING", "LIMIT_ESTABLISHED"].includes(app.status);
  const gates = [
    { ok: statusOk, label: "Status pengajuan: pengikatan legal / limit terbentuk" },
    { ok: signed, label: "Perjanjian kredit telah ditandatangani" },
    { ok: openCP === 0, label: `Seluruh CP wajib terpenuhi (${openCP} terbuka)` },
  ];
  const outbox = db.outbox.filter((o) => o.applicationId === app.id && o.kind === "LIMIT_BOOKING");
  const unbooked = facilities.filter((f) => !limits.some((l) => l.facilityId === f.id && l.status === "ACTIVE"));

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader title="Limit dan transaksi terbentuk" subtitle="Plafon utama, sub-limit, outstanding, dan jadwal penarikan" />
          {limits.length === 0 ? <Empty title="Belum ada limit" hint="Limit dibentuk per transaksi setelah pengikatan legal dan pemenuhan CP." /> : (
            <div className="divide-y divide-slate-100">
              {limits.map((l) => {
                const remaining = l.approvedAmount - l.utilized;
                const utilPct = l.approvedAmount > 0 ? Math.round((l.utilized / l.approvedAmount) * 100) : 0;
                return (
                  <div key={l.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">TRX {l.transactionNo}</span>
                          <Badge tone={l.isMain ? "navy" : "slate"}>{l.isMain ? "Plafon utama" : "Sub-limit"}</Badge>
                          <p className="text-sm font-semibold text-navy-900">{l.facilityName}</p>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500">{CONTRACT_TYPE_LABEL[l.contractType]} · {FINANCING_SCHEME_LABEL[l.financingScheme]}{l.akadType ? ` · ${AKAD_LABEL[l.akadType]}` : ""}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge value={l.status} />
                        <span className="font-mono text-[10.5px] text-slate-400">{l.lmsRef ?? "belum tersinkron"}</span>
                      </div>
                    </div>

                    <div className="mt-3 grid gap-3 sm:grid-cols-4">
                      <div><p className="text-[10.5px] text-slate-400">Plafon</p><p className="text-[13.5px] font-semibold text-navy-950">{fmtShort(l.approvedAmount)}</p></div>
                      <div><p className="text-[10.5px] text-slate-400">Terpakai</p><p className="text-[13.5px] font-semibold text-navy-950">{fmtShort(l.utilized)}</p></div>
                      <div><p className="text-[10.5px] text-slate-400">Sisa plafon</p><p className="text-[13.5px] font-semibold text-emerald-700">{fmtShort(remaining)}</p></div>
                      <div><p className="text-[10.5px] text-slate-400">Sisa outstanding</p><p className="text-[13.5px] font-semibold text-navy-950">{fmtShort(l.outstandingPrincipal)}</p></div>
                    </div>
                    <div className="mt-2">
                      <Progress value={l.utilized} max={l.approvedAmount} tone="teal" />
                      <p className="mt-1 text-[10px] text-slate-400">{utilPct}% utilisasi · target utilisasi {l.targetUtilizationPct}% · grace {l.gracePeriodMonths} bulan</p>
                    </div>

                    <div className="mt-3 grid gap-x-5 gap-y-1.5 text-[11px] sm:grid-cols-2 lg:grid-cols-3">
                      <span><span className="text-slate-400">Aktivasi limit</span> {fmtDate(l.effectiveFrom)}</span>
                      <span><span className="text-slate-400">Akhir masa tersedia</span> {fmtDate(l.availabilityEndDate)}</span>
                      <span><span className="text-slate-400">Mulai penarikan</span> {fmtDate(l.firstDrawdownDate)}</span>
                      <span><span className="text-slate-400">Target pencairan</span> {fmtDate(l.targetDisbursementDate)}</span>
                      <span><span className="text-slate-400">Jatuh tempo</span> {fmtDate(l.expiryDate)}</span>
                      <span><span className="text-slate-400">Asuransi</span> {l.insuranceRequired ? `${l.insuranceProvider ?? "wajib"} (${l.insuranceCoveragePct ?? 0}%)` : "Tidak wajib"}</span>
                    </div>
                    {l.notes ? <p className="mt-2 text-[11px] italic text-slate-400">{l.notes}</p> : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Antrian sinkronisasi limit" subtitle="Outbox ke Loan Management System" />
          {outbox.length === 0 ? <Empty title="Tidak ada antrian" /> : (
            <ul className="divide-y divide-slate-100">
              {outbox.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center gap-2 px-5 py-3">
                  <Badge tone="navy">{m.kind}</Badge>
                  <StatusBadge value={m.status} />
                  <span className="font-mono text-[11px] text-slate-500">{m.idempotencyKey}</span>
                  <span className="ml-auto text-[11px] text-slate-400">percobaan {m.attempts}</span>
                  {m.status !== "ACKED" && canBook ? (
                    <form action={processOutbox}>
                      <input type="hidden" name="id" value={m.id} />
                      <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=limit`} />
                      <button className="btn-secondary btn-sm">Proses</button>
                    </form>
                  ) : null}
                  <Link href="/interfaces" className="text-[11px] text-navy-700 hover:underline">monitor →</Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Pembentukan limit per transaksi" subtitle="Plafon utama harus dibukukan sebelum sub-limit" />
        <div className="card-pad space-y-3">
          {gates.map((g) => (
            <div key={g.label} className="flex items-start gap-2">
              <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white ${g.ok ? "bg-emerald-500" : "bg-slate-300"}`}>{g.ok ? "✓" : "•"}</span>
              <span className={`text-[12px] ${g.ok ? "text-slate-600" : "text-slate-500"}`}>{g.label}</span>
            </div>
          ))}
          <div className="space-y-3 border-t border-slate-100 pt-3">
            {unbooked.map((facility) => {
              const parent = facility.subLimitOf ? db.limits.find((l) => l.facilityId === facility.subLimitOf && l.status === "ACTIVE") : undefined;
              const blocked = gates.some((g) => !g.ok) || (!facility.isMain && !parent);
              return (
                <form key={facility.id} action={bookLimit} className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <input type="hidden" name="applicationId" value={app.id} />
                  <input type="hidden" name="facilityId" value={facility.id} />
                  <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=limit`} />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-navy-900">TRX {facility.transactionNo} · {facility.isMain ? "Utama" : "Sub-limit"}</span>
                    <span className="text-[11px] font-semibold text-navy-900">{fmtShort(facility.amount)}</span>
                  </div>
                  <p className="text-[10.5px] text-slate-500">{facility.name}</p>
                  {!facility.isMain && !parent ? <p className="text-[10px] text-amber-700">Menunggu plafon utama dibukukan.</p> : null}
                  <div className="grid grid-cols-2 gap-1.5">
                    <Field label="Aktivasi"><input name="effectiveFrom" type="date" defaultValue={new Date().toISOString().slice(0, 10)} className="input py-1 text-[11px]" disabled={blocked} /></Field>
                    <Field label="Target pencairan"><input name="targetDisbursementDate" type="date" defaultValue={facility.targetDisbursementDate ? facility.targetDisbursementDate.slice(0, 10) : ""} className="input py-1 text-[11px]" disabled={blocked} /></Field>
                  </div>
                  <Field label="Target utilisasi (%)"><input name="targetUtilizationPct" type="number" min={0} max={100} defaultValue={80} className="input py-1 text-[11px]" disabled={blocked} /></Field>
                  <Field label="Catatan limit"><input name="notes" className="input py-1 text-[11px]" placeholder="Catatan pembukuan / syarat khusus" disabled={blocked} /></Field>
                  <button className="btn-primary w-full" disabled={blocked}>Bukukan {fmtShort(facility.amount)}</button>
                </form>
              );
            })}
            {unbooked.length === 0 ? <p className="text-[11px] text-slate-400">Seluruh transaksi telah memiliki limit aktif.</p> : null}
            {!canBook ? <p className="text-[11px] text-slate-400">Hanya Operasional Kredit yang dapat membukukan limit.</p> : null}
          </div>
        </div>
      </Card>
    </div>
  );
}

export function DisbursementPanel({ db, app, user }: Ctx) {
  const limits = db.limits.filter((l) => l.applicationId === app.id && l.status === "ACTIVE").sort((a, b) => a.transactionNo - b.transactionNo);
  const disb = db.disbursements.filter((d) => d.applicationId === app.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const canRequest = app.ownerId === user.id && app.status === "LIMIT_ESTABLISHED";
  const isOps = ["OPS", "ADMIN"].includes(user.role);
  const isApprover = ["OPS", "CREDIT_HEAD", "ADMIN"].includes(user.role);
  const pendingFor = (limitId: string) => disb
    .filter((d) => d.limitId === limitId && ["REQUESTED", "CHECKED", "APPROVED", "SENT"].includes(d.status))
    .reduce((s, d) => s + d.amount, 0);
  const availableFor = (limitId: string) => {
    const l = limits.find((x) => x.id === limitId);
    return l ? l.approvedAmount - l.utilized - pendingFor(limitId) : 0;
  };
  const defaultLimit = limits.find((l) => l.isMain) ?? limits[0];
  const totalPending = disb.filter((d) => ["REQUESTED", "CHECKED", "APPROVED", "SENT"].includes(d.status)).reduce((s, d) => s + d.amount, 0);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-5 lg:col-span-2">
        <Card>
          <CardHeader title="Riwayat pencairan" subtitle={`${disb.length} instruksi · instruksi berjalan ${fmtShort(totalPending)}`} />
          {disb.length === 0 ? <Empty title="Belum ada pencairan" hint="Pencairan dapat diajukan setelah limit aktif dan CP terpenuhi." /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px]">
                <thead><tr><th className="th">Referensi</th><th className="th">Transaksi</th><th className="th text-right">Nominal</th><th className="th">Beneficiary</th><th className="th">Value date</th><th className="th">Status</th><th className="th">LMS</th><th className="th">Aksi</th></tr></thead>
                <tbody>
                  {disb.map((d) => {
                    const lim = db.limits.find((l) => l.id === d.limitId);
                    return (
                      <tr key={d.id} className="table-row">
                        <td className="td font-mono text-[11.5px]">{d.reference}</td>
                        <td className="td text-[11.5px]">{lim ? `TRX ${lim.transactionNo} · ${lim.facilityName}` : "—"}</td>
                        <td className="td text-right font-semibold">{fmtShort(d.amount)}</td>
                        <td className="td text-[12px]">{d.beneficiaryName}<p className="text-[10.5px] text-slate-400">{d.beneficiaryBank}</p></td>
                        <td className="td text-[12px]">{fmtDate(d.valueDate)}</td>
                        <td className="td"><StatusBadge value={d.status} /></td>
                        <td className="td font-mono text-[10.5px] text-slate-500">
                          {d.lmsTxnId ?? "—"}
                          {d.lmsScheduleUrl ? <a href={d.lmsScheduleUrl} target="_blank" rel="noreferrer" className="ml-1 text-navy-700 underline">jadwal</a> : null}
                        </td>
                        <td className="td">
                          <div className="flex flex-wrap gap-1">
                            {isOps && d.status === "REQUESTED" ? (
                              <form action={checkDisbursement}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=disbursement`} /><button className="btn-secondary btn-sm">Verifikasi</button></form>
                            ) : null}
                            {isApprover && d.status === "CHECKED" ? (
                              <form action={approveDisbursement}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=disbursement`} /><button className="btn-primary btn-sm">Setujui & kirim</button></form>
                            ) : null}
                            {isApprover && ["REQUESTED", "CHECKED"].includes(d.status) ? (
                              <form action={rejectDisbursement} className="flex gap-1"><input type="hidden" name="id" value={d.id} /><input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=disbursement`} /><input name="reason" placeholder="alasan" className="w-20 rounded border border-slate-200 px-1 text-[10px]" /><button className="btn-danger btn-sm">Tolak</button></form>
                            ) : null}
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
      </div>

      <div className="space-y-5">
        <Card>
          <CardHeader title="Plafon tersedia per transaksi" action={<span className="text-[11px] text-slate-400">{limits.length} limit aktif</span>} />
          <div className="card-pad space-y-3">
            {limits.length === 0 ? <p className="text-[11.5px] text-slate-500">Belum ada limit aktif.</p> : limits.map((l) => {
              const avail = availableFor(l.id);
              return (
                <div key={l.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-navy-900">TRX {l.transactionNo} · {l.facilityName}</p>
                      <p className="text-[10px] text-slate-400">{CONTRACT_TYPE_LABEL[l.contractType]} · outstanding {fmtShort(l.outstandingPrincipal)}</p>
                    </div>
                    <Badge tone={l.isMain ? "navy" : "slate"}>{l.isMain ? "Utama" : "Sub"}</Badge>
                  </div>
                  <div className="mt-2 flex items-end justify-between">
                    <span className="text-[16px] font-semibold text-navy-950">{fmtShort(avail)}</span>
                    <span className="text-[10.5px] text-slate-400">sisa dari {fmtShort(l.approvedAmount)}</span>
                  </div>
                  <Progress className="mt-1.5" value={l.utilized} max={l.approvedAmount} tone="teal" />
                </div>
              );
            })}
          </div>
        </Card>
        <Card>
          <CardHeader title="Ajukan pencairan" subtitle={canRequest ? "Maker: Relationship Manager" : "Tidak tersedia pada peran/status ini"} />
          {canRequest && defaultLimit ? (
            <form action={requestDisbursement} className="card-pad space-y-2.5">
              <input type="hidden" name="applicationId" value={app.id} />
              <input type="hidden" name="returnTo" value={`/applications/${app.id}?tab=disbursement`} />
              <Field label="Transaksi / limit">
                <select name="limitId" defaultValue={defaultLimit.id} className="input">
                  {limits.map((l) => <option key={l.id} value={l.id}>TRX {l.transactionNo} — {l.facilityName} (sisa {fmtShort(availableFor(l.id))})</option>)}
                </select>
              </Field>
              <Field label="Nominal (Rp)"><input name="amount" type="number" min={1} className="input" required /></Field>
              <p className="-mt-1 text-[10px] text-slate-400">Nominal tidak boleh melebihi sisa plafon transaksi terpilih.</p>
              <Field label="Value date"><input name="valueDate" type="date" className="input" required defaultValue={new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)} /></Field>
              <Field label="Metode"><select name="method" className="input"><option value="TRANSFER">Transfer</option><option value="RTGS">RTGS</option><option value="SKBDN">SKBDN</option></select></Field>
              <Field label="Penerima"><input name="beneficiaryName" className="input" required /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="No. rekening"><input name="beneficiaryAccount" className="input" required /></Field>
                <Field label="Bank"><input name="beneficiaryBank" className="input" required /></Field>
              </div>
              <Field label="Catatan"><input name="notes" className="input" /></Field>
              <button className="btn-primary w-full">Ajukan ke Operasional</button>
            </form>
          ) : (
            <div className="card-pad text-[11.5px] leading-relaxed text-slate-500">
              {app.status !== "LIMIT_ESTABLISHED" ? "Pencairan hanya dapat diajukan setelah limit terbentuk." : "Hanya Relationship Manager pemilik pengajuan yang dapat mengajukan pencairan."}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function AuditPanel({ db, app }: Ctx) {
  const related = new Set<string>([app.id]);
  db.documents.filter((d) => d.applicationId === app.id).forEach((d) => related.add(d.id));
  db.limits.filter((l) => l.applicationId === app.id).forEach((l) => related.add(l.id));
  db.disbursements.filter((d) => d.applicationId === app.id).forEach((d) => { related.add(d.id); related.add(d.reference); });
  db.approvalSteps.filter((s) => s.applicationId === app.id).forEach((s) => related.add(s.id));
  db.legalBindings.filter((l) => l.applicationId === app.id).forEach((l) => related.add(l.id));
  db.conditions.filter((c) => c.applicationId === app.id).forEach((c) => related.add(c.id));
  const rows = db.audits.filter((a) => related.has(a.entityId));

  return (
    <Card>
      <CardHeader title="Jejak audit pengajuan" subtitle={`${rows.length} peristiwa tercatat — tidak dapat diubah`} />
      {rows.length === 0 ? <Empty title="Belum ada jejak audit" /> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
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
  );
}
