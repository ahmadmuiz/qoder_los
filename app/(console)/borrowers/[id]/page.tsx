import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { profileCompleteness } from "@/lib/workflow";
import { updateProfile, addShareholder, updateShareholder, removeShareholder } from "@/lib/actions";
import {
  BORROWER_STATUS_LABEL, BUSINESS_SCALE_LABEL, DEBTOR_CATEGORY_LABEL, LEGAL_FORM_LABEL, OWNERSHIP_LABEL,
  PIPELINE_LABEL, PRODUCT_LABEL, SEGMENT_LABEL, SHAREHOLDER_TYPE_LABEL, STATUS_LABEL, fmtShort,
} from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, Field, Flash, PageHeader, Progress, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function BorrowerMaster({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; err?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const b = db.borrowers.find((x) => x.id === id);
  if (!b) notFound();

  const opps = db.opportunities.filter((o) => o.borrowerId === b.id);
  const apps = db.applications.filter((a) => a.borrowerId === b.id);
  const canEdit = user.role === "ADMIN" || (user.role === "RM" && (opps.some((o) => o.ownerId === user.id) || apps.some((a) => a.ownerId === user.id)));
  const p = profileCompleteness(b);
  const totalPct = b.shareholders.reduce((s, x) => s + x.ownershipPct, 0);
  const dt = (iso?: string) => (iso ? iso.slice(0, 10) : "");

  return (
    <>
      <div className="mb-4 flex items-center gap-2 text-[11.5px] text-slate-400">
        <Link href="/pipeline" className="hover:text-navy-700">Pipeline</Link>
        <span>/</span>
        <span className="text-slate-600">Master nasabah</span>
      </div>

      <PageHeader title={b.name} subtitle={`${SEGMENT_LABEL[b.segment]} · ${b.industryName || "—"} · ${b.city}`}>
        <Badge tone={b.status === "ACTIVE" ? "emerald" : b.status === "PROSPECT" ? "amber" : "slate"}>{BORROWER_STATUS_LABEL[b.status]}</Badge>
        <Badge tone={p.ok ? "emerald" : "amber"}>{p.ok ? "Profil SLIK lengkap" : "Profil SLIK belum lengkap"}</Badge>
      </PageHeader>

      <Flash ok={sp.ok} err={sp.err} />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card>
            <CardHeader title="Identitas dan klasifikasi debitur" subtitle="Data master debitur untuk pelaporan SLIK OJK" />
            <form action={updateProfile} className="card-pad space-y-4">
              <input type="hidden" name="borrowerId" value={b.id} />
              <input type="hidden" name="returnTo" value={`/borrowers/${b.id}`} />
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
                {b.segment === "MUNICIPAL" ? <Field label="Wilayah APBD"><input name="apbdRegion" defaultValue={b.apbdRegion ?? ""} className="input" disabled={!canEdit} /></Field> : null}
              </div>
              <label className="flex items-center gap-2 text-[12px] text-slate-600">
                <input type="checkbox" name="goPublic" defaultChecked={b.goPublic} disabled={!canEdit} /> Perusahaan terbuka (Tbk)
              </label>
              {canEdit ? <button className="btn-primary">Simpan profil debitur</button> : <p className="text-[11.5px] text-slate-400">Hanya RM pemilik prospek/pengajuan atau Administrator yang dapat mengubah profil.</p>}
            </form>
          </Card>

          <Card>
            <CardHeader title="Struktur pemegang saham" subtitle="Termasuk pemegang saham pengendali (UBO)" action={<span className="text-[11px] text-slate-400">{b.shareholders.length} entri · {totalPct.toFixed(1)}%</span>} />
            <div className="card-pad space-y-3">
              {b.shareholders.length === 0 ? <Empty title="Belum ada pemegang saham" hint="Tambahkan struktur kepemilikan minimal 100% sebelum konversi." /> : null}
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
                          <input type="hidden" name="borrowerId" value={b.id} />
                          <input type="hidden" name="index" value={idx} />
                          <input type="hidden" name="returnTo" value={`/borrowers/${b.id}`} />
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
                        <input type="hidden" name="borrowerId" value={b.id} />
                        <input type="hidden" name="index" value={idx} />
                        <input type="hidden" name="returnTo" value={`/borrowers/${b.id}`} />
                        <button className="text-[10.5px] text-rose-600 hover:underline">Hapus pemegang saham</button>
                      </form>
                    </div>
                  ) : null}
                </div>
              ))}
              {canEdit ? (
                <form action={addShareholder} className="space-y-1.5 border-t border-slate-100 pt-3">
                  <input type="hidden" name="borrowerId" value={b.id} />
                  <input type="hidden" name="returnTo" value={`/borrowers/${b.id}`} />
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
            <CardHeader title="Hubungan nasabah" subtitle="Prospek dan pengajuan terkait" />
            <div className="card-pad space-y-3">
              {opps.length === 0 && apps.length === 0 ? <Empty title="Belum ada prospek" hint="Buat prospek pada menu Pipeline." /> : null}
              {opps.map((o) => (
                <div key={o.id} className="rounded-lg border border-slate-200 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-500">{o.code}</span>
                    <Badge tone={o.stage === "WON" ? "emerald" : o.stage === "LOST" ? "rose" : "navy"}>{PIPELINE_LABEL[o.stage]}</Badge>
                  </div>
                  <p className="mt-1 text-[12px] text-slate-700">{o.projectName || PRODUCT_LABEL[o.product]}</p>
                  <p className="text-[11px] text-slate-500">{fmtShort(o.expectedAmount)} · {PRODUCT_LABEL[o.product]}</p>
                </div>
              ))}
              {apps.map((a) => (
                <Link key={a.id} href={`/applications/${a.id}`} className="block rounded-lg border border-slate-200 px-3 py-2 transition hover:border-navy-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-500">{a.code}</span>
                    <StatusBadge value={a.status} label={STATUS_LABEL[a.status]} />
                  </div>
                  <p className="mt-1 text-[12px] text-slate-700">{a.projectName || a.purpose}</p>
                  <p className="text-[11px] text-slate-500">{fmtShort(a.requestedAmount)} · {PRODUCT_LABEL[a.product]}</p>
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
