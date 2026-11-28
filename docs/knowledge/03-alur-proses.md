# 03 — Alur Proses End-to-End

Dokumen ini memetakan setiap tahap bisnis ke fungsi di `lib/actions.ts`, prasyaratnya, dan efek sampingnya (audit, notifikasi, outbox). Gunakan bersama stepper di `app/(console)/applications/[id]/page.tsx`.

## 0. Pipeline dan master nasabah

| Langkah | Aksi | Fungsi | Efek |
|---------|------|--------|------|
| Catat prospek | Form tiga bagian di `/pipeline` (debitur, proyek, struktur pembiayaan) | `createOpportunity` | Prospek baru stage `PROSPECT`, kode `OPP-YYYY-NNNN`, debitur baru bila dipilih, audit `OPP_CREATE` |
| Lengkapi profil | Tautan "Profil debitur" pada kartu → `/borrowers/[id]` | `updateProfile`, `addShareholder`, `updateShareholder`, `removeShareholder` | Profil SLIK dan pemegang saham tersimpan; audit `PROFILE_UPDATE` / `SHAREHOLDER_*` |
| Pindah tahap | Pilih tahap → Pindah | `moveOpportunity` | Stage berubah, audit `PIPELINE_MOVE` |
| Konversi | Tombol pada prospek WON | `convertOpportunity` | Pengajuan `DRAFT` + fasilitas awal + checklist dokumen dari template; audit; notifikasi ANALYST |

Prasyarat konversi: stage `WON`, belum pernah dikonversi, dan `profileCompleteness(borrower).ok` — data SLIK wajib terisi, kepemilikan saham 99–101%, serta ada pemegang saham pengendali (UBO). Bila belum, server menolak dengan daftar field kurang dan mengarahkan ke tautan Profil debitur. Halaman master nasabah memakai otorisasi `canEditBorrower()`: ADMIN atau RM yang memiliki prospek/pengajuan debitur tersebut. Checklist dokumen dibuat dengan status `MISSING` dari `requiredTemplatesFor(templates, segment)`.

Catatan formulir: kolom nominal prospek sengaja tidak memakai atribut `step`; nilai rupiah bulat (mis. 850000000000) akan gagal `stepMismatch` bila `step` berpangkal 1.

## 1. Draf (RM)

- `updateApplicationDraft` mengubah tujuan, nominal, tenor, pricing, dan fasilitas. Hanya pemilik (atau ADMIN) dan hanya saat `DRAFT`/`RETURNED`/`CREDIT_REVIEW`.
- `attachDocument` menandai dokumen `RECEIVED` dan menyimpan nama berkas; hanya pemilik atau ADMIN.
- `submitApplication`:
  - Hanya pemilik pengajuan, status `DRAFT`.
  - Borrower `kycStatus === "VERIFIED"`.
  - Tidak ada dokumen `stage = INTAKE` berstatus `MISSING`.
  - Status menjadi `SUBMITTED`, `submittedAt` diisi, `cycle = 1`; ANALYST dinotifikasi.

## 2. Review Kredit (Analis)

| Aksi | Fungsi | Catatan |
|------|--------|---------|
| Ambil review | `claimForReview` | Status `SUBMITTED → CREDIT_REVIEW`; `analystId` diisi |
| Unggah/verifikasi dokumen | `attachDocument`, `reviewDocument` | `reviewDocument` menerima VERIFY/REJECT + remarks |
| Jalankan rating | `runRating` | Memakai `scoreRisk` dari data keuangan & collateral; menyimpan grade/band/faktor |
| Simpan memo | `saveMemo` | Ringkasan, kekuatan, kelemahan, mitigasi, rekomendasi |
| Siap persetujuan | `markReadyForApproval` | `canSubmitForApproval` memeriksa dokumen wajib `VERIFIED`, rating, memo, kelengkapan municipal |

`canSubmitForApproval` mengembalikan `{ ok, reasons[] }`; alasan ditampilkan di banner sehingga pengguna tahu apa yang kurang.

## 3. Persetujuan

- `sendToApproval` (ANALYST/CREDIT_HEAD/ADMIN):
  - Status harus `READY_FOR_APPROVAL`, rating tersedia.
  - Siklus dihitung dari siklus pengajuan dan langkah tersimpan: kirim pertama memakai `cycle = 1`, pengiriman ulang memakai nilai tertinggi + 1.
  - `resolveApprovalMatrix(doaRules, segment, amount, grade)` menghasilkan langkah; setiap langkah disimpan dengan `PENDING`; langkah pertama aktif dengan `dueAt = now + slaHours`, langkah lain memakai perkiraan dan dihitung ulang saat aktif.
  - Approver langkah pertama dinotifikasi (termasuk delegate).
- `decideStep`:
  - Validasi peran/delegasi melalui `actingFor(db, user, step.role, app.requestedAmount)`.
  - Menolak tanda tangan ganda oleh pengguna yang sama dalam satu langkah.
  - APPROVE menambah keputusan; bila kuorum tercapai, langkah `APPROVED` dan langkah berikutnya diaktifkan.
  - Bila seluruh langkah selesai: `app.status = APPROVED`, `decidedAt` diisi, LEGAL dinotifikasi.
  - RETURN → `RETURNED`; REJECT → `REJECTED`. Catatan wajib.
  - Setiap keputusan menyimpan `signatureRef` dan `actingForUserId` bila delegasi.
- `resubmitApplication` (pemilik/ADMIN): `RETURNED → CREDIT_REVIEW`; ANALYST dinotifikasi. Setelah revisi dan `markReadyForApproval`, pengiriman ulang membuat langkah pada siklus baru.

## 4. Legal dan CP

- `startLegalBinding`: `APPROVED → LEGAL_BINDING`, membuat `LegalBinding` berstatus `PENDING`.
- `updateLegalBinding`: jenis perjanjian, nomor akta, notaris, tanggal penandatanganan, materai, status (`DRAFTED`/`SIGNED`/`REGISTERED`), catatan. Hanya LEGAL/ADMIN.
- `setCondition`: mengubah status CP/covenant.
  - `SATISFIED` wajib `evidence`.
  - `WAIVED` wajib alasan (disimpan pada `evidence`).
  - Audit `CONDITION_UPDATE`.

## 5. Limit

- `bookLimit` (OPS/ADMIN), per fasilitas/transaksi:
  - Status pengajuan `LEGAL_BINDING` atau `LIMIT_ESTABLISHED` (untuk membukukan transaksi berikutnya).
  - `LegalBinding.status` `SIGNED` atau `REGISTERED`.
  - Tidak ada CP wajib berstatus `OPEN`.
  - Fasilitas belum memiliki limit `ACTIVE`.
  - Bila `facility.subLimitOf` terisi, plafon utama induk harus sudah `ACTIVE`; pesan penolakan "Plafon utama harus dibukukan terlebih dahulu sebelum sub-limit."
  - Membuat `LimitRecord` `ACTIVE` berisi `transactionNo`, `isMain`, `contractType`, `financingScheme`, `akadType`, `effectiveFrom`, `availabilityEndDate`, `targetDisbursementDate`, `gracePeriodMonths`, `targetUtilizationPct`, menulis outbox `LIMIT_BOOKING` (`lim-<id>-v1`), audit `LIMIT_BOOK`, dan notifikasi ke pemilik pengajuan.
- Status pengajuan menjadi `LIMIT_ESTABLISHED` (bukan CLOSED; penutupan oleh LMS di luar demo).

## 6. Pencairan

| Aksi | Fungsi | Prasyarat | Efek |
|------|--------|-----------|------|
| Ajukan | `requestDisbursement` | Pemilik, status `LIMIT_ESTABLISHED`, limit transaksi `ACTIVE`, CP wajib tertutup, nominal ≤ sisa limit transaksi dikurangi pencairan berjalan | `Disbursement` `REQUESTED` pada `limitId` transaksi terpilih, audit, notifikasi OPS |
| Verifikasi | `checkDisbursement` | OPS/ADMIN, status `REQUESTED`, pengaju ≠ verifikator | Status `CHECKED`, `checkedBy` |
| Setujui | `approveDisbursement` | OPS/CREDIT_HEAD/ADMIN, status `CHECKED`, pengaju ≠ penyetuju, kunci outbox belum ada | Status `APPROVED`, outbox `DISBURSEMENT` QUEUED, audit, notifikasi OPS |
| Tolak | `rejectDisbursement` | OPS/CREDIT_HEAD/ADMIN, status `REQUESTED`/`CHECKED` | Status `REJECTED`, alasan pada catatan, notifikasi RM |
| Kirim/Retry | `processOutbox`, `retryOutbox` | OPS/ADMIN; kirim menerima `QUEUED`/`FAILED`, retry hanya `FAILED` | Simulasi ACK: `ACKED`, `lmsTxnId`, `utilized` dan `outstandingPrincipal` bertambah, `firstDrawdownDate` terisi bila kosong. Tidak ada jalur gagal pada simulasi; batas percobaan dan backoff harus ditambahkan di produksi |

Perhitungan sisa limit memperhitungkan pencairan berjalan (`REQUESTED`, `CHECKED`, `APPROVED`, `SENT`) agar tidak terjadi overdisbursement.

## 7. Notifikasi dan SLA

- `notify`/`notifyRole`/`notifyApprovers` menulis notifikasi in-app dengan tautan kontekstual.
- `notifyApprovers` menyertakan pemegang peran dan delegate aktif untuk nilai terkait.
- `slaState(step)` di `lib/queries.ts` memberi label "Lewat SLA n hr", "Jatuh tempo hari ini/besok", atau "n hari lagi" berdasarkan `dueAt`.
- Dasbor menampilkan langkah dengan tenggat ≤ 3 hari; laporan menghitung persentase langkah selesai tepat waktu.

## 8. Jejak audit

Setiap aksi memanggil `audit(db, user, action, entity, entityId, summary)` di dalam `mutate()`. Contoh action: `OPP_CREATE`, `PROFILE_UPDATE`, `SHAREHOLDER_ADD/UPDATE/REMOVE`, `APPLICATION_CREATE`, `APPLICATION_SUBMIT`, `DOCUMENT_VERIFY`, `RATING_RUN`, `APPROVAL_SIGN`, `APPROVAL_RETURN`, `APPROVAL_FINAL`, `LEGAL_UPDATE`, `LIMIT_BOOK`, `DISBURSEMENT_REQUEST/CHECK/APPROVE/REJECT`, `LMS_ACK`, `LMS_RETRY`, `DELEGATION_CREATE/REVOKE`.

## 9. Titik rawan saat mengubah alur

1. Menambah status baru: perbarui `AppStatus`, label, stepper, dan semua guard transisi.
2. Menambah aksi yang mengubah status: selalu tulis audit dan notifikasi dalam `mutate()` yang sama.
3. Jangan menghitung ulang `requiredSignatures` dari UI; selalu gunakan langkah yang tersimpan.
4. Jangan menambah utilisasi/outstanding limit di luar ACK outbox.
5. Saat menambah kolom wajib pada pengajuan, perbarui `canSubmitForApproval` dan seed agar demo tidak macet.
6. Saat menambah field wajib profil, perbarui `profileCompleteness`; jika tidak, prospek di seed dapat gagal dikonversi.
7. Jangan menaruh `step` pada input nominal rupiah; gunakan validasi `min` saja atau `step` yang selaras dengan nilai.
