import Link from "next/link";
import { readDB } from "@/lib/db";
import { ROLE_LABEL, STATUS_LABEL } from "@/lib/labels";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

const MODULES: Array<[string, string, string]> = [
  ["Pipeline", "/pipeline", "Prospek, kualifikasi, konversi menjadi pengajuan kredit"],
  ["Pengajuan", "/applications", "Workspace pengajuan: fasilitas, evaluasi, dokumen, persetujuan, legal, limit, pencairan"],
  ["Tugas", "/tasks", "Antrean tanda tangan berdasarkan peran & delegasi"],
  ["Legal & CP", "/legal", "Pengikatan dokumen dan pemenuhan conditions precedent"],
  ["Limit", "/limits", "Pembukuan limit dan sinkronisasi LMS"],
  ["Pencairan", "/disbursements", "Maker–checker instruksi pencairan"],
  ["Interface LMS", "/interfaces", "Antrian outbox, kontrak API, retry"],
  ["Laporan", "/reports", "Volume, konversi, siklus, SLA, utilisasi"],
  ["Administrasi", "/admin/doa", "Pengguna, delegasi, matriks DoA, master dokumen, audit"],
];

export default async function KnowledgePage() {
  const db = readDB();
  return (
    <>
      <PageHeader title="Pengetahuan sistem" subtitle="Referensi cepat arsitektur, alur, peran, dan kontrak integrasi NusaLOS" />

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <Card>
            <CardHeader title="Peta modul" subtitle="Satu workspace pengajuan menjadi pusat seluruh aktivitas administratif" />
            <div className="divide-y divide-slate-100">
              {MODULES.map(([name, href, desc]) => (
                <div key={name} className="flex items-start gap-3 px-5 py-3">
                  <Link href={href} className="w-28 shrink-0 text-[12.5px] font-semibold text-navy-800 hover:underline">{name}</Link>
                  <p className="text-[12px] text-slate-600">{desc}</p>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="Alur status pengajuan" subtitle="State machine yang ditegakkan oleh server action" />
            <div className="card-pad">
              <div className="flex flex-wrap items-center gap-1.5">
                {["DRAFT", "SUBMITTED", "CREDIT_REVIEW", "READY_FOR_APPROVAL", "IN_APPROVAL", "APPROVED", "LEGAL_BINDING", "LIMIT_ESTABLISHED", "CLOSED"].map((s, i, arr) => (
                  <span key={s} className="flex items-center gap-1.5">
                    <Badge tone={s === "APPROVED" ? "emerald" : s === "IN_APPROVAL" ? "violet" : "navy"}>{STATUS_LABEL[s as keyof typeof STATUS_LABEL]}</Badge>
                    {i < arr.length - 1 ? <span className="text-slate-300">→</span> : null}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
                Cabang: RETURNED (revisi, dapat dikirim ulang), REJECTED (final), CANCELLED. Setiap transisi menulis audit trail dan notifikasi.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Aturan proses penting" />
            <div className="card-pad prose-doc">
              <h3>Gerbang kelengkapan</h3>
              <ul>
                <li>Pengajuan hanya dapat diteruskan ke persetujuan bila seluruh dokumen wajib terverifikasi, rating tersedia, memo kredit tersusun.</li>
                <li>Segmen pemerintah daerah menambahkan dokumen publik (APBD/Perda, persetujuan DPRD, LPSE, konfirmasi SKPD) dan clearance Kepatuhan.</li>
              </ul>
              <h3>Persetujuan</h3>
              <ul>
                <li>Jalur dibuat otomatis dari matriks DoA: nominal, segmen, grade risiko, serta eskalasi grade ≥ 7.</li>
                <li>Tanda tangan dapat dilakukan pejabat pengganti melalui delegasi aktif dengan batas nominal.</li>
                <li>Penolakan/pengembalian menghentikan sisa tahap pada siklus berjalan.</li>
              </ul>
              <h3>Limit & pencairan</h3>
              <ul>
                <li>Limit hanya dibentuk setelah perjanjian ditandatangani dan seluruh CP wajib terpenuhi.</li>
                <li>Pencairan menggunakan maker–checker; pengiriman ke LMS melalui outbox idempotent.</li>
                <li>LOS tidak menghitung jadwal angsuran; kalkulasi tersebut milik LMS.</li>
              </ul>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Peran & wewenang" />
            <ul className="divide-y divide-slate-100">
              {(Object.keys(ROLE_LABEL) as Array<keyof typeof ROLE_LABEL>).map((r) => (
                <li key={r} className="flex items-center justify-between px-5 py-2.5">
                  <span className="text-[12px] text-slate-700">{ROLE_LABEL[r]}</span>
                  <span className="text-[10.5px] text-slate-400">{db.users.filter((u) => u.role === r).length} pengguna</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Arsitektur" />
            <div className="card-pad text-[11.5px] leading-relaxed text-slate-600">
              <p>Next.js App Router + TypeScript. Mutasi melalui server actions dengan kontrol peran dan delegasi; penyimpanan dokumen-database (JSON) untuk demo, dengan skema relasional pada dokumen TRD.</p>
              <p className="mt-2">Integrasi LMS memakai transactional outbox sehingga perubahan status tidak pernah hilang meski gateway gagal.</p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Dokumentasi proyek" />
            <ul className="space-y-1.5 px-5 py-4 text-[11.5px] text-slate-600">
              <li>BRD — kebutuhan bisnis &amp; ruang lingkup</li>
              <li>TRD — arsitektur, data model, API, keamanan</li>
              <li>FSD — spesifikasi fungsi per modul &amp; aturan</li>
              <li>Knowledge graph &amp; dev log — folder <span className="font-mono">docs/knowledge</span></li>
              <li>Materi presentasi — <span className="font-mono">deliverables/NusaLOS-Presentation.pptx</span></li>
            </ul>
          </Card>

          <Card>
            <CardHeader title="Menguji demo" />
            <ol className="list-decimal space-y-1 px-8 py-4 text-[11.5px] text-slate-600">
              <li>Masuk sebagai Budi (RM) — buat prospek, konversi.</li>
              <li>Sebagai Aditya (Analis) — hitung rating, susun memo, verifikasi dokumen.</li>
              <li>Sebagai Rudi (Komite, delegasi Kepala Kredit) — tanda tangan atas nama.</li>
              <li>Sebagai Anton (Legal) — tanda tangani perjanjian, penuhi CP.</li>
              <li>Sebagai Fitri (Ops) — bukukan limit, proses antrian LMS.</li>
            </ol>
          </Card>
        </div>
      </div>
    </>
  );
}
