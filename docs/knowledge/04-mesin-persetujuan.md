# 04 — Mesin Persetujuan dan Delegasi

Referensi: `lib/workflow.ts` (`resolveApprovalMatrix`), `lib/actions.ts` (`sendToApproval`, `decideStep`, `previewMatrix`), `lib/auth.ts` (`actingFor`), `scripts/seed.ts` (`doaRules`, `delegations`).

## 1. Prinsip desain

Matriks kewenangan **tidak ditulis di kode sebagai if/else**. Matriks adalah data (`DoaRule[]`) yang dapat diubah lewat `data/los.json`, sementara algoritma pemilihan aturan berada di satu fungsi murni. Konsekuensi:

- Aturan baru cukup menambah baris `DoaRule`; tidak ada rilis kode.
- Uji matriks dapat dilakukan tanpa database lewat `previewMatrix` di layar **Administrasi → Matriks DoA**.
- Perubahan matriks tidak mengubah riwayat: `ApprovalStep` yang sudah terbentuk menyimpan salinan judul, peran, jumlah tanda tangan, dan SLA.

## 2. Struktur data

```ts
interface DoaStepTemplate { role: Role; title: string; signatures: number; slaHours: number }

interface DoaRule {
  id: string;
  segment: Segment | "ALL";
  amountFrom: number;   // inklusif
  amountTo: number;     // eksklusif
  minGrade?: number;    // dicadangkan; eskalasi grade saat ini dilakukan algoritma
  steps: DoaStepTemplate[];
  requiresCompliance: boolean;
  note: string;
}
```

Aturan bawaan seed:

| Aturan | Segmen | Plafon | Tahap |
|--------|--------|--------|-------|
| doa_1 | ALL | ≤ Rp 25 M | Head of Credit (1) |
| doa_2 | ALL | > 25 M – 100 M | Head of Credit (1) → Credit Committee (2) |
| doa_3 | ALL | > 100 M – 500 M | Head of Credit (1) → Credit Committee (3) |
| doa_4 | ALL | > 500 M | Head of Credit (1) → Credit Committee (3) → Board Credit Committee (2) |
| doa_mun | MUNICIPAL | 0 – 100 M | Head of Credit (1) → Credit Committee (2), `requiresCompliance: true` |

`minGrade` ada di tipe tetapi belum dipakai; eskalasi risiko ditangani langsung oleh algoritma (bagian 3).

## 3. Algoritma `resolveApprovalMatrix`

Urutan evaluasi (semua di `lib/workflow.ts`):

1. **Filter kelayakan** — aturan dengan `segment` sama atau `ALL`, dan `amountFrom <= amount < amountTo`.
2. **Prioritas kekhususan** — bila ada beberapa kandidat, aturan bersegmen khusus menang atas `ALL`. Dengan seed, pinjaman daerah Rp 50 M memakai `doa_mun`, bukan `doa_2`.
3. **Fallback** — jika tidak ada yang cocok (misalnya nominal di luar seluruh band), dipakai aturan terakhir; jangan mengandalkan perilaku ini di produksi, pastikan band menutup semua nominal.
4. **Compliance** — bila segmen `MUNICIPAL` atau `requiresCompliance` dan belum ada tahap `COMPLIANCE`, ditambahkan *Compliance Clearance* (1 tanda tangan, 16 jam).
5. **Eskalasi grade ≥ 7** — bila belum ada tahap `COMMITTEE`, ditambahkan *Risk Management Committee* (1 tanda tangan, 48 jam); bila sudah ada, `signatures` komite dinaikkan satu.
6. **Bentuk langkah** — setiap template dikembalikan sebagai `[template]` (array satu elemen) lalu di-`flat()` oleh pemanggil. Struktur bersarang ini disiapkan untuk tahap paralel; saat ini selalu serial.

Verifikasi cepat ada di akhir `scripts/seed.ts`:

```
app_1: Head of Credit(1) -> Credit Committee(3) -> Board Credit Committee(2)
```

### Catatan penting

- Kuorum menghitung **pengguna unik** yang menyetujui, bukan jumlah klik.
- Dua tahap dengan peran sama (dua langkah `COMMITTEE` pada `doa_4`) boleh ditandatangani orang yang sama; pemisahan tugas di level komite diatur kebijakan bank, bukan kode.
- `approvalLimit` pada `User` hanya informasi; pembatasan nominal dilakukan oleh pemilihan band, bukan per pengguna.
- Perubahan grade setelah langkah terbentuk **tidak** membentuk ulang langkah. Untuk mengubah jalur, pengajuan harus dikembalikan (`RETURN`) lalu dikirim ulang.

## 4. Siklus dan pembentukan langkah

`sendToApproval` (CREDIT_HEAD/ANALYST/ADMIN):

1. Status harus `READY_FOR_APPROVAL` dan rating tersedia.
2. `cycle` = nilai tertinggi siklus lama + 1 (atau 1 untuk pengiriman pertama).
3. Matriks dihitung dari segmen, nominal, dan grade saat itu.
4. Setiap langkah diberi `dueAt`: langkah pertama `now + slaHours`, langkah berikutnya `now + (idx+1) hari + slaHours` sebagai perkiraan; `dueAt` dihitung ulang ketika langkah menjadi aktif.
5. `app.status = IN_APPROVAL`; kondisi CP/covenant default dibuat bila belum ada (`defaultConditions`).
6. Notifikasi `TASK` dikirim ke seluruh pemegang peran langkah pertama (`notifyApprovers`).

Siklus kedua terjadi bila pengajuan `RETURNED` lalu `resubmitApplication` → `CREDIT_REVIEW` → `markReadyForApproval` → `sendToApproval`. Langkah siklus lama tetap tersimpan sebagai riwayat.

## 5. Eksekusi keputusan `decideStep`

Pemeriksaan berurutan:

| # | Pemeriksaan | Pesan bila gagal |
|---|-------------|------------------|
| 1 | Langkah ada dan `PENDING` | Tahap ini sudah tidak aktif. |
| 2 | Pengguna berperan sesuai tahap **atau** memegang delegasi yang sah | Anda tidak berwenang menandatangani tahap … |
| 3 | Pengguna belum menyetujui tahap yang sama | Anda sudah menandatangani tahap ini. |
| 4 | Catatan wajib untuk `REJECT`/`RETURN` | Catatan wajib diisi … |

Setiap keputusan menghasilkan `ApprovalDecision` dengan `signatureRef` berpola `SIG-<kode>-<seq>-<urut>` dan `actingForUserId` bila bertindak atas nama.

- **APPROVE**: jika jumlah penyetuju unik < `requiredSignatures`, notifikasi tanda tangan tambahan dikirim dan langkah tetap `PENDING`. Jika kuorum tercapai, langkah `APPROVED`, langkah berikutnya diaktifkan (SLA dimulai ulang), dan notifikasi dikirim. Bila tidak ada langkah tersisa, `app.status = APPROVED`, notifikasi ke LEGAL dan pemilik.
- **REJECT**: langkah `REJECTED`, seluruh langkah `PENDING` pada siklus itu `CANCELLED`, pengajuan `REJECTED`.
- **RETURN**: sama seperti reject tetapi status `RETURNED`; pemilik dapat merevisi dan mengirim ulang.

Penolakan/pengembalian menghentikan siklus; tidak ada langkah yang dapat diaktifkan kembali pada siklus yang sama.

## 6. Delegasi

Model: `Delegation { delegatorId, delegateId, scope, maxAmount, from, to, reason, active, approvedBy }`.

- Dibuat oleh ADMIN/CREDIT_HEAD di **Administrasi → Delegasi** (`createDelegation`); delegator dan penerima tidak boleh sama; rentang tanggal wajib.
- `activeDelegationsFor` memeriksa `active`, `from <= now <= to`.
- `actingFor(db, user, role, amount)` mengembalikan delegator bila: peran pengguna **berbeda** dari peran tahap, ada delegasi aktif dengan scope `ALL`/`APPROVAL`/`LIMIT`, dan `amount <= maxAmount`.
- Keputusan tetap tercatat atas `userId` penerima delegasi, dengan `actingForUserId` pengganti dan penanda "ATAS NAMA <nama>" pada audit serta label UI.
- Pencabutan (`revokeDelegation`) hanya menonaktifkan; riwayat keputusan tidak berubah.

Delegasi seed: Hendra Wijaya (CREDIT_HEAD) → Rudi Santoso (COMMITTEE), scope `ALL`, plafon Rp 1 T, relevan untuk skenario demo tanda tangan atas nama.

### Batasan yang disengaja

- Delegasi tidak mencakup peran `OPS` untuk verifikasi/penyetujuan pencairan; maker–checker pencairan dijelaskan di `03-alur-proses.md`.
- Tidak ada delegasi berantai (A→B→C); hanya satu tingkat.
- Scope `DISBURSEMENT` didefinisikan di tipe tetapi `actingFor` belum memakainya; jangan mengandalkannya sebelum diperluas.

## 7. SLA

`ROLE_SLA` menjadi default bila template tidak menentukan `slaHours`. Nilai seed: RM 24, ANALYST 24, CREDIT_HEAD 24, COMMITTEE 48, LEGAL 40, OPS 16, COMPLIANCE 16, ADMIN 8, AUDITOR 0.

`dueAt` disimpan pada langkah. Layar **Tugas** dan **Notifikasi** menampilkan sisa waktu relatif; tidak ada job latar yang mengubah status karena lewat SLA. Eskalasi otomatis harus ditambahkan sebagai proses terjadwal di produksi.

## 8. Mengubah mesin dengan aman

1. Tambah/ubah aturan di `seed.ts`, jalankan `npm run seed`, lalu bandingkan hasil di layar Matriks DoA untuk beberapa nominal dan segmen.
2. Jangan mengubah `resolveApprovalMatrix` tanpa menambah kasus uji nominal batas (`amountFrom` inklusif, `amountTo` eksklusif).
3. Jika menambah peran baru, perbarui `ROLE_SLA`, `ROLE_LABEL`, dan `HOLDER_ROLES`, lalu pastikan notifikasi sampai ke pengguna yang tepat.
4. Jalankan `npx tsc --noEmit` dan ulangi skenario TC-09 s.d. TC-15 di `08-test-plan.md`.
