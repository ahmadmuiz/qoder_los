import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { convertOpportunity, createOpportunity, moveOpportunity } from "@/lib/actions";
import { profileCompleteness } from "@/lib/workflow";
import { PIPELINE_LABEL, PRODUCT_LABEL, SEGMENT_LABEL, LEGAL_FORM_LABEL, OWNERSHIP_LABEL, DEBTOR_CATEGORY_LABEL, BUSINESS_SCALE_LABEL, FINANCING_CATEGORY_LABEL, CONTRACT_TYPE_LABEL, FINANCING_SCHEME_LABEL, AKAD_LABEL, fmtShort, fmtDate, daysUntil } from "@/lib/labels";
import { Badge, Empty, Field, Flash, PageHeader } from "@/components/ui";
import type { PipelineStage } from "@/lib/types";

export const dynamic = "force-dynamic";

const COLUMNS: PipelineStage[] = ["PROSPECT", "QUALIFIED", "PROPOSAL", "NEGOTIATION", "WON", "LOST"];

export default async function PipelinePage({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const user = (await getCurrentUser())!;
  const db = readDB();
  const canEdit = user.role === "RM" || user.role === "ADMIN";
  const opps = db.opportunities.filter((o) => (user.role === "RM" ? o.ownerId === user.id : true));
  const totalOpen = opps.filter((o) => !["WON", "LOST"].includes(o.stage)).reduce((s, o) => s + o.expectedAmount, 0);

  return (
    <>
      <PageHeader title="Pipeline kredit" subtitle={`${opps.length} prospek · nilai terbuka ${fmtShort(totalOpen)} · ${user.unit}`}>
        <Badge tone="navy">Segmen: {user.segments.map((s) => SEGMENT_LABEL[s]).join(", ")}</Badge>
      </PageHeader>
      <Flash ok={sp.ok} err={sp.err} />

      {canEdit ? (
        <details className="card mb-5">
          <summary className="cursor-pointer list-none px-5 py-3.5 text-[13px] font-medium text-navy-800">
            <span className="mr-1 text-brass-600">+</span> Tambah prospek baru
            <span className="ml-2 text-[11px] font-normal text-slate-400">(profil debitur, proyek, dan struktur pembiayaan sesuai pelaporan SLIK OJK)</span>
          </summary>
          <form action={createOpportunity} className="space-y-5 border-t border-slate-100 px-5 py-4">
            <input type="hidden" name="returnTo" value="/pipeline" />

            <div>
              <p className="mb-2 text-[12px] font-semibold text-navy-900">1. Debitur</p>
              <div className="mb-3 flex flex-wrap gap-4 text-[12px] text-slate-600">
                <label className="flex items-center gap-1.5"><input type="radio" name="debtorMode" value="existing" defaultChecked /> Nasabah existing</label>
                <label className="flex items-center gap-1.5"><input type="radio" name="debtorMode" value="new" /> Debitur baru</label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Nasabah / calon debitur existing">
                  <select name="borrowerId" className="input">
                    <option value="">— pilih jika debitur existing —</option>
                    {db.borrowers.map((b) => (
                      <option key={b.id} value={b.id}>{b.name} — {SEGMENT_LABEL[b.segment]} · {b.status}</option>
                    ))}
                  </select>
                </Field>
              </div>

              <details className="mt-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3">
                <summary className="cursor-pointer text-[11.5px] font-medium text-navy-800">Data debitur baru (isi bila memilih “Debitur baru”)</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Nama debitur"><input name="newDebtorName" className="input" placeholder="PT Contoh Karya" /></Field>
                  <Field label="Segmen">
                    <select name="newSegment" className="input" defaultValue="CORPORATE">
                      {Object.entries(SEGMENT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Sektor"><input name="newSector" className="input" placeholder="Infrastruktur / Agribisnis / Properti" /></Field>
                  <Field label="Bentuk badan hukum">
                    <select name="newLegalForm" className="input" defaultValue="PT">
                      {Object.entries(LEGAL_FORM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Jenis kepemilikan">
                    <select name="newOwnershipType" className="input" defaultValue="SWASTA_NASIONAL">
                      {Object.entries(OWNERSHIP_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Kategori debitur">
                    <select name="newDebtorCategory" className="input" defaultValue="KORPORASI">
                      {Object.entries(DEBTOR_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="Skala usaha">
                    <select name="newBusinessScale" className="input" defaultValue="MENENGAH">
                      {Object.entries(BUSINESS_SCALE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Field label="NPWP"><input name="newNpwp" className="input" /></Field>
                  <Field label="NIB"><input name="newNib" className="input" /></Field>
                  <Field label="Kode KBLI"><input name="newIndustryCode" className="input" placeholder="42101" /></Field>
                  <Field label="Nama industri"><input name="newIndustryName" className="input" /></Field>
                  <Field label="Tanggal pendirian"><input name="newEstablishmentDate" type="date" className="input" /></Field>
                  <Field label="Kota"><input name="newCity" className="input" /></Field>
                  <Field label="Provinsi"><input name="newProvince" className="input" /></Field>
                  <Field label="Kode pos"><input name="newPostalCode" className="input" /></Field>
                  <Field label="Alamat"><input name="newAddress" className="input" /></Field>
                  <Field label="Telepon"><input name="newPhone" className="input" /></Field>
                  <Field label="Email"><input name="newEmail" type="email" className="input" /></Field>
                  <Field label="Nama grup"><input name="newGroupName" className="input" /></Field>
                  <Field label="Kode grup"><input name="newGroupCode" className="input" /></Field>
                  <label className="flex items-center gap-2 text-[12px] text-slate-600"><input type="checkbox" name="newGoPublic" /> Perusahaan terbuka (Tbk)</label>
                </div>
                <div className="mt-3 grid gap-3 border-t border-slate-200 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Pemegang saham awal"><input name="shareholderName" className="input" placeholder="Nama pemegang saham" /></Field>
                  <Field label="Kepemilikan (%)"><input name="shareholderPct" type="number" step="0.1" className="input" /></Field>
                  <Field label="Jenis pemegang saham">
                    <select name="shareholderType" className="input" defaultValue="BADAN_HUKUM">
                      <option value="BADAN_HUKUM">Badan hukum</option>
                      <option value="INDIVIDU">Perorangan</option>
                      <option value="PEMERINTAH">Pemerintah</option>
                    </select>
                  </Field>
                  <Field label="Negara"><input name="shareholderCountry" className="input" defaultValue="ID" /></Field>
                  <label className="flex items-center gap-2 text-[12px] text-slate-600"><input type="checkbox" name="shareholderController" defaultChecked /> Pengendali (UBO)</label>
                </div>
                <p className="mt-2 text-[10.5px] text-slate-400">Struktur saham lengkap dapat dilengkapi pada tab Profil Debitur setelah konversi.</p>
              </details>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-[12px] font-semibold text-navy-900">2. Profil proyek</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Nama proyek"><input name="projectName" className="input" placeholder="Revitalisasi / konstruksi / modal kerja" /></Field>
                <Field label="Lokasi proyek"><input name="projectLocation" className="input" /></Field>
                <Field label="Nilai proyek (Rp)"><input name="projectValue" type="number" step={1000000} className="input" /></Field>
                <Field label="Pemilik proyek"><input name="projectOwner" className="input" /></Field>
                <Field label="Mulai proyek"><input name="projectStartDate" type="date" className="input" /></Field>
                <Field label="Selesai proyek"><input name="projectEndDate" type="date" className="input" /></Field>
                <Field label="Sumber dana"><input name="fundingSource" className="input" placeholder="APBN / APBD / ekuitas / sindikasi" /></Field>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-[12px] font-semibold text-navy-900">3. Struktur pembiayaan</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Produk indikatif">
                  <select name="product" className="input">
                    {Object.entries(PRODUCT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Nilai indikatif (Rp)"><input name="amount" type="number" min={1} className="input" placeholder="150000000000" required /></Field>
                <Field label="Probabilitas (%)"><input name="probability" type="number" min={0} max={100} defaultValue={30} className="input" /></Field>
                <Field label="Target closing"><input name="targetCloseDate" type="date" className="input" required defaultValue={new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10)} /></Field>
                <Field label="Kategori pembiayaan">
                  <select name="financingCategory" className="input" defaultValue="INVESTASI">
                    {Object.entries(FINANCING_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Jenis kontrak">
                  <select name="contractType" className="input" defaultValue="KI">
                    {Object.entries(CONTRACT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Skema">
                  <select name="financingScheme" className="input" defaultValue="CONVENTIONAL">
                    {Object.entries(FINANCING_SCHEME_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Jenis akad (bila syariah)">
                  <select name="akadType" className="input" defaultValue="MURABAHAH">
                    {Object.entries(AKAD_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </Field>
                <Field label="Sumber prospek"><input name="source" className="input" placeholder="Referral / tender / relationship" defaultValue="Relationship existing" /></Field>
                <Field label="Catatan kebutuhan"><input name="notes" className="input" placeholder="Tujuan fasilitas, struktur indikatif…" /></Field>
                <div className="flex flex-wrap items-center gap-4 text-[12px] text-slate-600 sm:col-span-2">
                  <label className="flex items-center gap-1.5"><input type="checkbox" name="isTakeOver" /> Take over</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" name="isRestructuring" /> Restrukturisasi</label>
                </div>
              </div>
            </div>

            <button className="btn-primary">Simpan prospek</button>
          </form>
        </details>
      ) : null}

      <div className="scroll-thin -mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
        {COLUMNS.map((col) => {
          const list = opps.filter((o) => o.stage === col);
          const value = list.reduce((s, o) => s + o.expectedAmount, 0);
          return (
            <div key={col} className="w-[268px] shrink-0">
              <div className="mb-2 flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <Badge tone={col === "WON" ? "emerald" : col === "LOST" ? "rose" : "navy"}>{PIPELINE_LABEL[col]}</Badge>
                  <span className="text-[11px] text-slate-400">{list.length}</span>
                </div>
                <span className="text-[11px] font-medium text-slate-500">{fmtShort(value)}</span>
              </div>
              <div className="space-y-2 rounded-xl bg-slate-100/70 p-2">
                {list.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-[11px] text-slate-400">Kosong</div>
                ) : (
                  list.map((o) => {
                    const borrower = db.borrowers.find((b) => b.id === o.borrowerId)!;
                    const owner = db.users.find((u) => u.id === o.ownerId);
                    const converted = db.applications.find((a) => a.opportunityId === o.id);
                    const overdue = daysUntil(o.targetCloseDate) < 0 && !["WON", "LOST"].includes(o.stage);
                    return (
                      <div key={o.id} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[12.5px] font-semibold leading-snug text-navy-950">{borrower.name}</p>
                          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-slate-500">{o.probability}%</span>
                        </div>
                        <p className="mt-0.5 text-[10.5px] text-slate-400">{o.code} · {PRODUCT_LABEL[o.product]}</p>
                        <p className="mt-0.5 line-clamp-1 text-[10.5px] font-medium text-slate-600">{o.projectName}</p>
                        <p className="text-[10px] text-slate-400">{FINANCING_CATEGORY_LABEL[o.financingCategory]} · {CONTRACT_TYPE_LABEL[o.contractType]} · {FINANCING_SCHEME_LABEL[o.financingScheme]}{o.akadType ? ` · ${AKAD_LABEL[o.akadType]}` : ""}</p>
                        <p className="mt-2 text-[15px] font-semibold tracking-tight text-navy-900">{fmtShort(o.expectedAmount)}</p>
                        <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-slate-500">
                          <span>{owner?.name.split(" ")[0]}</span>
                          <span className={overdue ? "font-medium text-rose-600" : ""}>{fmtDate(o.targetCloseDate)}</span>
                        </div>
                        {o.notes ? <p className="mt-2 line-clamp-2 text-[10.5px] leading-relaxed text-slate-400">{o.notes}</p> : null}
                        {canEdit ? (
                          <p className="mt-1.5">
                            <Link href={`/borrowers/${borrower.id}`} className="text-[10.5px] font-medium text-navy-600 hover:underline">
                              Profil debitur{profileCompleteness(borrower).ok ? "" : " · lengkapi data SLIK"}
                            </Link>
                          </p>
                        ) : null}
                        {canEdit && !["WON", "LOST"].includes(o.stage) ? (
                          <form action={moveOpportunity} className="mt-2.5 flex gap-1.5 border-t border-slate-100 pt-2.5">
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="returnTo" value="/pipeline" />
                            <select name="stage" defaultValue={o.stage} className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10.5px] text-slate-600">
                              {COLUMNS.map((c) => <option key={c} value={c}>{PIPELINE_LABEL[c]}</option>)}
                            </select>
                            <button className="rounded-md bg-navy-800 px-2 py-1 text-[10.5px] font-medium text-white">Pindah</button>
                          </form>
                        ) : null}
                        {converted ? (
                          <Link href={`/applications/${converted.id}`} className="mt-2 block rounded-md bg-emerald-50 px-2 py-1.5 text-center text-[10.5px] font-medium text-emerald-700">
                            Pengajuan {converted.code} →
                          </Link>
                        ) : canEdit && ["PROPOSAL", "NEGOTIATION", "WON"].includes(o.stage) ? (
                          <form action={convertOpportunity} className="mt-2">
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="returnTo" value="/pipeline" />
                            <button className="w-full rounded-md border border-brass-400 bg-brass-400/10 px-2 py-1.5 text-[10.5px] font-semibold text-brass-600 hover:bg-brass-400/20">
                              Jadikan pengajuan kredit
                            </button>
                          </form>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>
      {opps.length === 0 ? <Empty title="Belum ada prospek" hint="Tambahkan prospek untuk memulai proses origination." /> : null}
    </>
  );
}
