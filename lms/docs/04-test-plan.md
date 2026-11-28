---
title: LMS Nusantara — Test Plan dan Hasil
subtitle: Matriks uji engine, API, integrasi, dan UI smoke
doc_id: LMS-TEST-001
version: 1.1
date: 28 November 2026
classification: Internal — Lingkungan Demonstrasi
---

# 1. Strategi

- **Engine test** deterministik tanpa server: formula, tanggal, pembulatan, lifecycle.
- **API test**: kontrak HTTP, validasi, idempotensi, error, integrasi LOS, report.
- **UI smoke test**: dashboard, fasilitas, drawdown, schedule, lifecycle, report.
- **Integrasi LOS end-to-end**: limit booking dan pencairan dari UI LOS dengan gateway LMS aktif, termasuk persistensi referensi dan schedule.

Perintah:

```bash
npm run lms:test        # engine + API
npm run lms:typecheck
```

Hasil terakhir: **engine 36/36 lulus, API 12/12 lulus, TypeScript bersih**.

# 2. Engine test (`lms/tests/engine.test.ts`)

Pokok uji: Rp 120.000.000, value date 15 Feb 2026, rate 10,5%, kecuali dinyatakan lain.

| ID | Skenario | Ekspektasi | Status |
|---|---|---|---|
| ENG-01 | ACT/360 menghitung bunga aktual | Bunga = 1.050.000 | Lulus |
| ENG-02 | ACT/365 memakai denominator 365 | Bunga aktual/365 | Lulus |
| ENG-03 | 30/360 menormalkan bulan 30 hari | Days = 30; bunga = 1.050.000 | Lulus |
| ENG-04 | Annuity menutup pokok dan membentuk 12 angsuran | Closing terakhir 0; Σ principal = pokok | Lulus |
| ENG-05 | Effective dengan pokok kuartalan | Principal hanya di bulan 3, 6, 9, 12 | Lulus |
| ENG-06 | Flat memakai pokok awal, effective memakai sisa pokok | Bunga flat konstan; effective menurun | Lulus |
| ENG-07 | Bullet melunasi pokok di maturity | Principal 0 sampai periode akhir | Lulus |
| ENG-08 | Balloon menahan porsi pokok sampai akhir | Principal terakhir = balloon + sisa amortisasi | Lulus |
| ENG-09 | Grace pokok menunda principal | Tidak ada principal di masa grace; bunga tetap | Lulus |
| ENG-10 | Full moratorium mengapitalisasi bunga | Tidak ada kas saat grace; pokok schedule naik | Lulus |
| ENG-11 | Full moratorium tanpa kapitalisasi | Bunga grace ditagih pada periode pertama setelah grace | Lulus |
| ENG-12 | Floating rate menjumlahkan base dan margin | Effective rate = base + margin | Lulus |
| ENG-13 | Refloat mengubah sisa schedule tanpa mengubah baris lunas | Baris PAID tetap; event REFLOAT | Lulus |
| ENG-14 | Restrukturisasi memperpanjang tenor dari outstanding | Future rows CANCELLED; maturity bergeser | Lulus |
| ENG-15 | Standstill menunda jatuh tempo dan mengapitalisasi bunga | Tidak ada due selama standstill; outstanding naik | Lulus |
| ENG-16 | Write-off penuh menghentikan schedule | Outstanding 0; future CANCELLED; status WRITTEN_OFF | Lulus |
| ENG-17 | Pembayaran parsial mengalokasikan bunga lebih dahulu | Status PARTIAL; sisa dapat dibayar | Lulus |
| ENG-18 | Pembayaran ganda ditolak | HTTP 409 untuk periode PAID | Lulus |
| ENG-19 | Validasi tenor dan annuity | Tenor tidak habis dibagi frekuensi dan annuity lintas frekuensi ditolak | Lulus |
| ENG-20 | Musyarakah memerlukan proyeksi laba | Validasi 422 tanpa `projectedProfitPerPeriod` | Lulus |
| ENG-21 | First due date override dihormati | Schedule dimulai dari tanggal override | Lulus |
| ENG-22 | Periode terakhir selalu menutup pokok | Σ principalDue = amount; closing akhir 0 | Lulus |
| ENG-23 | Schedule memakai tanggal kalender konsisten | Tanggal tidak bergeser oleh timezone | Lulus |
| ENG-24 | Frekuensi bulanan dan kuartalan | Jumlah periode sesuai frekuensi | Lulus |

# 3. API dan integrasi (`lms/tests/api.test.ts`)

| ID | Skenario | Ekspektasi | Status |
|---|---|---|---|
| API-01 | Health dan HTML shell | `200` JSON health; halaman utama HTML | Lulus |
| API-02 | Fasilitas: create, idempotency, list | `201`; `externalRef` sama tidak menduplikasi | Lulus |
| API-03 | Drawdown membuat schedule dan mengunci plafon | Schedule terbentuk; overdraw ditolak | Lulus |
| API-04 | Simulasi engine tanpa menyimpan | `200`; jumlah fasilitas tetap | Lulus |
| API-05 | Pembayaran dan konflik periode lunas | Pembayaran tersimpan; pembayaran ulang `409` | Lulus |
| API-06 | Refloating | Sisa schedule berubah; event REFLOAT | Lulus |
| API-07 | Restrukturisasi | `newRate` diterapkan; future rows CANCELLED | Lulus |
| API-08 | Standstill dengan kapitalisasi | Outstanding naik; maturity bergeser | Lulus |
| API-09 | Write-off penuh | Status WRITTEN_OFF; outstanding 0 | Lulus |
| API-10 | Seluruh report dan CSV | Portfolio, maturity, cashflow, due, lifecycle; CSV valid | Lulus |
| API-11 | Integrasi LOS limit booking dan disbursement | Idempoten; retry tidak menggandakan; `limitRef` tidak dikenal `404` | Lulus |
| API-12 | Validasi, 404, dan halaman detail HTML | Envelope error konsisten; halaman detail `200` | Lulus |

# 4. Integrasi LOS end-to-end (manual, 28 Nov 2026)

Skenario dijalankan pada LOS `:4310` dengan `LMS_API_URL=http://127.0.0.1:4311`.

| ID | Langkah | Ekspektasi | Hasil |
|---|---|---|---|
| E2E-01 | Bukukan limit LA-2026-0004 (BG Rp 45 M) sebagai OPS/Admin | Outbox `LIMIT_BOOKING` QUEUED | Lulus |
| E2E-02 | Kirim limit booking ke LMS | LMS membuat `FAC-2026-0006`; LOS menyimpan `lmsRef` | Lulus |
| E2E-03 | RM mengajukan pencairan Rp 5 M; OPS verifikasi; Head menyetujui | Status `CHECKED` lalu `APPROVED`; outbox QUEUED | Lulus |
| E2E-04 | Kirim instruksi pencairan ke LMS | LMS membuat `DD-2026-0007` dengan schedule 24 periode | Lulus |
| E2E-05 | Periksa LOS | Pencairan ACKNOWLEDGED; `lmsTxnId`, `lmsScheduleUrl` terisi; utilised/outstanding +Rp 5 M | Lulus |
| E2E-06 | Buka tautan jadwal dari tabel pencairan | Schedule JSON LMS tampil | Lulus |
| E2E-07 | Mode simulasi tanpa `LMS_API_URL` | ACK lokal dan referensi simulasi tetap berjalan | Lulus |

# 5. UI smoke

| ID | Halaman | Ekspektasi | Status |
|---|---|---|---|
| UI-01 | Dashboard | KPI, maturity bucket, cashflow, due list tanpa overflow | Lulus |
| UI-02 | Fasilitas | Daftar, form create, validasi terbaca | Lulus |
| UI-03 | Detail fasilitas | Drawdown list, form create, sisa plafon | Lulus |
| UI-04 | Detail drawdown | Schedule lengkap, summary, grace terlihat | Lulus |
| UI-05 | Aksi lifecycle | Form refloat/restructure/standstill/write-off dengan konfirmasi | Lulus |
| UI-06 | Report | Tabel portfolio, maturity, cashflow, due, lifecycle; CSV | Lulus |
| UI-07 | Kontrak API | Endpoint, header, contoh payload tampil | Lulus |

# 6. Exit criteria

- Seluruh engine test dan API test lulus.
- Integrasi LOS end-to-end menghasilkan referensi LMS yang tersimpan dan schedule yang dapat diakses.
- UI utama dapat dibuka dan aksi inti berhasil.
- Tidak ada error TypeScript.
