# 09 — Checklist Review

Dipakai sebelum merge atau demo. Fokus pada hal yang mudah rusak tanpa terlihat di layar.

## 1. Wajib untuk setiap perubahan

- [ ] `npx tsc --noEmit` bersih.
- [ ] `npm run seed` berhasil dan hitungan seed tidak berubah tanpa alasan.
- [ ] Mutasi baru berada di `lib/actions.ts`, memakai `requireUser()`, `guard()`, dan `mutate()`.
- [ ] Setiap `mutate()` yang mengubah status menulis `audit()`.
- [ ] Galat ditangani dengan `flash(returnTo, pesan, "err")`; tidak ada error mentah ke pengguna.
- [ ] Server Action selesai dengan `revalidatePath("/", "layout")` dan flash sukses.
- [ ] Tidak ada penulisan `data/los.json` dari komponen atau halaman.
- [ ] Nomor dokumen baru memakai `nextSequence()`.

## 2. Invarian domain

### Pengajuan
- [ ] `DRAFT` hanya dapat diubah pemilik/ADMIN.
- [ ] Submit mensyaratkan KYC `VERIFIED` dan tidak ada dokumen `stage: INTAKE` berstatus `MISSING`.
- [ ] Konversi hanya dari prospek `WON`; fasilitas dan checklist dokumen terbentuk sekali.
- [ ] Konversi mensyaratkan `profileCompleteness(borrower).ok` (data SLIK, kepemilikan 99–101%, UBO).
- [ ] Profil debitur dapat diubah pra-konversi lewat `/borrowers/[id]`; hanya ADMIN atau RM pemilik prospek/pengajuan (`canEditBorrower`).
- [ ] `READY_FOR_APPROVAL` mensyaratkan rating dan memo.
- [ ] Siklus bertambah saat dikirim ulang, bukan saat revisi.

### Persetujuan
- [ ] Langkah dibuat dari matriks saat kirim; perubahan matriks tidak mengubah langkah lama.
- [ ] Kuorum menghitung pengguna unik.
- [ ] Pengguna tidak dapat menandatangani tahap yang sama dua kali.
- [ ] Reject/Return membatalkan langkah `PENDING` lain pada siklus itu.
- [ ] Delegasi mensyaratkan peran berbeda, aktif, dalam tanggal, dan `amount <= maxAmount`.
- [ ] `actingForUserId` dan "atas nama" tercatat pada keputusan dan audit.

### Legal, limit, pencairan
- [ ] `setCondition` menolak `SATISFIED` tanpa bukti dan `WAIVED` tanpa alasan.
- [ ] `bookLimit` hanya dari `LEGAL_BINDING`/`LIMIT_ESTABLISHED`, perjanjian `SIGNED`/`REGISTERED`, CP wajib tertutup, dan belum ada limit aktif per fasilitas.
- [ ] Sub-limit hanya dibukukan setelah plafon utama induk `ACTIVE`.
- [ ] `LimitRecord` per transaksi memuat `transactionNo`, `isMain`, kontrak/skema/akad, tanggal aktivasi, masa tersedia, target pencairan, grace.
- [ ] Utilisasi tidak berubah sebelum ACK; ACK juga menambah `outstandingPrincipal` dan mengisi `firstDrawdownDate`.
- [ ] `requestDisbursement` menghitung `REQUESTED/CHECKED/APPROVED/SENT` sebagai pending.
- [ ] Pengaju tidak dapat memverifikasi/menyetujui pencairan.
- [ ] Approve pencairan menolak kunci `dis-<id>` yang sudah ada.
- [ ] Retry hanya untuk `FAILED`; ACK bersifat final.

### Outbox
- [ ] Kunci idempotensi stabil antar percobaan.
- [ ] Satu `refId` tidak memiliki dua pesan sejenis dengan kunci sama.
- [ ] Efek ACK sesuai jenis: `lmsRef` untuk limit, `lmsTxnId` + utilisasi untuk pencairan.

## 3. Keamanan

- [ ] Aksi baru memiliki guard peran eksplisit; jangan mengandalkan `requireUser()` saja.
- [ ] Cakupan data diperiksa untuk halaman yang menampilkan pengajuan (`canSeeApplication`).
- [ ] Tidak ada rahasia di repositori atau seed.
- [ ] Input angka divalidasi (`Number.isFinite`, > 0) sebelum dipakai.
- [ ] Tidak menambah endpoint API publik yang melewati guard.

## 4. UI dan konsistensi

- [ ] Status domain Inggris; label tampil dari `lib/labels.ts`.
- [ ] Tombol aksi disembunyikan untuk peran yang tidak berhak **dan** aksi tetap dijaga.
- [ ] Flash `ok`/`err` muncul setelah redirect.
- [ ] Form memakai `returnTo` agar pengguna kembali ke tab yang benar.
- [ ] Tabel dapat digulir horizontal pada layar sempit.
- [ ] Angka rupiah memakai `fmtShort`/`fmtNum`, tanggal `fmtDateTime`.

## 5. Dokumentasi

- [ ] Perubahan gate/status diselaraskan ke BRD, TRD, FSD, dan knowledge base.
- [ ] Perubahan alur dicatat di `07-devlog.md` bila mengubah keputusan desain.
- [ ] Graf pengetahuan dibangun ulang: `node scripts/build_knowledge_graph.mjs`.
- [ ] Word diekspor ulang bila Markdown berubah: `python3 scripts/md2docx.py docs/brd.md deliverables/BRD-NusaLOS.docx` (sama untuk TRD/FSD).
- [ ] Deck diperbarui bila angka atau alur demo berubah: `python3 scripts/build_deck.py`.

## 6. Celah yang diketahui (jangan dianggap selesai)

- Login mock tanpa kata sandi/MFA.
- Halaman `/admin/*` tidak dijaga di level halaman.
- Tidak ada job SLA atau outbox otomatis.
- `LIMIT_UPDATE` dan scope delegasi `DISBURSEMENT` belum dipakai.
- Unggahan dokumen hanya metadata.
- Penyimpanan JSON, bukan basis data transaksional; kuorum rentan race pada beban paralel.
- `ApprovalStep.minGrade`, `AuditEntry.before/after`, dan `User.approvalLimit` belum ditegakkan/diisi.

Jika perubahan menyentuh salah satu celah ini, perbarui dokumen dan `08-test-plan.md` sekaligus.
