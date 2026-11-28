---
title: LMS Nusantara — Business & Functional Requirements
subtitle: Microservice penjadwalan angsuran dan lifecycle pembiayaan korporasi
doc_id: LMS-REQ-001
version: 1.0
date: 28 November 2026
classification: Internal — Lingkungan Demonstrasi
---

# 1. Konteks

NusaLOS menangani origination sampai pembentukan limit dan instruksi pencairan. Perhitungan angsuran, bunga/margin, amortisasi, dan posisi outstanding bukan tanggung jawab LOS. **LMS Nusantara** adalah layanan terpisah yang menjadi sumber kebenaran untuk parameter pembiayaan, tranche/drawdown, jadwal angsuran, pembayaran, dan event siklus hidup pinjaman korporasi.

LMS menerima limit yang sudah dibukukan dari LOS, membentuk jadwal saat tranche dicairkan, dan menyediakan API agar LOS, treasury, finance, risk, serta auditor memakai angka yang sama.

# 2. Tujuan

1. Menyediakan kalkulator parameter pembiayaan korporasi yang eksplisit dan dapat diaudit.
2. Membentuk schedule angsuran per tranche dengan basis hari, periode pokok/bunga, grace, dan rate yang dapat berbeda.
3. Mencatat pembayaran dan posisi outstanding per tranche.
4. Memodelkan refloating, restrukturisasi, standstill, dan write-off tanpa menghapus histori.
5. Menyediakan UI operasional yang mudah dibaca serta report/dashboard portofolio.
6. Menjadi backend jadwal bagi LOS melalui kontrak API yang idempotent.

# 3. Ruang lingkup

## In scope

- Master fasilitas kredit korporasi (plafon, availability, akad, rate, default schedule).
- Tranche/drawdown dengan parameter schedule snapshot.
- Metode amortisasi: annuity, effective/declining, flat, bullet, dan kombinasi principal/interest period berbeda.
- Day count: ACT/360, ACT/365, 30/360.
- Rate fixed dan floating (base rate + margin), refloating.
- Grace pokok (interest-only) dan full moratorium dengan kapitalisasi bunga.
- Pembayaran penuh/parsial per periode, status overdue.
- Restrukturisasi (tenor, rate, grace, metode), standstill, write-off.
- Report portofolio, maturity profile, cashflow, register lifecycle, export CSV.
- REST API untuk integrasi LOS dan simulasi schedule.

## Out of scope (v1)

- General ledger, jurnal akuntansi, dan rekonsiliasi bank.
- Kalkulasi pajak, PPN, dan perpajakan lainnya.
- Market data feed untuk base rate; base rate diinput manual.
- Full syariah revenue-sharing accounting; lihat §10 asumsi.
- Pembayaran otomatis dari core banking; payment dicatat manual/API.
- Multi-currency dan FX revaluation.

# 4. Aktor

| Aktor | Tanggung jawab |
|---|---|
| Credit Operations | Memelihara fasilitas, tranche, schedule, pembayaran, dan lifecycle. |
| Finance/Treasury | Memantau cashflow, maturity, dan posisi outstanding. |
| Risk | Memantau eksposur, restrukturisasi, standstill, write-off. |
| LOS | Mengirim limit booking dan instruksi pencairan melalui API. |
| Auditor | Membaca histori parameter, schedule, dan event tanpa mengubah data. |
| Admin | Mengelola konfigurasi layanan dan API key. |

# 5. Business requirements

| ID | Requirement | Kriteria keberhasilan |
|---|---|---|
| BR-01 | Parameter schedule harus tersimpan per tranche, bukan hanya per fasilitas. | Tranche dengan parameter berbeda pada fasilitas yang sama menghasilkan schedule berbeda dan dapat direproduksi. |
| BR-02 | Semua perhitungan harus deterministik dan dapat diaudit. | Input, versi formula, dan event tersimpan; schedule dapat dibangun ulang dari snapshot. |
| BR-03 | LOS tidak boleh menghitung angsuran. | API LMS mengembalikan schedule; LOS hanya menyimpan referensi LMS. |
| BR-04 | Pencairan berulang membentuk tranche terpisah. | Setiap drawdown memiliki ID, nilai, tanggal, schedule, dan outstanding sendiri. |
| BR-05 | Kondisi kredit harus mengubah schedule tanpa menghapus baris lama. | Refloat/restructure/standstill/write-off menambah event dan mempertahankan baris yang sudah dibayar. |
| BR-06 | Outstanding harus konsisten dengan pembayaran dan write-off. | Outstanding = pokok awal − pokok dibayar − pokok di-write-off. |
| BR-07 | API harus idempotent. | Request ulang dengan idempotency key yang sama tidak membuat duplikat. |
| BR-08 | UI harus dapat dipakai tanpa membaca API. | Semua operasi inti tersedia melalui halaman web. |
| BR-09 | Laporan harus dapat diekspor. | Report utama tersedia sebagai CSV. |
| BR-10 | Zona waktu bisnis adalah Asia/Jakarta; tanggal disimpan sebagai tanggal kalender. | Tidak ada pergeseran tanggal akibat timezone server. |

# 6. Functional requirements

## 6.1 Fasilitas

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-F01 | Membuat fasilitas dengan borrower, contract type, akad, plafon, availability, rate, dan default schedule. | Fasilitas tampil di daftar dan halaman detail. |
| FR-F02 | Menyimpan externalRef unik untuk integrasi LOS. | Request fasilitas dengan externalRef sama mengembalikan record yang sama. |
| FR-F03 | Menampilkan utilisasi fasilitas dari total drawdown aktif. | Utilisasi = Σ drawdown amount; sisa = plafon − utilisasi. |
| FR-F04 | Fasilitas dapat memiliki banyak drawdown. | Detail fasilitas menampilkan seluruh tranche dan total outstanding. |

## 6.2 Drawdown / tranche

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-D01 | Membuat drawdown dengan amount, value date, dan override tenor/schedule. | Schedule terbentuk dan dapat dilihat segera. |
| FR-D02 | Drawdown tidak boleh melebihi sisa plafon fasilitas. | API/UI menolak dengan pesan sisa plafon. |
| FR-D03 | Parameter schedule disalin sebagai snapshot. | Perubahan default fasilitas setelah drawdown tidak mengubah schedule lama. |
| FR-D04 | Biaya upfront (provisi, admin, asuransi) dicatat terpisah dari pokok. | Summary menampilkan gross, fees, net disbursed. |
| FR-D05 | Nilai pokok, bunga, dan total per periode dibulatkan ke rupiah penuh; selisih pembulatan diselesaikan pada periode terakhir. | Σ principalDue = amount; closing period terakhir = 0. |

## 6.3 Kalkulator schedule

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-S01 | Mendukung day count ACT/360, ACT/365, 30/360. | Bunga berbeda sesuai basis untuk pokok, rate, dan tanggal yang sama. |
| FR-S02 | Mendukung fixed dan floating (base + margin). | Effective rate ditampilkan per periode. |
| FR-S03 | Mendukung interest period dan principal period berbeda. | Contoh: bunga bulanan, pokok kuartalan; baris bunga tetap bulanan. |
| FR-S04 | Mendukung annuity, effective, flat, dan bullet. | Total dan profil principal berbeda dan dapat diverifikasi. |
| FR-S05 | Mendukung grace pokok (interest-only) dan full moratorium. | Tidak ada principal due selama grace pokok; full moratorium tidak menagih kas dan bunga dapat dikapitalisasi. |
| FR-S06 | Mendukung balloon payment. | Persentase balloon dari pokok jatuh pada periode terakhir. |
| FR-S07 | Mendukung first due date dan akhir pekan tanpa menggeser tanggal secara implisit. | Tanggal due mengikuti kalender; tidak ada auto business-day adjustment pada v1. |
| FR-S08 | Menyediakan simulasi tanpa menyimpan data. | Endpoint simulasi mengembalikan schedule dan summary. |

## 6.4 Pembayaran

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-P01 | Mencatat pembayaran penuh per periode. | Status periode menjadi PAID; outstanding turun sebesar pokok. |
| FR-P02 | Mencatat pembayaran parsial. | Alokasi bunga lebih dahulu, lalu pokok; status PARTIAL; sisa dapat dibayar kemudian. |
| FR-P03 | Menolak pembayaran pada periode yang sudah lunas. | HTTP 409. |
| FR-P04 | Menandai periode belum dibayar yang melewati tanggal hari ini sebagai OVERDUE. | Status turunan tampil di UI dan report. |
| FR-P05 | Menutup drawdown bila seluruh pokok lunas. | Status CLOSED dan tidak ada aksi lifecycle baru. |

## 6.5 Lifecycle

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-L01 | Refloating mengubah base rate/margin efektif pada periode berikutnya dan menghitung ulang sisa schedule. | Baris sebelum effective date tidak berubah; payment sisa dihitung ulang. |
| FR-L02 | Restrukturisasi mengubah outstanding menjadi pokok baru, menambah tenor, dan/atau mengubah rate/grace/metode. | Event RESTRUCTURE tercatat; schedule lama yang belum jatuh diganti; histori pembayaran tetap. |
| FR-L03 | Standstill menunda jatuh tempo selama N bulan dan memperpanjang maturity. | Tidak ada due date di dalam periode standstill; bunga dapat dikapitalisasi. |
| FR-L04 | Write-off menghentikan schedule dan mencatat kerugian. | Outstanding menjadi 0; future rows CANCELLED; report write-off menampilkan nilai. |
| FR-L05 | Aksi lifecycle tidak dapat dilakukan pada drawdown WRITTEN_OFF/CLOSED. | API/UI menolak. |
| FR-L06 | Setiap aksi lifecycle memiliki alasan dan aktor. | Event log menampilkan alasan, tanggal efektif, dan parameter. |

## 6.6 Report dan dashboard

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-R01 | Dashboard menampilkan fasilitas, drawdown aktif, outstanding, jatuh tempo 30 hari, dan write-off. | Angka konsisten dengan daftar/detail. |
| FR-R02 | Maturity profile per bucket 0–30, 31–90, 91–180, 181–365, >365 hari. | Total bucket = outstanding aktif. |
| FR-R03 | Cashflow proyeksi 12 bulan ke depan. | Berisi principal + interest + fees yang jatuh tempo. |
| FR-R04 | Register lifecycle (refloat/restructure/standstill/write-off). | Dapat difilter dan diekspor CSV. |
| FR-R05 | Portfolio per fasilitas dan per borrower. | Menampilkan plafon, utilisasi, outstanding, dan status. |
| FR-R06 | Daftar tagihan 30/60/90 hari. | Dapat dipakai operasional collection. |

## 6.7 API dan integrasi

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-I01 | API JSON versioned di `/api/v1`. | Respons memiliki `data` atau `error` yang konsisten. |
| FR-I02 | Endpoint integrasi LOS untuk limit booking dan disbursement. | Payload LOS dipetakan ke fasilitas/drawdown; respons memuat referensi LMS dan schedule. |
| FR-I03 | Idempotency berdasarkan `Idempotency-Key` atau externalRef. | Retry tidak menggandakan data. |
| FR-I04 | API key opsional melalui `LMS_API_KEY`. | Bila diset, request tanpa `x-api-key` ditolak 401. |
| FR-I05 | Health check tersedia. | `GET /api/v1/health` mengembalikan status. |

## 6.8 Audit dan non-functional

| ID | Requirement |
|---|---|
| NFR-01 | Setiap mutasi menambah event audit dengan timestamp, actor, tipe, dan payload. |
| NFR-02 | Store JSON atomik; tidak ada penulisan parsial. |
| NFR-03 | Semua nominal disimpan sebagai integer rupiah; persentase sebagai desimal. |
| NFR-04 | UI responsif, tabel dapat di-scroll horizontal, dan status memakai label teks (tidak hanya warna). |
| NFR-05 | Tidak ada dependensi runtime eksternal; service berjalan dengan Node + TypeScript. |
| NFR-06 | API mengembalikan error terstruktur dan tidak membocorkan stack trace. |
| NFR-07 | Data demo dapat di-reset dengan `npm run seed`. |

# 7. State model

## Drawdown

```
ACTIVE ──refloat──────────────► ACTIVE
ACTIVE ──restructure──────────► ACTIVE (restructured)
ACTIVE ──standstill───────────► STANDSTILL ──(end date)──► ACTIVE
ACTIVE/STANDSTILL ──write-off─► WRITTEN_OFF
ACTIVE ──all principal paid───► CLOSED
```

Aturan:

- `STANDSTILL` tetap dihitung sebagai eksposur aktif.
- `WRITTEN_OFF` dan `CLOSED` bersifat final.
- Refloat dan restrukturisasi tidak mengubah status menjadi non-aktif; keduanya menambah counter dan event.

## Schedule row

`PENDING → PAID` atau `PENDING → PARTIAL → PAID`; `PENDING → OVERDUE` bila tanggal terlewati; `PENDING → CANCELLED` bila diganti lifecycle; `CANCELLED` pada write-off.

# 8. Model data ringkas

- **Facility**: id, externalRef, borrower, contractType, akadType, limitAmount, effectiveFrom, availabilityEndDate, rate, defaultSchedule, status.
- **Drawdown**: id, facilityId, externalRef, amount, valueDate, fees, scheduleConfig, rateConfig, originalPrincipal, outstandingPrincipal, status, schedule[], rateChanges[], events[], payments[].
- **ScheduleRow**: periodNo, startDate, dueDate, openingPrincipal, principalDue, interestDue, feeDue, totalDue, closingPrincipal, days, ratePct, status, paidPrincipal, paidInterest, paidDate.
- **Event**: id, at, type, effectiveDate, actor, reason, payload.
- **Payment**: id, periodNo, valueDate, amount, principal, interest, actor.

# 9. Laporan wajib

1. Portfolio summary (per fasilitas/borrower).
2. Maturity profile (bucket).
3. Cashflow forecast 12 bulan.
4. Due list 30/60/90 hari.
5. Lifecycle register.
6. Write-off & restructure exposure.
7. Schedule detail per tranche (CSV).
8. Payment history per tranche.

# 10. Asumsi dan keputusan

- Tanggal disimpan `YYYY-MM-DD`; waktu audit ISO-8601.
- Tidak ada business-day adjustment pada v1; tanggal jatuh tempo mengikuti tanggal kalender.
- Refloating efektif pada awal periode berikutnya; bunga periode berjalan memakai rate lama.
- Restrukturisasi membentuk schedule baru dari outstanding; baris lama yang belum jatuh dibatalkan.
- Standstill memperpanjang maturity sebesar durasi standstill; bunga dapat dikapitalisasi.
- Write-off v1 adalah write-off penuh atau parsial atas outstanding; tidak ada recovery otomatis.
- Murabahah dan Ijarah memakai margin/ujrah tetap. Musyarakah/Mudharabah memerlukan proyeksi laba dan rasio bagi hasil; bila tidak tersedia, schedule tidak dibentuk dan API mengembalikan 422.
- Pembayaran tidak mengubah schedule kontraktual ke depan; pembayaran hanya mengubah status baris dan outstanding aktual. Lifecycle berikutnya memakai outstanding aktual.

# 11. UAT tingkat tinggi

1. Bank dapat membuat fasilitas dan beberapa tranche dengan parameter berbeda.
2. Schedule untuk annuity, effective, flat, bullet, dan kombinasi bunga bulanan–pokok kuartalan dapat dibaca dan totalnya benar.
3. Perubahan basis hari mengubah bunga sesuai formula.
4. Grace dan full moratorium terlihat jelas pada schedule.
5. Refloat mengubah angsuran sisa tanpa mengubah baris lunas.
6. Restrukturisasi dan standstill memperpanjang tenor dan mempertahankan histori.
7. Write-off menghentikan tagihan dan muncul di report.
8. LOS dapat mengirim limit dan pencairan, lalu membaca schedule dari LMS.
9. Dashboard dan report konsisten dengan detail tranche.
