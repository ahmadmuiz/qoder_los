# 10 — Glosarium

Istilah yang dipakai konsisten di kode, dokumen, dan percakapan. Kolom "Kode/nilai" merujuk enum di `lib/types.ts`.

## Bisnis kredit

| Istilah | Arti | Kode/nilai |
|---------|------|------------|
| BRD | Business Requirement Document — kebutuhan bisnis | BRD-LOS-001 |
| CP (Conditions Precedent) | Syarat yang harus dipenuhi sebelum limit/pencairan | `ConditionItem.type = CP` |
| Covenant | Janji/kewajiban yang dipantau setelah fasilitas berjalan | `type = COVENANT` |
| DoA (Delegation of Authority) | Matriks kewenangan memutus kredit | `DoaRule` |
| DSCR | Debt Service Coverage Ratio — EBITDA / kewajiban pokok+bunga | `Ratios.dscr` |
| Eksposur grup | Total fasilitas satu grup usaha | `Borrower.groupExposure` |
| Fasilitas | Plafon produk yang diberikan (TL, KMK, BG, LC, OD, PF) | `Facility`, `ProductCode` |
| FSD | Functional Specification Document | FSD-LOS-001 |
| Grade | Peringkat risiko internal 1 (terbaik) – 10 (terburuk) | `RiskRating.grade` |
| KYC | Know Your Customer — verifikasi identitas/beneficial owner | `kycStatus` |
| Limit | Plafon aktif yang dapat dipakai pencairan | `LimitRecord` |
| LMS | Loan Management System — pemilik jadwal angsuran dan bunga | integrasi outbox |
| Maker–checker | Pemisahan pengaju, pemeriksa, penyetuju | `Disbursement` |
| Memo kredit | Analisis tertulis pendukung keputusan | `Application.memo` |
| Nasabah / debitur | Pihak peminjam | `Borrower` |
| Pending disbursement | Nominal yang sudah diajukan tetapi belum ACK | status `REQUESTED…SENT` |
| Pipeline | Daftar prospek dan tahap penjajakan | `Opportunity.stage` |
| Prospek | Peluang pembiayaan sebelum menjadi pengajuan | `Opportunity` |
| SLA | Batas waktu penyelesaian tahap | `slaHours`, `dueAt` |
| TRD | Technical Requirement Document | TRD-LOS-001 |
| Utilisasi | Bagian limit yang sudah dicairkan dan di-ACK | `LimitRecord.utilized` |
| Akad | Perjanjian syariah: murabahah, mudharabah, musyarakah, ijarah | `AkadType` |
| Grace period | Masa tenggang sebelum kewajiban pokok berjalan | `Facility.gracePeriodMonths` |
| KBLI | Klasifikasi Baku Lapangan Usaha Indonesia (kode industri) | `Borrower.industryCode` |
| Masa tersedia | Periode fasilitas boleh ditarik (availability period) | `Facility.availabilityMonths` |
| Outstanding | Pokok yang masih terutang atas pencairan yang sudah di-ACK | `LimitRecord.outstandingPrincipal` |
| Plafon utama | Fasilitas transaksi 1 (`isMain`) yang menaungi sub-limit | `Facility.isMain`, `transactionNo = 1` |
| SLIK OJK | Sistem Layanan Informasi Keuangan — pelaporan debitur ke OJK | field `Borrower` + `Shareholder` |
| Sub-limit | Batas turunan di bawah plafon utama untuk tujuan tertentu (BG/LC/KMK) | `Facility.subLimitOf` |
| Target pencairan | Rencana tanggal/realisasi pencairan per transaksi | `targetDisbursementDate`, `targetUtilizationPct` |
| UBO | Ultimate Beneficial Owner — pemilik manfaat terakhir | `Shareholder.controller` |

## Status pengajuan

| Nilai | Label | Arti |
|-------|-------|------|
| `DRAFT` | Draf | Belum diajukan; dapat diubah pemilik |
| `SUBMITTED` | Diajukan | Menunggu analis mengambil |
| `CREDIT_REVIEW` | Review kredit | Analis menyusun rating, memo, dokumen |
| `READY_FOR_APPROVAL` | Siap persetujuan | Seluruh prasyarat review terpenuhi |
| `IN_APPROVAL` | Dalam persetujuan | Langkah persetujuan aktif |
| `RETURNED` | Dikembalikan | Perlu revisi; dapat diajukan ulang |
| `REJECTED` | Ditolak | Berhenti pada siklus berjalan |
| `APPROVED` | Disetujui | Final approval; menunggu legal |
| `LEGAL_BINDING` | Pengikatan legal | Penyusunan/penandatanganan akta |
| `LIMIT_ESTABLISHED` | Limit terbentuk | Limit aktif; siap pencairan |
| `CLOSED` | Ditutup | Fasilitas selesai |
| `CANCELLED` | Dibatalkan | Tidak dilanjutkan |

## Tahap pipeline

`PROSPECT` → `QUALIFIED` → `PROPOSAL` → `NEGOTIATION` → `WON` / `LOST`.

## Status dokumen

| Nilai | Label | Arti |
|-------|-------|------|
| `MISSING` | Belum ada | Wajib dilengkapi sebelum submit (tahap intake) |
| `RECEIVED` | Diterima | Berkas ada, belum diverifikasi |
| `VERIFIED` | Terverifikasi | Lolos pemeriksaan; membuka gate |
| `REJECTED` | Ditolak | Perlu dokumen pengganti |

## Status pencairan dan outbox

| Entitas | Nilai | Arti |
|---------|-------|------|
| Disbursement | `REQUESTED` | Diajukan pemilik/RM |
| | `CHECKED` | Diverifikasi OPS |
| | `APPROVED` | Disetujui; instruksi masuk outbox |
| | `SENT` / `ACKNOWLEDGED` | Dikirim / diterima LMS |
| | `FAILED` | Gagal di gateway (dapat retry) |
| | `REJECTED` | Ditolak OPS/Head |
| Outbox | `QUEUED` | Menunggu dikirim |
| | `SENT` | Dalam perjalanan |
| | `ACKED` | Diterima LMS; final |
| | `FAILED` | Gagal; dapat di-retry |

## Peran

| Kode | Label | Tanggung jawab utama |
|------|-------|----------------------|
| `ADMIN` | Administrator | Konfigurasi, pengguna, delegasi, override |
| `RM` | Relationship Manager | Pipeline, pengajuan, permintaan pencairan |
| `ANALYST` | Analis kredit | Dokumen, rating, memo, siap persetujuan |
| `CREDIT_HEAD` | Kepala kredit | Kirim persetujuan, tanda tangan, delegasi |
| `COMMITTEE` | Komite kredit | Kuorum persetujuan |
| `LEGAL` | Legal | Pengikatan, dokumen, CP |
| `OPS` | Operasional kredit | Limit, verifikasi/persetujuan pencairan, antarmuka |
| `COMPLIANCE` | Kepatuhan | Clearance, terutama pinjaman daerah |
| `AUDITOR` | Auditor internal | Membaca audit trail |

## Teknis

| Istilah | Arti |
|---------|------|
| Server Action | Fungsi server Next.js yang dipanggil form; semua mutasi di sini |
| `mutate()` | Baca-ubah-tulis sinkron ke `data/los.json`, menaikkan versi |
| Flash | Pesan hasil aksi lewat redirect `?ok=`/`?err=` |
| `revalidatePath` | Invalidasi cache Next.js setelah mutasi |
| Idempotency key | Kunci unik agar pesan LMS tidak diproses ganda |
| Transactional outbox | Pola menyimpan pesan integrasi dalam transaksi yang sama dengan perubahan status |
| Segmen | `CORPORATE`, `SOE`, `MUNICIPAL` |
| Produk | `TERM_LOAN`, `WORKING_CAPITAL`, `PROJECT_FINANCE`, `BANK_GUARANTEE`, `LC`, `OD` |
| Seed | `scripts/seed.ts` — sumber kebenaran dataset demo |
