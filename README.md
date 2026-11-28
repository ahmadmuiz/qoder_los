# NusaLOS — Loan Origination System

Aplikasi demonstrasi **Loan Origination System** untuk kredit korporasi, BUMN, dan pemerintah daerah. Fokus pada proses administratif: pencatatan pipeline, profil debitur SLIK, evaluasi kredit, pemeriksaan dokumen, persetujuan berjenjang (DoA), delegasi, pengikatan legal dan CP, pembentukan limit per transaksi, serta pencairan dengan maker–checker yang dijembatani ke Loan Management System (LMS).

Kalkulasi angsuran, bunga, dan amortisasi **tidak** dilakukan di sini — tanggung jawab LMS, dihubungkan melalui antarmuka idempotent (transactional outbox).

## Fitur utama

- **Pipeline dan master nasabah** — prospek dengan profil proyek dan struktur pembiayaan; data debitur dapat dilengkapi sebelum konversi.
- **Profil SLIK OJK** — bentuk badan hukum, jenis kepemilikan, kategori debitur, skala usaha, KBLI, NPWP/NIB, pemegang saham, dan UBO.
- **Fasilitas multi-transaksi** — plafon utama (TRX 1) dengan sub-limit BG/LC/KMK; setiap transaksi memiliki limit, tanggal, dan sisa sendiri.
- **Persetujuan berjenjang** — matriks DoA berbasis segmen, nilai, dan grade; kuorum, delegasi, SLA, dan tanda tangan "ATAS NAMA".
- **Gate kepatuhan** — kelengkapan dokumen, pengikatan legal, CP wajib, dan kelengkapan profil SLIK sebelum konversi.
- **Pencairan maker–checker** — pemilihan transaksi, sisa limit per transaksi, outbox idempotent, dan ACK yang memperbarui outstanding.
- **Jejak audit** — setiap mutasi tercatat; laporan, notifikasi, dan tugas per peran.

## Menjalankan

```bash
npm install
npm run seed     # membentuk data/los.json (dataset demo)
npm run dev      # http://localhost:4310
```

Perintah lain:

```bash
npm run typecheck   # tsc --noEmit
npm run build       # build produksi
npm run start       # menjalankan hasil build pada port 4310
```

Tidak ada basis data eksternal. Seluruh data demo dihasilkan `scripts/seed.ts` ke `data/los.json`; jalankan `npm run seed` untuk mengembalikan kondisi awal.

## Login demo

Buka `/login` dan pilih identitas (mock SSO, tanpa kata sandi). Alur demo yang disarankan:

| Identitas | Peran | Cocok untuk |
|-----------|-------|-------------|
| Budi Hartono | RM | Pipeline, prospek baru, profil debitur, pencairan |
| Rina Kusuma | RM (Public Sector & SOE) | Pengajuan municipal dan BUMN |
| Aditya Pratama / Maya Sari | Analis Kredit | Dokumen, rating, memo, siap persetujuan |
| Hendra Wijaya | Kepala Kredit | Kirim persetujuan, delegasi |
| Rudi Santoso | Komite Kredit | Menerima delegasi; tanda tangan "ATAS NAMA" |
| Anton Nugroho | Legal & Dokumentasi | Pengikatan, register akta, CP |
| Fitri Handayani | Operasional Kredit | Book limit per transaksi, verifikasi/approve pencairan, Interface LMS |
| Sari Wulandari | Administrator | Pengguna, delegasi, matriks DoA, master dokumen |

## Navigasi

Sidebar dibagi empat grup. Item Administrasi tampil sesuai peran.

| Grup | Menu | Rute | Cakupan |
|------|------|------|---------|
| Operasional | Dashboard | `/` | Ringkasan portofolio, tugas, dan SLA |
| | Pipeline | `/pipeline` | Kanban prospek; kartu memuat proyek, kategori, kontrak, skema, akad, dan tautan **Profil debitur** |
| | Pengajuan Kredit | `/applications` | Daftar dan pencarian pengajuan |
| | Tugas Saya | `/tasks` | Tugas persetujuan dan delegasi |
| Dokumentasi & Limit | Legal & CP | `/legal` | Antrean pengikatan dan pemenuhan syarat |
| | Limit & Fasilitas | `/limits` | Buku limit per transaksi |
| | Pencairan | `/disbursements` | Instruksi pencairan maker–checker |
| | Interface LMS | `/interfaces` | Antrean outbox, kirim, ACK, retry |
| Insight | Laporan | `/reports` | Portofolio, SLA, dan produktivitas |
| | Pengetahuan | `/knowledge` | Ringkasan knowledge base dan graf |
| Administrasi | Pengguna & Peran | `/admin/users` | ADMIN, AUDITOR |
| | Delegasi Wewenang | `/admin/delegations` | ADMIN, CREDIT_HEAD, AUDITOR |
| | Matriks DoA | `/admin/doa` | Semua peran (lihat dan simulasi) |
| | Master Dokumen | `/admin/templates` | ADMIN, AUDITOR, LEGAL, ANALYST |
| | Audit Trail | `/admin/audit` | ADMIN, AUDITOR, COMPLIANCE, CREDIT_HEAD |

**Master nasabah** (`/borrowers/[id]`) bukan item sidebar; halaman ini dibuka dari tautan **Profil debitur** pada kartu pipeline atau dari tab Profil Debitur pengajuan.

Detail pengajuan memiliki sepuluh tab: Ringkasan, Profil Debitur, Fasilitas, Evaluasi Kredit, Dokumen, Persetujuan, Legal & CP, Limit, Pencairan, dan Jejak Audit.

## Alur demo

1. **Budi (RM) — catat prospek.** Di **Pipeline**, buka formulir prospek tiga bagian: debitur lama/baru, profil proyek, dan struktur pembiayaan. Kartu prospek menampilkan nama proyek, kategori, jenis kontrak, skema, akad, dan tautan profil.
2. **Lengkapi profil SLIK.** Klik **Profil debitur** pada kartu → `/borrowers/[id]`. Isi identitas dan klasifikasi, lalu tambah pemegang saham beserta porsi dan penanda pengendali (UBO). Panel **Kesiapan profil SLIK** menunjukkan total kepemilikan dan field yang kurang.
3. **Konversi dengan gate profil.** Pindahkan prospek ke **WON**, lalu klik **Konversi**. Bila profil belum lengkap, server menolak dengan daftar field; setelah total saham 100% dan UBO terisi, konversi membentuk pengajuan `DRAFT` beserta fasilitas dan checklist dokumen.
4. **Review hingga persetujuan.** Aditya (ANALYST) memverifikasi dokumen, menjalankan rating, dan menyusun memo; Hendra dan Komite menandatangani sesuai matriks DoA. Rudi dapat menandatangani atas nama Hendra melalui delegasi.
5. **Legal dan limit per transaksi.** Anton mencatat akta dan memenuhi CP. Fitri (OPS) membukukan limit per transaksi: plafon utama lebih dulu, baru sub-limit. Tab **Limit** menampilkan plafon, utilisasi, outstanding, sisa, tanggal aktivasi, masa tersedia, target pencairan, grace, dan akad.
6. **Pencairan dan ACK LMS.** Budi mengajukan pencairan dengan memilih transaksi (sisa limit per transaksi ditampilkan). Fitri memverifikasi, penyetuju berbeda orang menyetujui, lalu pesan dikirim di **Interface LMS**. ACK menambah utilisasi dan outstanding serta mengisi tanggal penarikan pertama.

### Profil SLIK dan master nasabah

- Field utama: nama dan grup usaha, NPWP/NIB, bentuk badan hukum, jenis kepemilikan, kategori debitur, skala usaha, status, KBLI/industri, alamat, segmen, dan rating eksternal.
- Pemegang saham menyimpan nama, tipe (individu/badan hukum/pemerintah), porsi, negara, dan penanda pengendali.
- Konversi prospek hanya berjalan bila `profileCompleteness()` terpenuhi: field wajib terisi, minimal satu pemegang saham, total kepemilikan 99–101%, dan minimal satu UBO.
- Profil dapat diubah sebelum konversi—tanpa harus membuat pengajuan—tetapi hanya oleh ADMIN atau RM pemilik prospek/pengajuan; RM lain melihat halaman baca-saja. Setiap perubahan tercatat pada audit (`PROFILE_UPDATE`, `SHAREHOLDER_ADD/UPDATE/REMOVE`).

### Fasilitas multi-transaksi dan limit per transaksi

- Fasilitas menyimpan `transactionNo`, `isMain`, dan `subLimitOf`. Plafon utama adalah TRX 1; sub-limit menunjuk fasilitas induk dan boleh memiliki jenis kontrak berbeda (mis. plafon KMK dengan sub-limit BG).
- Setiap fasilitas memiliki nominal, tenor, masa tersedia, grace period, tanggal mulai penarikan, target pencairan, kewajiban asuransi, serta atribut kontrak: `contractType`, `financingCategory`, `financingScheme`, dan `akadType`.
- Limit dibukukan per fasilitas/transaksi. Prasyarat: pengikatan legal `SIGNED`/`REGISTERED`, CP wajib tertutup, belum ada limit aktif untuk fasilitas itu, dan sub-limit menunggu plafon utama `ACTIVE`.
- Utilisasi dan outstanding hanya berubah saat ACK LMS. Pencairan memilih transaksi dan dibatasi sisa limit transaksi tersebut.

Contoh dataset `LA-2026-0003` (PT Agro Lestari Mandiri):

| Transaksi | Jenis | Plafon | Utilisasi | Outstanding | Sisa |
|-----------|-------|--------|-----------|-------------|------|
| TRX 1 (utama) | KMK revolving | Rp 100 M | Rp 40 M | Rp 40 M | Rp 60 M |
| TRX 2 (sub-limit) | BG supplier | Rp 20 M | Rp 0 | Rp 0 | Rp 20 M |

`LA-2026-0001` menunjukkan struktur tiga transaksi sebelum pembukuan limit: KI Rp 600 M (utama) + BG Rp 75 M + LC Rp 75 M.

## Peta folder

```
app/                          Rute App Router
  (console)/                  Halaman setelah login
    borrowers/[id]/           Master nasabah: profil SLIK, pemegang saham, hubungan
  login/                      Mock SSO
components/                   Shell, navigasi, UI primitives
lib/
  actions.ts                  Server Actions (semua mutasi)
  queries.ts                  Query baca (tugas, SLA, portofolio)
  workflow.ts                 Domain murni (rasio, rating, matriks DoA, gate SLIK)
  auth.ts                     Sesi, peran, delegasi, cakupan data
  db.ts                       JSON store atomik, sequence, mutasi
  types.ts                    Model domain
  labels.ts                   Label & format Indonesia
scripts/
  seed.ts                     Dataset demo
  md2docx.py                  Ekspor BRD/TRD/FSD ke Word
  build_deck.py               Materi presentasi PowerPoint
  build_knowledge_graph.mjs   Graf pengetahuan (JSON + Mermaid)
data/                         Dataset runtime (los.json dihasilkan seed, tidak di-commit)
docs/                         BRD, TRD, FSD, knowledge base
deliverables/                 Word & PowerPoint
```

## Dataset demo

Seed membentuk 14 pengguna (9 peran), 9 prospek, 7 pengajuan pada seluruh status kunci, 61 dokumen, 2 limit transaksi aktif (KMK Rp 100 M + sub-limit BG Rp 20 M), 4 pesan outbox, dan 1 delegasi aktif Kepala Kredit kepada Rudi Santoso. Profil SLIK seluruh debitur sudah lengkap dengan pemegang saham dan UBO.

## Dokumentasi

- [BRD](docs/brd.md) · [TRD](docs/trd.md) · [FSD](docs/fsd.md)
- Versi Word: `deliverables/BRD-NusaLOS.docx`, `TRD-NusaLOS.docx`, `FSD-NusaLOS.docx` (sampul + daftar isi)
- Presentasi: `deliverables/NusaLOS-Presentation.pptx` (18 slide, termasuk profil SLIK dan fasilitas multi-transaksi)
- Knowledge base pengembang: [docs/knowledge/README.md](docs/knowledge/README.md)
- Graf pengetahuan: [docs/knowledge/knowledge-graph.md](docs/knowledge/knowledge-graph.md)

## Catatan

Lingkungan ini adalah demonstrasi. Identitas, sesi, lampiran dokumen, dan acknowledgment LMS disimulasikan. Untuk jalur produksi (PostgreSQL, SSO, object storage, broker pesan), lihat TRD §13 dan halaman roadmap pada presentasi.
