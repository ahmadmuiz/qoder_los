# 06 — Keamanan, Peran, dan Audit

Referensi: `middleware.ts`, `lib/auth.ts`, fungsi `guard()` di `lib/actions.ts`, `lib/types.ts` (`AuditEntry`, `User`), layar `app/(console)/admin/audit/page.tsx`.

## 1. Model keamanan yang berlaku

Aplikasi ini adalah **lingkungan demonstrasi**. Keamanan yang diterapkan cukup untuk menunjukkan pola yang benar, tetapi bukan untuk produksi tanpa penggantian lapisan identitas.

| Lapisan | Implementasi sekarang | Status produksi |
|---------|-----------------------|-----------------|
| Identitas | Pemilihan akun di `/login`, cookie `los_uid` (mock SSO) | OIDC/SAML dengan bank IdP, MFA |
| Sesi | Cookie `httpOnly`, `sameSite=lax`, umur 30 hari | Sesi pendek + refresh token, idle timeout |
| Proteksi rute | `middleware.ts` memeriksa keberadaan cookie | Middleware + verifikasi token di server |
| Otorisasi aksi | `requireUser()` + `guard(user, roles)` di setiap Server Action | Sama, ditambah policy engine bila perlu |
| Cakupan data | RM hanya melihat pengajuan miliknya; peran lain melihat semua | Tambah unit/cabang/segmen |
| CSRF | Server Action Next.js (same-origin, token internal) | Pertahankan; jangan buat endpoint POST manual |
| Audit | `audit()` di dalam `mutate()` yang sama | Kirim ke SIEM/WORM, retensi sesuai kebijakan |

**Yang tidak ada dan tidak boleh diasumsikan ada:** kata sandi, MFA, enkripsi at-rest khusus, pembatasan laju login, enkripsi kolom, dan pemisahan basis data per unit. Jangan memakai data nyata di lingkungan ini.

## 2. Alur sesi

1. `/login` menampilkan 14 akun seed. `loginAs` menulis cookie `los_uid` berisi id pengguna, lalu redirect ke `/`.
2. `middleware.ts` mengalihkan permintaan tanpa cookie ke `/login?next=…`. Rute publik hanya `/login`.
3. `getCurrentUser()` membaca id dari cookie dan mencari pengguna dengan `active === true`. Pengguna nonaktif dianggap tidak login.
4. `requireUser()` melempar error bila tidak ada sesi; setiap Server Action memanggilnya lebih dulu.
5. `logout` menghapus cookie.

Catatan: `loginAs` tidak memverifikasi kata sandi karena memang tidak ada. Untuk produksi, ganti seluruh fungsi ini dengan callback IdP dan **jangan** mempertahankan pemilihan akun.

## 3. Matriks otorisasi aksi

`guard` adalah daftar peran yang diizinkan; penolakan menghasilkan pesan melalui `flash(..., "err")`.

| Aksi | Peran diizinkan | Guard tambahan di dalam `mutate` |
|------|-----------------|----------------------------------|
| `createOpportunity` | RM | — |
| `moveOpportunity` | RM, ADMIN | — |
| `convertOpportunity` | RM, ADMIN | Prospek harus `WON` |
| `updateApplicationDraft` | pemilik atau ADMIN | Status `DRAFT` |
| `submitApplication` | pemilik saja | `DRAFT`, KYC `VERIFIED`, tidak ada dokumen intake `MISSING` |
| `claimForReview` | ANALYST, ADMIN | Status `SUBMITTED`/`CREDIT_REVIEW` |
| `attachDocument` | pemilik atau ADMIN | Dokumen ada |
| `reviewDocument` | ANALYST, LEGAL, COMPLIANCE, ADMIN | Dokumen ada |
| `runRating`, `saveMemo`, `markReadyForApproval` | ANALYST, ADMIN | Status `CREDIT_REVIEW` |
| `sendToApproval` | CREDIT_HEAD, ANALYST, ADMIN | `READY_FOR_APPROVAL` + rating |
| `resubmitApplication` | pemilik atau ADMIN | Status `RETURNED` |
| `decideStep` | peran tahap atau delegasi | Langkah `PENDING`, belum menandatangani, catatan untuk reject/return |
| `startLegalBinding`, `updateLegalBinding` | LEGAL, ADMIN | Status `APPROVED` / dokumen ada |
| `setCondition` | LEGAL, OPS, COMPLIANCE, ANALYST, ADMIN | Bukti wajib untuk `SATISFIED`; alasan wajib untuk `WAIVED` |
| `bookLimit` | OPS, ADMIN | `LEGAL_BINDING`, perjanjian signed/registered, CP wajib tertutup, belum ada limit aktif |
| `requestDisbursement` | pemilik atau ADMIN | Limit aktif, CP tertutup, nominal ≤ tersedia − pending |
| `checkDisbursement` | OPS, ADMIN | Status `REQUESTED`, bukan pengaju |
| `approveDisbursement` | OPS, CREDIT_HEAD, ADMIN | Status `CHECKED`, bukan pengaju, kunci idempotensi belum ada |
| `rejectDisbursement` | OPS, CREDIT_HEAD, ADMIN | Status `REQUESTED`/`CHECKED` |
| `processOutbox`, `retryOutbox` | OPS, ADMIN | Status pesan sesuai |
| `toggleUser` | ADMIN | Tidak dapat menonaktifkan diri sendiri |
| `createDelegation`, `revokeDelegation` | ADMIN, CREDIT_HEAD | Delegator ≠ penerima, pengguna ada |
| `markNotification`, `markAllNotifications` | semua pengguna login | Hanya notifikasi milik sendiri |

Prinsip: **otorisasi tidak bergantung pada UI**. Tombol yang disembunyikan bukan kontrol keamanan; guard di server yang menentukan.

## 4. Cakupan data

`canSeeApplication(db, user, app)`:

- Peran ADMIN, AUDITOR, CREDIT_HEAD, COMMITTEE, ANALYST, LEGAL, OPS, COMPLIANCE melihat semua pengajuan.
- RM hanya melihat pengajuan dengan `ownerId === user.id`.
- Detail pengajuan memakai `notFound()` bila tidak berhak, sehingga keberadaan data tidak bocor lewat 403.

Daftar dan dashboard memakai `visibleApplications`. Pipeline, limit, pencairan, dan antarmuka menampilkan data lintas pengajuan untuk peran operasional; ini disengaja untuk demonstrasi, tetapi di produksi perlu pembatasan per unit.

## 5. Jejak audit

`AuditEntry` ditulis oleh `audit(db, user, action, entity, entityId, summary)` di dalam transaksi `mutate()` yang sama dengan perubahan data. Jika perubahan gagal, audit tidak tertulis; jika berhasil, audit pasti ada.

| Field | Isi |
|-------|-----|
| `at` | Waktu ISO |
| `actorId`, `actorName` | Pelaku (bukan delegator) |
| `action` | Kode aksi, mis. `APPROVAL_SIGN`, `LIMIT_BOOK`, `LMS_ACK` |
| `entity`, `entityId` | Objek yang berubah |
| `summary` | Kalimat berbahasa Indonesia, termasuk "atas nama" bila delegasi |
| `before`, `after` | Dicadangkan untuk diff; belum diisi oleh aksi saat ini |

Aksi yang tercatat: login tidak diaudit; pembuatan/pergerakan prospek, konversi, perubahan draft, submit, klaim, unggah/verifikasi dokumen, rating, memo, siap persetujuan, kirim persetujuan, resubmit, tanda tangan/tolak/kembalikan, final approval, mulai/perbarui legal, kondisi, pembukuan limit, permintaan/verifikasi/persetujuan/penolakan pencairan, ACK/retry LMS, toggle pengguna, buat/cabut delegasi.

Audit **tidak dapat diubah atau dihapus** melalui UI; tidak ada aksi hapus. Namun file JSON masih dapat diedit manual — di produksi gunakan tabel append-only dan kirim ke penyimpanan WORM.

Layar **Administrasi → Jejak audit** menampilkan seluruh entri dengan pencarian teks pada aktor, aksi, atau ringkasan. Halaman ini hanya membaca data dan tidak memiliki guard peran; Auditor memakai layar ini sebagai bukti, sementara pembatasan akses halaman administrasi secara umum masih mengandalkan kontrol visibilitas di navigasi. Perketat sebelum produksi (lihat checklist nomor 4).

## 6. Kontrol maker–checker

| Proses | Pemisahan |
|--------|-----------|
| Persetujuan kredit | Kuorum per tahap; pengguna yang sama tidak dapat menyetujui dua kali pada tahap yang sama |
| Delegasi | Keputusan tercatat atas penerima delegasi + `actingForUserId`; tidak boleh mendadak menjadi peran lain tanpa delegasi |
| Pencairan | Pengaju tidak boleh memverifikasi atau menyetujui; verifikator dan penyetuju dapat orang yang sama hanya bila bukan pengaju (demo `dis_4`), produksi disarankan tiga mata |
| Limit | Pembukuan oleh OPS setelah Legal menandatangani; tidak ada jalur pintas dari status `APPROVED` |

## 7. Checklist pengerasan sebelum produksi

1. Ganti mock login dengan OIDC + MFA; hapus pemilihan akun.
2. Tambahkan atribut `Secure` pada cookie dan domain terbatas; aktifkan HSTS.
3. Tambahkan rate limiting pada login dan aksi tulis.
4. Terapkan cakupan data per unit/segmen, bukan hanya RM.
5. Ganti penyimpanan JSON dengan basis data transaksional; gunakan `SELECT … FOR UPDATE` untuk kuorum dan saldo limit.
6. Kirim audit ke SIEM/WORM; tambahkan `before/after` untuk perubahan sensitif.
7. Tambahkan pemindaian unggahan dokumen (tipe, ukuran, malware) — simulasi hanya menyimpan nama berkas.
8. Pisahkan kredensial integrasi LMS ke secret manager; gunakan mTLS dan rotasi kunci.
9. Uji ulang seluruh skenario `08-test-plan.md` pada lingkungan baru.
