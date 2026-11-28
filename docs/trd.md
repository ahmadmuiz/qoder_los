---
title: Technical Requirements Document (TRD)
subtitle: NusaLOS — Arsitektur, Model Data, Mesin Persetujuan, dan Integrasi LMS
doc_id: TRD-LOS-001
version: 1.1
date: 28 November 2026
classification: Internal — Lingkungan Demonstrasi
---

# 1. Ikhtisar Teknis

NusaLOS dibangun sebagai aplikasi web monolitik berbasis Next.js 15 (App Router) dengan React 19 dan TypeScript strict. Seluruh mutasi data dilakukan melalui Server Actions; persistensi demo menggunakan berkas JSON tunggal dengan penulisan atomik dan fungsi mutasi terserialisasi. Tidak ada basis data eksternal, broker pesan, atau layanan identitas pada lingkungan demo; ketiganya diabstraksikan agar mudah diganti pada produksi.

Prinsip teknis utama:

1. **Server-authoritative** — otorisasi, validasi, dan perhitungan status dijalankan di server; klien hanya mengirim formulir.
2. **Append-only audit** — setiap aksi mutasi menulis entri audit yang tidak diubah oleh alur bisnis.
3. **Gate eksplisit** — perpindahan status kritis divalidasi oleh fungsi domain murni sebelum mutasi.
4. **Outbox** — integrasi LMS tidak pernah memanggil API eksternal secara langsung dari aksi pengguna.
5. **Idempotensi** — kunci deterministik mencegah duplikasi pembukuan saat retry.

# 2. Arsitektur Sistem

```
Browser (React 19, Server Components + form actions)
   │  HTTP + cookie sesi (los_uid)
   ▼
Next.js App Router (Node runtime)
   ├── middleware.ts        → proteksi rute
   ├── Server Components    → baca data via lib/queries.ts
   ├── Server Actions       → lib/actions.ts (mutasi)
   ├── Domain murni         → lib/workflow.ts, lib/labels.ts
   ├── Otorisasi            → lib/auth.ts (peran, delegasi, cakupan)
   └── Persistensi          → lib/db.ts (JSON store atomik)
                                 │
                                 ▼
                        data/los.json (demo)
```

Integrasi keluar tidak memanggil LMS secara sinkron dari aksi pengguna. Aksi pengguna menulis pesan ke koleksi `outbox` di dalam `mutate()`; modul Interface LMS memproses pesan dan menyimpan referensi eksternal. Bila `LMS_API_URL` diset, pemrosesan memanggil REST API LMS Nusantara (`lms/`); bila tidak, acknowledgment disimulasikan secara lokal.

# 3. Teknologi dan Versi

| Komponen | Teknologi | Versi |
|----------|-----------|-------|
| Framework | Next.js (App Router) | 15.5.4 |
| UI | React / React DOM | 19.1.0 |
| Bahasa | TypeScript (strict) | 5.7.2 |
| Styling | Tailwind CSS + PostCSS + Autoprefixer | 3.4.17 / 8.4.49 / 10.4.20 |
| Runtime | Node.js | ≥ 20 (demo diuji pada 24.x) |
| Skrip seed | tsx | 4.19.2 |
| Persistensi demo | JSON file | `data/los.json` |
| Ekspor dokumen | python-docx / python-pptx | 1.x / 1.0.2 |

# 4. Model Data

Seluruh entitas disimpan pada agregat `DB` dengan `meta.version` yang bertambah setiap mutasi dan `sequences` untuk penomoran.

| Entitas | Field Kunci | Keterangan |
|---------|-------------|------------|
| User | id, name, role, title, unit, active | Peran: ADMIN, RM, ANALYST, CREDIT_HEAD, COMMITTEE, LEGAL, OPS, COMPLIANCE, AUDITOR |
| Borrower | id, name, groupName, groupCode?, segment, sector, npwp, city, relationshipSince, externalRating, kycStatus, groupExposure, apbdRegion?, legalForm, ownershipType, status, debtorCategory, businessScale, goPublic, industryCode, industryName, establishmentDate, nib, phone, email, address, province, postalCode, shareholders[] | Master nasabah SLIK; `shareholders` menyimpan struktur kepemilikan & UBO |
| Opportunity | id, code, borrowerId, segment, product, expectedAmount, currency, stage, probability, ownerId, source, targetCloseDate, notes, projectName, projectLocation, projectValue, projectOwner, projectStartDate?, projectEndDate?, fundingSource, financingCategory, contractType, financingScheme, akadType?, isTakeOver, isRestructuring | Pipeline; stage PROSPECT..LOST; profil proyek + struktur pembiayaan dibawa ke Application |
| Shareholder | name, type (INDIVIDU/BADAN_HUKUM/PEMERINTAH), ownershipPct, country, controller | `controller` menandai UBO; total 100% untuk konversi |
| RatingFactor | key, label, weight, score, note | Faktor rating |
| RiskRating | grade (1–10), band, score, factors[], assessedBy, assessedAt | Hasil rating |
| Facility | id, applicationId, product, transactionNo, isMain, name, amount, currency, tenorMonths, rateType, ratePct, purpose, contractType, financingCategory, financingScheme, akadType?, availabilityMonths, gracePeriodMonths, drawdownStartDate?, targetDisbursementDate?, insuranceRequired, insuranceProvider?, insuranceCoveragePct?, subLimitOf? | Plafon utama (TRX 1) + sub-limit transaksi lain |
| DocumentItem | id, applicationId, templateCode, name, category, stage, mandatory, status, fileName, uploadedBy, verifiedBy, remarks, expiresAt? | Status: MISSING, RECEIVED, VERIFIED, REJECTED |
| FinancialPeriod | id, borrowerId, year, audited, revenue, ebitda, netIncome, totalDebt, equity, currentAssets, currentLiabilities, interestExpense, debtService | Sumber rasio |
| Collateral | id, applicationId, type, description, owner, appraisalValue, appraisalDate, appraiser, coveragePct | Agunan (cover setelah haircut) |
| ApprovalStep | id, applicationId, cycle, seq, title, role, requiredSignatures, slaHours, status, dueAt, startedAt?, completedAt? | Satu langkah dapat butuh N tanda tangan |
| ApprovalDecision | id, stepId, userId, actingForUserId?, decision, comment, signatureRef, at | Keputusan per tanda tangan |
| ConditionItem | id, applicationId, type (CP/COVENANT), text, mandatory, status (OPEN/SATISFIED/WAIVED), evidence, satisfiedBy, satisfiedAt | `evidence` menyimpan bukti pemenuhan atau alasan waiver; gate membaca type CP + mandatory + status OPEN |
| LegalBinding | id, applicationId, agreementType, docNo?, notary?, stampDuty, signingDate?, status, notes, updatedBy, updatedAt | Status: PENDING, DRAFTED, SIGNED, REGISTERED |
| LimitRecord | id, applicationId, facilityId, facilityName, transactionNo, isMain, contractType, financingScheme, akadType?, currency, approvedAmount, utilized, outstandingPrincipal, effectiveFrom, firstDrawdownDate?, availabilityEndDate?, targetDisbursementDate?, gracePeriodMonths, targetUtilizationPct, expiryDate, status, lmsRef?, insuranceRequired, insuranceProvider?, insuranceCoveragePct?, notes?, bookedBy, bookedAt | Per transaksi; utilised & outstanding bertambah saat ACK |
| Disbursement | id, applicationId, limitId, reference, amount, valueDate, beneficiaryName/Account/Bank, method, status, requestedBy, checkedBy, approvedBy, lmsTxnId, notes | Status: REQUESTED, CHECKED, APPROVED, SENT, ACKNOWLEDGED, FAILED, REJECTED |
| OutboxMessage | id, kind (LIMIT_BOOKING/LIMIT_UPDATE/DISBURSEMENT), refId, applicationId, idempotencyKey, payload, status, attempts, lastError | Status: QUEUED, SENT, ACKED, FAILED |
| Notification | id, userId, kind, title, body, link?, read, at | In-app |
| AuditEntry | id, at, actorId, actorName, action, entity, entityId, summary, before?, after? | Append-only; `before/after` belum diisi |
| Delegation | id, delegatorId, delegateId, scope (APPROVAL/LIMIT/DISBURSEMENT/ALL), maxAmount, from, to, reason, active, approvedBy | Hanya satu tingkat; `DISBURSEMENT` belum ditegakkan |
| DoaStepTemplate | role, title, signatures, slaHours | Template langkah |
| DoaRule | id, segment, amountFrom, amountTo, steps[], requiresCompliance, note | Aturan matriks |
| DocTemplate | id, code, name, segment, category, stage, mandatory, description | Pembentuk checklist |
| Application | id, code, opportunityId?, borrowerId, segment, product, requestedAmount, currency, tenorMonths, purpose, pricingNote, projectName, projectLocation, projectValue, projectOwner, projectStartDate?, projectEndDate?, fundingSource, financingCategory, contractType, financingScheme, akadType?, isTakeOver, isRestructuring, ownerId, analystId?, status, cycle, rating?, memo?, submittedAt, decidedAt, createdAt, updatedAt | Agregat utama |

## 4.1 Diagram Relasi Ringkas

```
Borrower 1─* Opportunity ──(konversi)──▶ Application 1─* Facility (utama/sub-limit)
                                     ├─* DocumentItem
                                     ├─* ApprovalStep 1─* ApprovalDecision
                                     ├─ RiskRating (embed)
                                     ├─* ConditionItem
                                     ├─ 1 LegalBinding
                                     ├─* LimitRecord (per transaksi) 1─* Disbursement
                                     └─* OutboxMessage
User 1─* Delegation *─1 User (delegator/delegate)
DoaRule ──(resolve)──▶ ApprovalStep
AuditEntry, Notification (global, menunjuk entitas)
```

## 4.2 Profil SLIK dan Fasilitas Multi-Transaksi

Enum yang dipakai untuk pelaporan dan klasifikasi (lib/types.ts):

| Enum | Nilai |
|------|-------|
| LegalForm | PT, PT_TBK, PERUM, PERUMDA, BUMD, KOPERASI, YAYASAN, PEMERINTAH |
| OwnershipType | BUMN, BUMD, SWASTA_NASIONAL, SWASTA_ASING, PEMERINTAH, CAMPURAN |
| DebtorCategory | KORPORASI, MENENGAH, KECIL, PEMERINTAH |
| BusinessScale | BESAR, MENENGAH, KECIL |
| BorrowerStatus | PROSPECT, ACTIVE, INACTIVE |
| FinancingCategory | MODAL_KERJA, INVESTASI, PROYEK, TRADE_FINANCE |
| ContractType | KMK, KI, PROJECT_FINANCE, BG, LC, OD, SYNDICATION |
| FinancingScheme / AkadType | CONVENTIONAL / SYARIAH; MURABAHAH, MUDHARABAH, MUSYARAKAH, IJARAH |

**Gerbang kelengkapan profil** — `profileCompleteness(borrower)` di `lib/workflow.ts` mengembalikan `{ ok, missing, ownershipPct, hasController }`. Syarat: nama, NPWP, bentuk badan hukum, jenis kepemilikan, kategori debitur, skala usaha, KBLI (kode & nama), alamat, provinsi; minimal satu pemegang saham; total kepemilikan 99–101%; minimal satu pengendali (UBO). `convertOpportunity` menolak konversi bila `ok = false`.

**Master nasabah** — halaman `/borrowers/[id]` memakai aksi profil yang sama dengan parameter `borrowerId` (bukan `applicationId`); otorisasi `canEditBorrower()` = ADMIN atau RM yang memiliki prospek/pengajuan atas debitur tersebut. Dengan begitu profil dapat dilengkapi sebelum konversi tanpa deadlock.

**Fasilitas multi-transaksi** — `Facility.transactionNo` berurutan per pengajuan; `isMain` menandai plafon utama; `subLimitOf` menunjuk `facilityId` induk. Total plafon = jumlah `amount` seluruh transaksi.

**Pembukuan limit berurutan** — `bookLimit` mensyaratkan: status LEGAL_BINDING/LIMIT_ESTABLISHED, legal binding SIGNED/REGISTERED, tidak ada CP wajib OPEN, dan (untuk sub-limit) limit induk berstatus ACTIVE. Satu transaksi hanya boleh memiliki satu limit ACTIVE.

# 5. Mesin Status Pengajuan

| Dari | Aksi | Ke | Prasyarat |
|------|------|----|-----------|
| — | convertOpportunity | DRAFT | Prospek berstatus WON, belum dikonversi, profil debitur lengkap (SLIK) |
| DRAFT | submitApplication | SUBMITTED | KYC nasabah VERIFIED, dokumen intake tidak MISSING |
| SUBMITTED | claimForReview | CREDIT_REVIEW | Peran ANALYST |
| CREDIT_REVIEW | markReadyForApproval | READY_FOR_APPROVAL | Dokumen wajib terverifikasi, rating ada, memo ada, segmen municipal lengkap |
| READY_FOR_APPROVAL | sendToApproval | IN_APPROVAL | Langkah dari matriks DoA terbentuk; siklus baru |
| IN_APPROVAL | decideStep (semua langkah APPROVED) | APPROVED | Semua tanda tangan terpenuhi |
| IN_APPROVAL | decideStep (RETURN) | RETURNED | Catatan wajib |
| IN_APPROVAL | decideStep (REJECT) | REJECTED | Catatan wajib |
| RETURNED | resubmitApplication | CREDIT_REVIEW | Revisi pemilik; analis meninjau ulang, lalu `markReadyForApproval` dan kirim siklus baru |
| APPROVED | startLegalBinding | LEGAL_BINDING | Peran LEGAL |
| LEGAL_BINDING | bookLimit | LIMIT_ESTABLISHED | Pengikatan SIGNED/REGISTERED + CP wajib terpenuhi |
| LIMIT_ESTABLISHED | disburse hingga lunas | CLOSED | (di luar demo: penutupan oleh LMS) |

Status Dibatalkan (CANCELLED) tersedia sebagai jalan keluar administratif.

# 6. Mesin Persetujuan (DoA)

## 6.1 Algoritma Resolusi Matriks

Fungsi `resolveApprovalMatrix(rules, segment, amount, grade)`:

1. Pilih aturan yang segmennya sama dengan pengajuan atau `ALL`, dengan `amountFrom ≤ amount < amountTo`; aturan bersegmen khusus diprioritaskan di atas `ALL`.
2. Salin langkah template menjadi daftar langkah berurutan.
3. Jika `segment === "MUNICIPAL"` atau `rule.requiresCompliance` dan belum ada tahap Kepatuhan, tambahkan langkah Kepatuhan (1 tanda tangan, 16 jam).
4. Jika `grade ≥ 7`, tambahkan langkah Komite (bila belum ada) atau naikkan kuorum Komite satu tanda tangan. Board Credit Committee berasal dari template untuk nominal > Rp 500 miliar, bukan dari grade.
5. Kembalikan susunan langkah; setiap langkah membawa peran, jumlah tanda tangan, dan SLA.

## 6.2 Eksekusi Keputusan

- Langkah hanya dapat diputuskan oleh pengguna dengan peran langkah tersebut, atau pengguna dengan delegasi aktif dari pemegang peran itu untuk nilai tersebut.
- Satu pengguna satu keputusan per langkah per siklus (dicek dari `ApprovalDecision`).
- Keputusan APPROVE menambah hitungan tanda tangan; langkah selesai saat jumlah pengguna unik yang menyetujui ≥ `requiredSignatures`.
- Bila langkah selesai dan masih ada langkah berikutnya, langkah berikutnya diaktifkan dan approver-nya dinotifikasi.
- Bila seluruh langkah selesai, status pengajuan menjadi APPROVED; Legal dinotifikasi.
- RETURN/REJECT menyimpan catatan, menutup langkah berjalan, dan menghentikan alur.
- Setiap keputusan menyimpan `signatureRef` berformat `SIG-<kode>-<seq>-<n>` dan `actingForUserId` bila melalui delegasi.

## 6.3 SLA

Setiap langkah mendapat `dueAt = startedAt + slaHours`. Sisa waktu ditampilkan sebagai "Lewat SLA n hr", "Jatuh tempo hari ini/besok", atau "n hari lagi" pada dashboard, halaman tugas, dan laporan. Tidak ada job yang mengubah status karena lewat SLA.

# 7. Integrasi LMS

## 7.1 Pola Transactional Outbox

Aksi `bookLimit` dan `approveDisbursement` menulis pesan `OutboxMessage` di dalam `mutate()` yang sama dengan perubahan status. Pengiriman dilakukan terpisah oleh modul Interface LMS (peran OPS/ADMIN).

Status pesan: `QUEUED → ACKED` atau `QUEUED → FAILED` lalu `FAILED → QUEUED` melalui retry. Kegagalan tidak membatalkan transaksi bisnis; pesan tersimpan dan menunggu retry. Simulasi tidak membatasi jumlah percobaan; kebijakan produksi menetapkan maksimum lima percobaan dengan backoff, lalu eskalasi manual.

## 7.2 Idempotency

- Limit: `lim-<limitId>-v<versi>` — perubahan limit yang sama tidak dikirim ganda.
- Pencairan: `dis-<disbursementId>` — aksi persetujuan menolak pembuatan pesan bila kunci sudah ada.

## 7.3 Kontrak API (LOS → LMS)

LMS berjalan sebagai microservice terpisah (`lms/`, default port 4311). LOS memanggilnya dari `processOutbox` dengan timeout 15 detik.

```
POST {LMS_API_URL}/api/v1/integrations/los/limit-booking
POST {LMS_API_URL}/api/v1/integrations/los/disbursement

Header:
  Content-Type: application/json
  Idempotency-Key: <kunci deterministik>
  x-api-key: <LMS_API_KEY, bila diaktifkan>

Respons limit 201:
{ "data": { "facilityId": "FAC-2026-0006",
            "lmsFacilityRef": "FAC-2026-0006",
            "status": "ACTIVE", "idempotent": false } }

Respons pencairan 201:
{ "data": { "drawdownId": "DD-2026-0007",
            "firstDueDate": "2026-12-30",
            "totalDue": 51250000000,
            "scheduleUrl": "/api/v1/drawdowns/DD-2026-0007/schedule" } }
```

Contoh payload pembukaan limit:

```json
{
  "facilityId": "fac_4",
  "facilityName": "BG Pelaksanaan — Jembatan Cisomang",
  "transactionNo": 1,
  "isMain": true,
  "contractType": "BG",
  "financingScheme": "CONVENTIONAL",
  "amount": 45000000000,
  "currency": "IDR",
  "effectiveFrom": "2026-11-28T00:00:00.000Z",
  "expiry": "2028-11-17T00:00:00.000Z",
  "availabilityEndDate": "2028-11-17T00:00:00.000Z",
  "targetDisbursementDate": "2026-12-08T00:00:00.000Z",
  "gracePeriodMonths": 0,
  "borrowerName": "PT Bumi Karya Konstruksi",
  "borrowerRef": "b_bumi",
  "applicationCode": "LA-2026-0004",
  "tenorMonths": 24,
  "rateType": "FIXED",
  "ratePct": 1.25
}
```

Untuk fasilitas floating, payload menambahkan `baseRatePct` dan `marginPct`. LMS membentuk fasilitas dengan `externalRef = LOS:<facilityId>`.

Contoh payload pencairan:

```json
{
  "txnRef": "DIS-2026-0193",
  "limitRef": "FAC-2026-0006",
  "amount": 5000000000,
  "valueDate": "2026-11-30T00:00:00.000Z",
  "beneficiary": "Kementerian PUPR — Satker Jembatan Cisomang",
  "account": "998-01-0004455-2",
  "bank": "Bank Nusa Cab. Bandung",
  "method": "TRANSFER",
  "tenorMonths": 24
}
```

Schedule angsuran dibentuk LMS dari parameter fasilitas dan drawdown; LOS tidak mengirim field `schedule`.

## 7.4 Efek Acknowledgment

| Pesan | Efek |
|-------|------|
| LIMIT_BOOKING ACK | `LimitRecord.lmsRef = lmsFacilityRef`; limit aktif untuk pencairan |
| DISBURSEMENT ACK | `Disbursement.status = ACKNOWLEDGED`, `lmsTxnId = drawdownId`, `lmsScheduleUrl` diisi, `LimitRecord.utilized += amount`, `outstandingPrincipal += amount`, `firstDrawdownDate ??= valueDate` |
| NACK / timeout | Outbox `FAILED` + `lastError`; pencairan `FAILED`; audit `LMS_NACK`; dapat di-retry dengan kunci yang sama |

# 8. Keamanan dan Kontrol

| Kontrol | Implementasi |
|---------|--------------|
| Sesi | Cookie `los_uid` httpOnly; middleware mengalihkan pengguna tanpa sesi ke `/login?next=` |
| OTORISASI | Setiap Server Action memanggil `requireUser()` lalu `guard(user, roles)`; keputusan langkah memeriksa peran/delegasi |
| Cakupan data | RM hanya melihat pengajuan miliknya; AUDITOR/ADMIN melihat seluruh data |
| Maker–checker | Validasi `requestedBy !== approver` pada pencairan |
| Audit | `audit()` dipanggil pada setiap mutasi; entri tidak memiliki jalur edit/hapus |
| Validasi input | Pemeriksaan server untuk nilai, tanggal, kelengkapan dokumen, gate CP |
| Flash message | Redirect dengan parameter `ok`/`err`; tidak ada pesan galat yang bocor ke stack trace |

Catatan produksi: sesi demo tidak menandatangani cookie dan tidak memiliki kata sandi. Produksi wajib memakai OIDC/SAML, cookie bertanda tangan, CSRF protection, dan enkripsi at-rest.

# 9. Persistensi dan Konsistensi

- `readDB()` membaca dan mem-parse `data/los.json`; `writeDB()` menulis ke berkas sementara lalu `rename` atomik.
- `mutate(fn)` menjalankan read-modify-write secara sinkron dalam satu event loop; setiap mutasi menaikkan `meta.version`.
- `nextSequence(db, key, width)` menghasilkan nomor urut untuk kode pengajuan (APP), prospek (OPP), limit (LIM), dan pencairan (DIS).
- Pada beban konkuren, model ini tidak memadai; produksi harus menggunakan RDBMS dengan transaksi dan penguncian baris (lihat §12).

# 10. Kebutuhan Non-Fungsional Teknis

| Aspek | Target Demo | Catatan Produksi |
|-------|-------------|------------------|
| Waktu respons | < 500 ms untuk mutasi, < 2 s render | Indeks DB, pagination, cache |
| Ukuran unggahan | 4 MB per aksi (batas Server Actions) | Object storage + unggahan langsung |
| Ketersediaan | Single instance | Multi-instance + health check |
| Observabilitas | Log server + audit | APM, structured logging, alert SLA |
| Retensi | Selama berkas demo | Kebijakan retensi audit ≥ 10 tahun |
| Lokalisasi | Bahasa Indonesia, zona Asia/Jakarta | id-ID, format tanggal DD MMM YYYY |

# 11. Deployment dan Operasional

```bash
npm install
npm run seed        # membentuk data/los.json
npm run dev         # http://localhost:4310
npm run build && npm run start
npm run typecheck   # tsc --noEmit
```

Variabel lingkungan demo: tidak ada yang wajib. Port aplikasi 4310. Seed bersifat idempoten (menimpa dataset). Untuk mereset demo, jalankan `npm run seed`.

# 12. Keputusan Desain dan Trade-off

| Keputusan | Alternatif | Alasan |
|-----------|------------|--------|
| Server Actions + JSON store | REST API + PostgreSQL | Mempercepat demo end-to-end tanpa infrastruktur; mudah diganti |
| Enum Inggris, label Indonesia | Enum Indonesia | Menghindari masalah encoding dan mempermudah pemetaan API |
| Flash via query string | Toast client state | Server Actions tidak mengembalikan nilai ke `<form action>`; redirect membawa status |
| Outbox simulasi | Panggilan LMS langsung | Menjamin idempotensi dan ketahanan kegagalan sejak desain |
| Satu agregat JSON | Tabel terpisah | Cukup untuk dataset demo; migrasi ke RDBMS terdokumentasi |
| Rating rule-based | Model statistik | Transparan, dapat diaudit, sesuai fokus administratif |

# 13. Rencana Migrasi ke Produksi

1. Ganti `lib/db.ts` dengan repository PostgreSQL (Prisma/Drizzle) dan transaksi ACID.
2. Ganti mock SSO dengan OIDC korporat; simpan sesi bertanda tangan.
3. Pindahkan unggahan dokumen ke object storage dengan pemindaian antivirus dan versi.
4. Ganti proses outbox simulasi dengan worker + broker (Kafka/RabbitMQ) dan dead-letter queue.
5. Tambahkan pagination, indeks, dan arsip audit.
6. Terapkan observabilitas (OpenTelemetry), backup, dan uji pemulihan bencana.
7. Uji penetrasi dan penilaian risiko vendor LMS.

# 14. Matriks Ketertelusuran

| Kebutuhan Bisnis | Implementasi Teknis |
|------------------|---------------------|
| BR-PIPE-01..10 | `createOpportunity`, `moveOpportunity`, `convertOpportunity`, `profileCompleteness`, `/pipeline`, `/borrowers/[id]` |
| BR-APP-01..08 | `updateApplicationDraft`, `submitApplication`, `/applications/[id]` |
| BR-EVAL-01..04 | `computeRatios`, `scoreRisk`, `runRating`, `saveMemo` |
| BR-DOC-01..05 | `attachDocument`, `reviewDocument`, `documentSummary` |
| BR-APR-01..09 | `resolveApprovalMatrix`, `sendToApproval`, `decideStep`, `actingFor` |
| BR-LEG-01..05 | `startLegalBinding`, `updateLegalBinding`, `setCondition`, `/legal` |
| BR-LIM-01..10 | `bookLimit`, outbox `LIMIT_BOOKING`, `/limits` |
| BR-DIS-01..08 | `requestDisbursement`, `checkDisbursement`, `approveDisbursement`, `rejectDisbursement` |
| BR-INT-01..05 | `processOutbox`, `retryOutbox`, `/interfaces` |
| BR-SUP-01..07 | `notify*`, `audit`, `/tasks`, `/reports`, `/admin/*` |
