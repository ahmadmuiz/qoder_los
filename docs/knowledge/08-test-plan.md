# 08 — Rencana dan Hasil Pengujian

Rencana UAT 34 skenario dari FSD §8, ditambah prosedur regresi dan status eksekusi. Status yang jujur lebih berguna daripada klaim "semua lulus".

## 1. Persiapan lingkungan

```bash
npm run seed        # menimpa data/los.json dengan dataset demo
npm run dev         # http://localhost:4310
npx tsc --noEmit    # pemeriksaan tipe
```

Identitas demo (pilih di `/login`):

| Nama | Peran | Dipakai untuk |
|------|-------|---------------|
| Budi Hartono | RM | Pipeline, pengajuan, pencairan |
| Rina Kusuma | RM | Segmen SOE/MUNICIPAL |
| Aditya Pratama | ANALYST | Dokumen, rating, memo |
| Maya Sari | ANALYST | Pemeriksaan silang |
| Hendra Wijaya | CREDIT_HEAD | Kirim persetujuan, delegasi |
| Dewi / Rudi / Siti / Agus | COMMITTEE | Kuorum |
| Anton Nugroho | LEGAL | Pengikatan, CP |
| Fitri Handayani | OPS | Limit, pencairan, LMS |
| Bayu Setiawan | COMPLIANCE | Clearance pinjaman daerah |
| Lestari Puspita | AUDITOR | Audit trail |
| Sari Wulandari | ADMIN | Admin, delegasi |

## 2. Status eksekusi

Legenda: **√** dijalankan di browser dan sesuai; **○** ditelaah di kode, belum dijalankan manual; **–** belum dijalankan.

| TC | Skenario | Harapan | Status | Catatan |
|----|----------|---------|--------|---------|
| TC-01 | Login per peran | Dashboard dan menu sesuai matriks akses | √ | AUDITOR hanya baca; matriks DoA terbuka untuk semua |
| TC-02 | Buat prospek | Kartu di kolom Prospek; audit tercatat | ○ | — |
| TC-03 | Pindah tahap | Kartu berpindah; audit `PIPELINE_MOVE` | ○ | — |
| TC-04 | Konversi WON | Pengajuan DRAFT, fasilitas & checklist terbentuk | √ | Termasuk penolakan prospek non-WON |
| TC-05 | Ajukan belum lengkap | Ditolak dengan pesan jelas | √ | KYC dan dokumen intake |
| TC-06 | Rating | Grade dan band tampil; faktor tersimpan | √ | — |
| TC-07 | Gate dokumen | Siap tanpa verifikasi ditolak | √ | — |
| TC-08 | Verifikasi dokumen | Status VERIFIED; gate terbuka | √ | — |
| TC-09 | Matriks DoA Rp 750 M grade 2 | Head (1) → Committee (3) → Board (2) | √ | Dicetak oleh seed; cocok dengan UI |
| TC-10 | Eskalasi grade 8 | Komite bertambah/kuorum naik | ○ | Simulator DoA |
| TC-11 | Delegasi | Tugas delegator tampil; "ATAS NAMA" | √ | Rudi atas nama Hendra |
| TC-12 | Batas delegasi | Tugas tidak tampil; keputusan ditolak | ○ | Bergantung nilai `maxAmount` |
| TC-13 | Kuorum komite | Selesai setelah tanda tangan ke-3 | √ | 2/3 lalu 3/3 |
| TC-14 | Pengembalian | Status RETURNED; RM dinotifikasi | ○ | — |
| TC-15 | Pengajuan ulang | Siklus baru; langkah lama tersimpan | ○ | — |
| TC-16 | Persetujuan final | APPROVED; Legal dinotifikasi | √ | — |
| TC-17 | Gate limit | Book saat CP terbuka ditolak | √ | — |
| TC-18 | Book limit | Limit terbentuk; outbox QUEUED | √ | — |
| TC-19 | Pencairan melebihi limit | Ditolak | √ | Termasuk memperhitungkan pending |
| TC-20 | Maker–checker | Maker mencoba approve ditolak | √ | Pesan "Pengaju tidak dapat menjadi penyetuju." |
| TC-21 | Checker flow | CHECKED → APPROVED; outbox QUEUED | √ | DIS-2026-0191 |
| TC-22 | ACK LMS | ACKED; utilized bertambah; lmsTxnId terisi | √ | — |
| TC-23 | Retry gagal | Percobaan bertambah | ○ | Pesan `ob_3` tersedia |
| TC-24 | Idempotensi | Approve kedua tidak membuat pesan | √ | Guard kunci `dis-<id>` |
| TC-25 | Notifikasi | Penghitung lonceng berkurang | ○ | — |
| TC-26 | Laporan | Angka konsisten dengan dataset | ○ | — |
| TC-27 | Audit | Aksi TC-02..TC-25 tercatat | √ | Diperiksa pada alur utama |
| TC-28 | Akses tanpa sesi | Dialihkan ke login | √ | Middleware |
| TC-29 | Gate profil SLIK | Konversi WON dengan profil kurang ditolak; pesan menyebut field dan tautan | √ | Diuji dengan OPP-2026-0010; setelah profil 100% konversi berhasil |
| TC-30 | Master nasabah | RM pemilik ubah profil/tambah pemegang saham; RM lain baca-saja | √ | `/borrowers/b_d800ab46`, otorisasi `canEditBorrower` |
| TC-31 | Sub-limit sebelum plafon utama | Ditolak sampai plafon utama ACTIVE | ○ | Pesan "Plafon utama harus dibukukan terlebih dahulu…" |
| TC-32 | Atribut limit per transaksi | Plafon, utilized, sisa, outstanding, tanggal, akad tampil per transaksi | √ | `lim_1` dan `lim_2` pada LA-2026-0003 |
| TC-33 | Pencairan per transaksi | Pilihan limit menampilkan sisa transaksi; nominal berlebih ditolak | √ | RM memilih transaksi; OPS memverifikasi |
| TC-34 | Outstanding pasca-ACK | Outstanding/utilized bertambah; first drawdown terisi | ○ | Perlu ACK baru; data seed menunjukkan `lim_1` outstanding Rp 40 M |
| TC-35 | Gateway LMS LIVE | Dengan `LMS_API_URL`, limit booking dan pencairan membentuk fasilitas/drawdown LMS; `lmsRef`, `lmsTxnId`, `lmsScheduleUrl` tersimpan | √ | 28 Nov 2026: `FAC-2026-0006` dan `DD-2026-0007` |

Yang belum dijalankan manual (○) tidak boleh dilaporkan sebagai lulus sampai dieksekusi pada rilis berikutnya.

## 3. Prosedur regresi minimum

Setiap perubahan pada `lib/actions.ts` atau `lib/workflow.ts`:

1. `npm run seed && npx tsc --noEmit`.
2. Login Budi → buka pengajuan `LA-2026-0001` → pastikan tab dan tombol sesuai status.
3. Jalankan TC-05, TC-07, TC-09, TC-17, TC-19, TC-20, TC-24 (skenario negatif paling rawan).
4. Login Fitri → kirim satu pesan `QUEUED` → pastikan utilisasi hanya berubah saat ACK.
5. Buka `/admin/audit` → pastikan aksi baru tercatat.
6. Cek semua rute utama mengembalikan 200 setelah login admin: `/`, `/pipeline`, `/applications`, `/tasks`, `/legal`, `/limits`, `/disbursements`, `/interfaces`, `/reports`, `/notifications`, `/admin/*`.

## 4. Uji negatif wajib

| Uji | Aksi | Ekspektasi |
|-----|------|------------|
| N-01 | Submit DRAFT dengan KYC `PENDING` | Ditolak |
| N-02 | Book limit sebelum perjanjian SIGNED | Ditolak |
| N-03 | Book limit dengan CP wajib OPEN | Ditolak |
| N-04 | Pencairan melebihi `approved − utilized − pending` | Ditolak |
| N-05 | Verifikasi pencairan milik sendiri | Ditolak |
| N-06 | Approve pencairan dua kali | Percobaan kedua ditolak, tidak ada pesan ganda |
| N-07 | Tanda tangan tahap tanpa peran/delegasi | Ditolak |
| N-08 | Tanda tangan dua kali pada tahap yang sama | Ditolak |
| N-09 | Reject tanpa catatan | Ditolak |
| N-10 | Waiver CP tanpa alasan | Ditolak |
| N-11 | Buat delegasi ke diri sendiri | Ditolak |
| N-12 | Nonaktifkan akun sendiri | Ditolak |
| N-13 | Konversi prospek LOST | Ditolak |
| N-14 | Retry pesan ACKED | Ditolak |
| N-15 | Konversi prospek WON dengan profil SLIK belum lengkap | Ditolak dengan daftar field kurang |
| N-16 | RM lain mengubah profil debitur yang bukan miliknya | Ditolak (`canEditBorrower`) |
| N-17 | Book sub-limit saat plafon utama belum ACTIVE | Ditolak |
| N-18 | Pencairan melebihi sisa limit transaksi terpilih | Ditolak (pending dihitung per transaksi) |

## 5. Kriteria keluar

- Semua TC berstatus √ atau ○ dengan catatan; tidak ada yang gagal tanpa tiket.
- `npx tsc --noEmit` bersih.
- Seed dapat dijalankan ulang tanpa error dan menghasilkan hitungan yang sama (14/9/7/61, 2 limit, 4 outbox).
- Setiap debitur memiliki profil SLIK lengkap dan minimal satu pemegang saham pengendali.
- Tidak ada kunci idempotensi ganda.
- Audit mencatat setiap aksi tulis yang diuji.

## 6. Reset data

`npm run seed` menimpa `data/los.json`. Jangan menyimpan data uji yang ingin dipertahankan di berkas itu; ekspor manual bila perlu. Setelah seed, muat ulang browser karena cookie `los_uid` tetap merujuk id pengguna yang sama.
