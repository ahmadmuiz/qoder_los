# NusaLOS — Loan Origination System

Aplikasi demonstrasi **Loan Origination System** untuk kredit korporasi, BUMN, dan pemerintah daerah. Fokus pada proses administratif: pencatatan pipeline, evaluasi kredit, pemeriksaan dokumen, persetujuan berjenjang (DoA), delegasi, pengikatan legal dan CP, pembentukan limit, serta pencairan dengan maker–checker yang dijembatani ke Loan Management System (LMS).

Kalkulasi angsuran, bunga, dan amortisasi **tidak** dilakukan di sini — tanggung jawab LMS, dihubungkan melalui antarmuka idempotent (transactional outbox).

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

Tidak ada basis data eksternal. Seluruh data demo berada di `data/los.json`; jalankan `npm run seed` untuk mengembalikan kondisi awal.

## Login demo

Buka `/login` dan pilih identitas (mock SSO, tanpa kata sandi). Alur demo yang disarankan:

1. **Budi Hartono (RM)** — lihat pipeline dan pengajuan miliknya.
2. **Rudi Santoso (Komite)** — delegasi aktif dari Kepala Kredit; lihat banner "Bertindak sebagai pejabat pengganti" dan tanda tangan "ATAS NAMA".
3. **Fitri Handayani (Operasional)** — setujui pencairan (checker), lalu kirim antrian di **Interface LMS**.
4. **Anton Nugroho (Legal)** — catat pengikatan dan penuhi CP.
5. **Sari Wulandari (Admin)** — pengguna, delegasi, aturan DoA, simulator matriks.

## Peta folder

```
app/                      Rute App Router
  (console)/              Halaman setelah login
  login/                  Mock SSO
components/               Shell, UI primitives
lib/
  actions.ts              Server Actions (semua mutasi)
  queries.ts              Query baca (tugas, SLA, portofolio)
  workflow.ts             Domain murni (rasio, rating, matriks DoA, gate)
  auth.ts                 Sesi, peran, delegasi, cakupan data
  db.ts                   JSON store atomik, sequence, mutasi
  types.ts                Model domain
  labels.ts               Label & format Indonesia
scripts/
  seed.ts                 Dataset demo
  md2docx.py              Ekspor BRD/TRD/FSD ke Word
  build_deck.py           Materi presentasi PowerPoint
  build_knowledge_graph.mjs  Graf pengetahuan (JSON + Mermaid)
data/los.json             Data demo
docs/                     BRD, TRD, FSD, knowledge base
deliverables/             Word & PowerPoint
```

## Dokumentasi

- [BRD](docs/brd.md) · [TRD](docs/trd.md) · [FSD](docs/fsd.md)
- Versi Word: `deliverables/BRD-NusaLOS.docx`, `TRD-NusaLOS.docx`, `FSD-NusaLOS.docx` (sampul + daftar isi)
- Presentasi: `deliverables/NusaLOS-Presentation.pptx` (18 slide)
- Knowledge base pengembang: [docs/knowledge/README.md](docs/knowledge/README.md)
- Graf pengetahuan: [docs/knowledge/knowledge-graph.md](docs/knowledge/knowledge-graph.md)

## Catatan

Lingkungan ini adalah demonstrasi. Identitas, sesi, lampiran dokumen, dan acknowledgment LMS disimulasikan. Untuk jalur produksi (PostgreSQL, SSO, object storage, broker pesan), lihat TRD §13 dan halaman roadmap pada presentasi.
