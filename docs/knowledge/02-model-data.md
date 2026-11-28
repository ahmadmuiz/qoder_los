# 02 — Model Data dan Invarian

## Agregat `DB`

Seluruh data berada pada satu agregat di `lib/types.ts`:

```
DB {
  meta: { version, seededAt }
  sequences: { APP, OPP, LIM, DIS }
  users, borrowers, opportunities, facilities, documents,
  financials, collaterals, applications, approvalSteps,
  approvalDecisions, conditions, legalBindings, limits,
  disbursements, outbox, notifications, audits,
  delegations, doaRules, docTemplates
}
```

`meta.version` bertambah pada setiap `mutate()`. Tidak ada foreign key yang ditegakkan basis data; integritas dijaga oleh kode dan seed. Saat menambah entitas, pastikan setiap referensi (`applicationId`, `limitId`, `stepId`) konsisten.

## Entitas inti dan invarian

### Borrower (master nasabah)

Identitas debitur dipakai ulang oleh laporan OJK/SLIK dan menjadi sumber profil pada setiap fasilitas:

- Identitas: `name`, `npwp`, `nib`, `establishmentDate`, `address`, `province`, `city`, `postalCode`, `phone`, `email`, `groupName`, `groupCode`, `groupExposure`.
- Klasifikasi SLIK: `legalForm` (PT, PT_TBK, PERUM, PERUMDA, BUMD, KOPERASI, YAYASAN, PEMERINTAH), `ownershipType` (BUMN, BUMD, SWASTA_NASIONAL, SWASTA_ASING, PEMERINTAH, CAMPURAN), `debtorCategory`, `businessScale`, `status`, `goPublic`, `industryCode` (KBLI), `industryName`, `sector`.
- `shareholders: Shareholder[]` — `{ name, type, ownershipPct, country, controller }`; `controller = true` menandai UBO.
- Invarian konversi: `profileCompleteness(borrower)` di `lib/workflow.ts` mewajibkan field identitas/klasifikasi terisi, minimal satu pemegang saham, total kepemilikan 99–101%, dan minimal satu pengendali. Konversi prospek ditolak bila `ok = false`; profil tetap dapat diubah dari master nasabah meskipun belum dikonversi.

### Application

- `code` unik berformat `LA-YYYY-NNNN` dari `sequences.APP`.
- `status` hanya berubah melalui aksi yang diizinkan (lihat 03).
- `cycle` bertambah saat pengajuan dikirim ulang ke persetujuan.
- `rating` dan `memo` disimpan sebagai objek tertanam; tidak dapat dihapus setelah dikirim.
- `ownerId` menentukan cakupan RM; `analystId` terisi saat review diklaim.
- Profil proyek dan pembiayaan disalin dari prospek saat konversi: `projectName`, `projectLocation`, `projectValue`, `projectOwner`, `projectStartDate`, `projectEndDate`, `fundingSource`, `financingCategory`, `contractType`, `financingScheme`, `akadType`, `isTakeOver`, `isRestructuring`. Perubahan dari tab Profil Debitur menyinkronkan `contractType`/`financingCategory` ke fasilitas utama.

Invarian: pengajuan berstatus `READY_FOR_APPROVAL` wajib memiliki rating, memo, dan seluruh dokumen wajib berstatus `VERIFIED`. Ditegakkan oleh `canSubmitForApproval()` sebelum transisi.

### Opportunity

Prospek menyimpan `project*` dan atribut pembiayaan (`financingCategory`, `contractType`, `financingScheme`, `akadType`, flag take-over/restrukturisasi) sejak pipeline, sehingga konversi tidak meminta data yang sama dua kali. `borrowerId` dapat menunjuk nasabah lama atau debitur baru yang dibuat bersama prospek.

### Facility

- `transactionNo` berurutan per pengajuan; `isMain = true` untuk plafon utama (TRX 1).
- Sub-limit memakai `subLimitOf = <facilityId>` induk dan dapat memiliki `contractType` berbeda (mis. plafon KMK dengan sub-limit BG/LC).
- Atribut per transaksi: `amount`, `tenorMonths`, `rateType/ratePct`, `availabilityMonths` (masa tersedia), `gracePeriodMonths`, `drawdownStartDate`, `targetDisbursementDate`, `insuranceRequired/Provider/CoveragePct`.
- `product` tetap dipakai untuk template dokumen; jenis pembiayaan sebenarnya ada pada `contractType`/`financingCategory`/`financingScheme`.

### ApprovalStep / ApprovalDecision

- Satu langkah per `(applicationId, cycle, seq)`.
- `requiredSignatures` ≥ 1; langkah selesai bila jumlah **pengguna unik** yang menyetujui mencapai angka tersebut.
- Satu pengguna hanya boleh memiliki satu keputusan `APPROVE` per langkah.
- `ApprovalDecision.actingForUserId` terisi bila penandatangan memakai delegasi; UI menampilkannya sebagai "ATAS NAMA".
- `signatureRef` berformat `SIG-<kode>-<seq>-<n>`.

### DocumentItem

- `templateCode` menunjuk `DocTemplate.code`; `code` dokumen biasanya sama dengan template.
- Status: `MISSING` → `RECEIVED` → `VERIFIED` atau `REJECTED`; verifikasi dapat dibatalkan.
- `mandatory` menentukan gate; per segmen municipal ada pemeriksaan tambahan di `isMunicipalPublicDocsComplete()`.

### LegalBinding

Satu per pengajuan. Gate limit mensyaratkan `status` `SIGNED` atau `REGISTERED`; `signingDate` disarankan terisi tetapi tidak diperiksa oleh gate. `REGISTERED` menandakan akta telah diregistrasi. Status awal saat pengikatan dimulai adalah `PENDING`.

### ConditionItem

- `type`: `CP` atau `COVENANT`; `text` berisi uraian.
- `status`: `OPEN`, `SATISFIED`, `WAIVED`.
- Invarian: `SATISFIED` wajib memiliki `evidence`; `WAIVED` wajib memiliki alasan, yang disimpan pada `evidence`. Ditegakkan di `setCondition()`.
- Gate `bookLimit()`: semua `CP` dengan `mandatory = true` harus `SATISFIED` atau `WAIVED`.

### LimitRecord

- Satu record per fasilitas/transaksi (`facilityId`, `transactionNo`, `isMain`), dengan salinan `contractType`, `financingScheme`, `akadType` agar buku limit dapat dibaca tanpa membuka fasilitas.
- `approvedAmount`, `utilized`, `outstandingPrincipal`, `status` (`PROPOSED`, `ACTIVE`, `SUSPENDED`, `EXPIRED`).
- Atribut tanggal: `effectiveFrom` (aktivasi limit), `firstDrawdownDate` (penarikan pertama), `availabilityEndDate`, `targetDisbursementDate`, `expiryDate`, `gracePeriodMonths`, `targetUtilizationPct`.
- `utilized` dan `outstandingPrincipal` hanya bertambah saat pesan DISBURSEMENT di-ACK, bukan saat persetujuan; `firstDrawdownDate` diisi saat ACK pertama bila masih kosong.
- `lmsRef` diisi dari acknowledgment; sebelum itu kosong.
- Invarian: `utilized ≤ approvedAmount` dijaga saat pengajuan pencairan (cek sisa limit per transaksi); satu limit `ACTIVE` per fasilitas; sub-limit hanya dapat dibukukan setelah plafon utama `ACTIVE`.

### Disbursement

- `reference` unik `DIS-YYYY-NNNN` dari `sequences.DIS`.
- Status: `REQUESTED → CHECKED → APPROVED → (SENT) → ACKNOWLEDGED`; jalur gagal `FAILED`, tolak `REJECTED`.
- `limitId` menunjuk transaksi yang ditarik; UI menampilkan sisa per transaksi saat memilih limit.
- `requestedBy` tidak boleh sama dengan verifikator (`checkedBy`) maupun penyetuju (`approvedBy`) — maker–checker.
- `lmsTxnId` diisi saat ACK. ACK juga menambah `utilized`/`outstandingPrincipal` limit dan mengisi `firstDrawdownDate`.

### OutboxMessage

- `idempotencyKey` unik per jenis transaksi:
  - limit: `lim-<limitId>-v<N>`
  - pencairan: `dis-<disbursementId>`
- Status: `QUEUED → SENT → ACKED` atau `FAILED`; simulasi tidak menegakkan batas percobaan.
- Invarian: `approveDisbursement()` menolak pembuatan pesan bila kunci `dis-<id>` sudah ada, apa pun status pesan lama. Retry memakai pesan yang sama, bukan pesan baru.

### Delegation

- `from`/`to` menentukan masa berlaku (ISO); `active` dapat dicabut.
- `maxAmount` membatasi nilai pengajuan yang dapat ditandatangani.
- `scope` membatasi jenis kewenangan (`APPROVAL`, `LIMIT`, `DISBURSEMENT`, `ALL`); `actingFor` baru memakai `ALL`/`APPROVAL`/`LIMIT`.
- Invarian: delegator dan delegate harus pengguna terdaftar dan berbeda (dicek `createDelegation`).

### AuditEntry

- Append-only: tidak ada aksi yang mengubah atau menghapus entri lama.
- `action` berupa konstanta teks (mis. `APPROVAL_SIGN`, `LIMIT_BOOK`, `DISBURSEMENT_APPROVE`).
- `entity`/`entityId` menunjuk objek terkait; `summary` berbahasa Indonesia untuk dibaca auditor.

## Status dan label

Nilai status disimpan dalam bahasa Inggris; label Indonesia berasal dari `lib/labels.ts`. Jangan menulis label ke dalam data. Ringkasan:

| Domain | Nilai |
|--------|-------|
| Application | DRAFT, SUBMITTED, CREDIT_REVIEW, READY_FOR_APPROVAL, IN_APPROVAL, RETURNED, REJECTED, APPROVED, LEGAL_BINDING, LIMIT_ESTABLISHED, CLOSED, CANCELLED |
| Document | MISSING, RECEIVED, VERIFIED, REJECTED |
| Step | PENDING, APPROVED, RETURNED, REJECTED, CANCELLED |
| Legal | PENDING, DRAFTED, SIGNED, REGISTERED |
| Condition | OPEN, SATISFIED, WAIVED |
| Disbursement | REQUESTED, CHECKED, APPROVED, SENT, ACKNOWLEDGED, FAILED, REJECTED |
| Outbox | QUEUED, SENT, ACKED, FAILED |
| Borrower (SLIK) | legalForm: PT/PT_TBK/PERUM/PERUMDA/BUMD/KOPERASI/YAYASAN/PEMERINTAH; ownershipType: BUMN/BUMD/SWASTA_NASIONAL/SWASTA_ASING/PEMERINTAH/CAMPURAN; debtorCategory: KORPORASI/MENENGAH/KECIL/PEMERINTAH; businessScale: BESAR/MENENGAH/KECIL |
| Pembiayaan | financingCategory: MODAL_KERJA/INVESTASI/PROYEK/TRADE_FINANCE; contractType: KMK/KI/PROJECT_FINANCE/BG/LC/OD/SYNDICATION; financingScheme: CONVENTIONAL/SYARIAH; akadType: MURABAHAH/MUDHARABAH/MUSYARAKAH/IJARAH |

## Dataset demo (seed)

| Kode | Status | Catatan |
|------|--------|---------|
| LA-2026-0001 | IN_APPROVAL | Rp 750 M; Head selesai atas nama; Komite 1/3 |
| LA-2026-0002 | CREDIT_REVIEW | Pemda Surabaya; MUN-05 ditolak, MUN-04 belum ada |
| LA-2026-0003 | LIMIT_ESTABLISHED | Limit Rp 120 M; utilised Rp 40 M; 4 pencairan |
| LA-2026-0004 | LEGAL_BINDING | Akta draft Rev.2; CP 1/3 |
| LA-2026-0005 | READY_FOR_APPROVAL | Grade 8; kuorum komite naik |
| LA-2026-0006 | RETURNED | Dikembalikan Kepala Kredit |
| LA-2026-0007 | DRAFT | Baru dikonversi |

Sequence: APP 7, OPP 9, LIM 1, DIS 191. Outbox: 2 ACKED, 1 FAILED (`dis-dis_3`), 1 QUEUED (`dis-dis_4`).

## Menambah entitas/field

1. Tambahkan tipe di `lib/types.ts` dan nilai awal di seed.
2. Perbarui `readDB()`/`writeDB()` bila agregat baru memerlukan normalisasi.
3. Tambahkan aksi di `actions.ts` dengan audit.
4. Perbarui label jika ada enum baru.
5. Tambahkan skenario uji di `08-test-plan.md`.
