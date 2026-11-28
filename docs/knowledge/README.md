# Knowledge Base Pengembang — NusaLOS

Kumpulan catatan teknis yang menjadi **memory base** dan referensi review/pengujian. Dokumen ini menjelaskan apa yang dibangun, mengapa keputusan diambil, dan bagaimana memverifikasinya — bukan sekadar daftar fitur.

## Cara memakai

| Jika Anda… | Baca |
|------------|------|
| Baru bergabung | Dokumen ini → `01-arsitektur.md` → `03-alur-proses.md` |
| Menambah fitur/aksi | `02-model-data.md`, `04-mesin-persetujuan.md`, `09-review-checklist.md` |
| Mengerjakan integrasi | `05-integrasi-lms.md` |
| Audit/keamanan | `06-keamanan-audit.md`, `10-glosarium.md` |
| Menguji rilis | `08-test-plan.md`, `lms/docs/04-test-plan.md` |
| Mengerjakan engine/jadwal LMS | `lms/README.md`, `lms/docs/` |
| Mencari jejak keputusan | `07-devlog.md` |

## Daftar dokumen

1. [Arsitektur dan pola implementasi](01-arsitektur.md) — runtime Next.js, Server Actions, store JSON, flash, konvensi.
2. [Model data dan invarian](02-model-data.md) — entitas, relasi, status, aturan yang dijaga kode.
3. [Alur proses end-to-end](03-alur-proses.md) — pipeline hingga pencairan beserta fungsi yang dieksekusi.
4. [Mesin persetujuan dan delegasi](04-mesin-persetujuan.md) — matriks DoA, kuorum, SLA, kasus tepi.
5. [Integrasi LMS](05-integrasi-lms.md) — outbox, idempotensi, acknowledgment LIVE/simulasi, retry, kontrak API LMS.
6. [Keamanan, peran, dan audit](06-keamanan-audit.md) — sesi, guard, cakupan data, jejak audit.
7. [Log pengembangan](07-devlog.md) — kronologi, keputusan desain, bug yang ditemukan dan diperbaiki.
8. [Rencana dan hasil pengujian](08-test-plan.md) — 34 skenario UAT, bukti eksekusi, prosedur regresi.
9. [Checklist review](09-review-checklist.md) — hal yang wajib diperiksa sebelum merge.
10. [Glosarium](10-glosarium.md) — istilah bisnis dan teknis.

Graf pengetahuan: [knowledge-graph.md](knowledge-graph.md) (Mermaid) dan [knowledge-graph.json](knowledge-graph.json) (mesin). Bangun ulang dengan `node scripts/build_knowledge_graph.mjs`.

## Prinsip yang tidak boleh dilanggar

1. Mutasi hanya melalui Server Action di `lib/actions.ts`; jangan menulis `data/los.json` dari komponen.
2. Otorisasi dan validasi gate di server; komponen hanya menyembunyikan tombol.
3. Setiap mutasi menulis `audit()` dalam `mutate()` yang sama.
4. Perubahan status kritis dan pesan outbox berada pada transaksi logis yang sama.
5. Status domain disimpan dalam bahasa Inggris; label tampilan dari `lib/labels.ts`.
6. Aksi yang gagal memakai `flash()` (redirect + `err`), bukan melempar error ke UI.
7. Kode pengajuan/limit/pencairan diambil dari `nextSequence()`; jangan membuat nomor sendiri.

## Basis data demo

`data/los.json` dihasilkan `scripts/seed.ts` (14 pengguna, 9 prospek, 7 pengajuan, 61 dokumen, 2 limit, 4 pesan outbox). `lms/data/lms.json` dihasilkan `lms/scripts/seed.ts` (5 fasilitas, 6 tranche, riwayat lifecycle). Kedua seed menimpa berkas; aman dijalankan berulang. Jangan mengandalkan isi berkas sebagai sumber kebenaran jangka panjang — sumber kebenaran adalah seed.
