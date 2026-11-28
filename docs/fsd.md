---
title: Functional Specification Document (FSD)
subtitle: NusaLOS — Spesifikasi Fungsi, Layar, Validasi, dan Skenario Uji
doc_id: FSD-LOS-001
version: 1.1
date: 28 November 2026
classification: Internal — Lingkungan Demonstrasi
---

# 1. Tujuan dan Referensi

Dokumen ini merinci perilaku fungsional NusaLOS pada tingkat layar dan aksi, sebagai dasar pengembangan, pengujian, dan penerimaan pengguna. Dokumen merujuk pada BRD-LOS-001 (kebutuhan bisnis) dan TRD-LOS-001 (rancangan teknis).

# 2. Aktor dan Matriks Hak Akses

| Layar / Aksi | RM | ANALYST | CREDIT_HEAD | COMMITTEE | LEGAL | OPS | COMPLIANCE | AUDITOR | ADMIN |
|---|---|---|---|---|---|---|---|---|---|
| Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Pipeline (ubah) | ✓ | – | – | – | – | – | – | baca | ✓ |
| Master nasabah (ubah) | ✓ pemilik | – | – | – | – | – | – | baca | ✓ |
| Pengajuan (buat/ubah draft) | ✓ | – | – | – | – | – | – | baca | ✓ |
| Review kredit (rating, memo, verifikasi) | – | ✓ | – | – | – | – | – | baca | ✓ |
| Persetujuan | – | – | ✓ | ✓ | – | – | ✓ (municipal) | baca | ✓ |
| Legal & CP (ubah) | – | – | – | – | ✓ | – | – | baca | ✓ |
| Limit (book) | – | – | – | – | – | ✓ | – | baca | ✓ |
| Pencairan (request) | ✓ | – | – | – | – | – | – | baca | ✓ |
| Pencairan (check/approve/reject) | – | – | ✓ | – | – | ✓ | – | baca | ✓ |
| Interface LMS (kirim/retry) | – | – | – | – | – | ✓ | – | baca | ✓ |
| Admin (pengguna, delegasi, template) | – | – | – | – | – | – | – | baca | ✓ |
| Matriks DoA (lihat & simulasikan) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Audit trail | – | – | baca | – | – | – | baca | ✓ | ✓ |

Keterangan: "baca" berarti akses tampilan tanpa tombol mutasi. RM hanya melihat pengajuan/prospek miliknya.

# 3. Peta Navigasi

| Menu | Rute | Deskripsi |
|------|------|-----------|
| Dashboard | `/` | Ringkasan portofolio, tugas, SLA, corong pipeline |
| Pipeline | `/pipeline` | Kanban prospek dan konversi |
| Master nasabah | `/borrowers/[id]` | Profil SLIK, pemegang saham, hubungan nasabah |
| Pengajuan Kredit | `/applications` | Daftar dan pencarian pengajuan |
| Tugas Saya | `/tasks` | Langkah persetujuan untuk peran/delegasi |
| Legal & CP | `/legal` | Antrean pengikatan dan register dokumen |
| Limit & Fasilitas | `/limits` | Limit aktif, utilisasi, antrian pembukuan |
| Pencairan | `/disbursements` | Daftar instruksi dan aksi maker–checker |
| Interface LMS | `/interfaces` | Antrian outbox, kontrak API, payload |
| Notifikasi | `/notifications` | Daftar notifikasi dan tanda baca |
| Laporan | `/reports` | Segmen, produk, status, konversi, SLA |
| Pengetahuan | `/knowledge` | Referensi proses dan peran (in-app) |
| Administrasi | `/admin/users`, `/admin/delegations`, `/admin/doa`, `/admin/templates`, `/admin/audit` | Konfigurasi dan audit |
| Login | `/login` | Mock SSO pemilihan identitas |

# 4. Spesifikasi Layar

## 4.1 Login (`/login`)

- Menampilkan 14 identitas demo dalam tiga kelompok: Relationship & Analis, Persetujuan & Risiko, Legal/Operasional/Kontrol.
- Aksi: memilih identitas → Server Action `loginAs` menetapkan cookie `los_uid` dan mengalihkan ke `next` atau dashboard.
- Tidak ada kata sandi. Pengguna yang sudah memiliki sesi dapat mengganti identitas dengan mengunjungi `/login`.

## 4.2 Dashboard (`/`)

- Empat kartu statistik: nilai pipeline terbuka, nilai dalam persetujuan, disetujui kumulatif, realisasi pencairan acknowledged.
- Panel Tugas Persetujuan Saya: langkah yang menjadi kewenangan peran atau delegasi, dengan tautan langsung.
- Panel Perhatian SLA: langkah dengan tenggat ≤ 3 hari, label "JATUH TEMPO" atau "n HARI LAGI".
- Corong pipeline per tahap (jumlah dan nilai).
- Distribusi pengajuan per status dan komposisi segmen (nilai dan persentase).
- Aktivitas terbaru dari audit trail lintas modul.

## 4.3 Pipeline (`/pipeline`)

- Papan kanban enam kolom: Prospek, Terkualifikasi, Proposal, Negosiasi, Dimenangkan, Gagal.
- Form "Tambah prospek baru" tiga bagian:
  1. **Debitur** — pilihan "Nasabah existing" (dropdown debitur ACTIVE) atau "Debitur baru" dengan form profil SLIK: nama, segmen, sektor, bentuk badan hukum, jenis kepemilikan, kategori & skala usaha, NPWP, NIB, KBLI (kode & nama), tanggal pendirian, kota, provinsi, kode pos, alamat, telepon, email, nama/kode grup, status Tbk, serta pemegang saham awal (nama, %, jenis, negara, pengendali/UBO).
  2. **Profil proyek** — nama, lokasi, nilai proyek, pemilik proyek, tanggal mulai/selesai, sumber dana.
  3. **Struktur pembiayaan** — produk indikatif, nilai indikatif, probabilitas, target closing, kategori pembiayaan, jenis kontrak, skema, jenis akad (bila syariah), sumber prospek, catatan, penanda take over/restrukturisasi.
- Setiap kartu prospek menampilkan kode OPP, produk, nama proyek, baris kategori/kontrak/skema/akad, nilai, pemilik, target, probabilitas, catatan, serta tautan "Profil debitur" (menyertakan penanda "lengkapi data SLIK" bila belum lengkap).
- Aksi per kartu: pilih tahap baru lalu "Pindah" (audit `PIPELINE_MOVE`).
- Prospek Dimenangkan menampilkan tautan "Pengajuan LA-…" bila sudah dikonversi, atau tombol konversi; konversi ditolak bila profil SLIK belum lengkap.
- Validasi: nasabah, segmen, produk, nilai > 0, target tanggal wajib; nilai dan probabilitas memakai input numerik tanpa batas langkah yang menghalangi nominal bulat.

## 4.4 Master Nasabah (`/borrowers/[id]`)

- Diakses dari tautan "Profil debitur" pada kartu pipeline; dapat dibuka kapan pun, termasuk sebelum konversi.
- Header: nama debitur, segmen, industri, kota, badge status debitur dan kesiapan profil SLIK.
- Kartu "Identitas dan klasifikasi debitur": seluruh field SLIK yang sama dengan formulir prospek; dapat disunting oleh RM pemilik prospek/pengajuan atau ADMIN.
- Kartu "Struktur pemegang saham": daftar entri dengan persentase, jenis, negara, badge UBO; form tambah/ubah/hapus dengan validasi total ≤ 100%.
- Kartu "Kesiapan profil SLIK": total kepemilikan, progress, daftar item yang belum lengkap.
- Kartu "Hubungan nasabah": daftar prospek (tahap) dan pengajuan (status) terkait dengan tautan.
- Perubahan tercatat pada audit `PROFILE_UPDATE`, `SHAREHOLDER_ADD/UPDATE/REMOVE`.

## 4.5 Daftar Pengajuan (`/applications`)

- Kolom: kode, nasabah, segmen, produk, nilai, status, progres tanda tangan siklus berjalan, RM, pembaruan terakhir.
- Pencarian teks (kode/nasabah) dan filter status; filter dapat ditautkan via query `?status=`.
- Baris dapat diklik menuju detail `?tab=overview`.

## 4.6 Detail Pengajuan (`/applications/[id]`)

Header: nasabah, tujuan, badge status, nilai, produk, segmen, tenor, RM, analis. Stepper sembilan tahap dengan status selesai/berjalan/menunggu. Banner aksi kontekstual sesuai status:

| Status | Banner aksi |
|--------|-------------|
| DRAFT | Form ubah data + tombol "Ajukan" (prasyarat ditampilkan) |
| SUBMITTED | Tombol "Ambil review" (ANALYST) |
| CREDIT_REVIEW | Tombol "Tandai siap persetujuan" (prasyarat dokumen/rating/memo) |
| READY_FOR_APPROVAL | Tombol "Kirim ke persetujuan" |
| RETURNED | Catatan pengembalian + tombol "Ajukan ulang" |
| IN_APPROVAL | Langkah berjalan, SLA, tautan ke tab Persetujuan |
| APPROVED | Tautan ke Legal |

Tab:

1. **Ringkasan** — data utama, profil proyek & klasifikasi pembiayaan, ringkasan fasilitas per transaksi (TRX, utama/sub, kontrak), profil nasabah SLIK dengan tautan kelola, rating, memo ringkas, kondisi.
2. **Profil Debitur** — form identitas & klasifikasi SLIK (badan hukum, kepemilikan, kategori/skala, KBLI, NIB, alamat, APBD untuk municipal, Tbk), profil proyek & klasifikasi pembiayaan, kartu kesiapan profil (total kepemilikan, daftar kekurangan), serta struktur pemegang saham (ubah/hapus/tambah dengan validasi 100% dan UBO). Dapat disunting RM pemilik/ADMIN selama pengajuan belum ditutup.
3. **Fasilitas** — kartu per transaksi: nomor TRX, badge Plafon Utama/Sub-limit, jenis kontrak · kategori · skema · akad, fasilitas induk untuk sub-limit, plafon, masa tersedia, grace, mulai penarikan, target pencairan, asuransi; ringkasan total plafon dan plafon utama; form ubah untuk RM saat DRAFT/RETURNED.
4. **Evaluasi Kredit** — tabel spreading tiga periode dengan rasio (DSCR, DER, current ratio, EBITDA margin, interest coverage); panel faktor rating dengan bobot dan skor; tombol "Jalankan rating" (ANALYST); memo kredit (ringkasan, kekuatan, kelemahan, mitigasi, rekomendasi) dan tombol simpan.
5. **Dokumen** — dikelompokkan per tahap; status per dokumen (MISSING/RECEIVED/VERIFIED/REJECTED); RM mengunggah nama berkas (simulasi lampiran) untuk dokumen yang belum ada; ANALYST/LEGAL/COMPLIANCE memverifikasi atau menolak dengan alasan; verifikasi dapat dibatalkan.
6. **Persetujuan** — linimasa langkah: judul, peran, status, SLA, kuorum (n diperoleh/m dibutuhkan); daftar keputusan dengan pelaku, "ATAS NAMA" bila delegasi, komentar, signature ref. Form keputusan (Setujui/Kembalikan/Tolak) hanya tampil bagi pengguna berwenang; catatan wajib untuk Kembalikan/Tolak.
7. **Legal & CP** — form pengikatan (jenis perjanjian, nomor akta, notaris, tanggal tanda tangan, materai, status PENDING/DRAFTED/SIGNED/REGISTERED, catatan) untuk LEGAL; daftar CP dengan uraian, kewajiban, status, dan bukti; aksi "Penuhi" (wajib bukti) dan "Waive" (wajib alasan); daftar covenant.
8. **Limit** — kartu limit per transaksi dengan badge TRX/Utama/Sub, jenis kontrak · skema · akad, status + referensi LMS, empat metrik (plafon, terpakai, sisa plafon, sisa outstanding), progress target utilisasi & grace, tanggal aktivasi/akhir masa tersedia/mulai penarikan/target pencairan/jatuh tempo, asuransi, catatan; form "Pembentukan limit per transaksi" (OPS) dengan checklist gate (status, legal ditandatangani, CP) dan larangan sub-limit sebelum plafon utama aktif; antrian outbox terkait.
9. **Pencairan** — riwayat instruksi dengan kolom transaksi; form pengajuan dengan pilihan limit transaksi beserta sisa plafon/outstanding per transaksi (untuk RM); kartu plafon tersedia per transaksi; aksi checker (Verifikasi, Setujui, Tolak) untuk OPS/CREDIT_HEAD; status LMS dan referensi txn.
10. **Jejak Audit** — seluruh entri audit yang menunjuk pengajuan.

## 4.7 Tugas Saya (`/tasks`)

- Daftar langkah persetujuan PENDING yang perannya dimiliki pengguna, atau yang didelegasikan kepadanya dengan nilai ≤ batas delegasi dan dalam masa berlaku.
- Menampilkan kode pengajuan, nasabah, nilai, langkah, SLA, kuorum; tautan ke tab Persetujuan.
- Kosong: pesan "Tidak ada tugas menunggu".

## 4.8 Legal & CP (`/legal`)

- Statistik: pengikatan berjalan, perjanjian ditandatangani, CP wajib terbuka.
- Antrean pengikatan: pengajuan APPROVED/LEGAL_BINDING/LIMIT_ESTABLISHED dengan status dokumen legal dan rasio CP terpenuhi; tautan "Kelola".
- Register dokumen pengikatan: kode pengajuan, jenis perjanjian, nomor akta, notaris, tanggal tanda tangan, materai, status.
- Catatan akses: hanya LEGAL (dan ADMIN) yang dapat mengubah.

## 4.9 Limit & Fasilitas (`/limits`)

- Statistik total limit, utilisasi, sisa, limit jatuh tempo.
- Tabel limit per transaksi: pengajuan, fasilitas + nomor TRX/utama/sub, jenis kontrak, nilai, utilisasi dengan bar, sisa, berlaku s.d., status, referensi LMS.
- Antrian pembukuan (outbox LIMIT_BOOKING) dengan status dan aksi proses.
- Form pembentukan limit pada pengajuan yang memenuhi gate, per transaksi (plafon utama dahulu).

## 4.10 Pencairan (`/disbursements`)

- Statistik: instruksi berjalan (nilai), realisasi acknowledged (nilai), gagal terkirim, menunggu saya.
- Filter status (Semua/REQUESTED/CHECKED/ACKNOWLEDGED/FAILED).
- Tabel: referensi, transaksi (TRX · fasilitas), nasabah, pengajuan, nominal, penerima, value date, status, maker/checker, referensi LMS, aksi.
- Form pengajuan memilih limit transaksi; opsi menampilkan sisa plafon per transaksi dan server menolak nominal melebihi sisa.
- Aksi: OPS "Verifikasi" (REQUESTED→CHECKED); OPS/CREDIT_HEAD "Setujui" (CHECKED→APPROVED, outbox) atau "Tolak" dengan alasan.

## 4.11 Interface LMS (`/interfaces`)

- Statistik antrian, acknowledged, gagal, dan mode gateway (LIVE bila `LMS_API_URL` diset, SIM bila tidak).
- Daftar pesan: jenis, status, idempotency key, pengajuan, waktu, percobaan, ringkasan nominal, pesan galat; payload dapat dibuka.
- Aksi OPS/ADMIN: "Kirim ke LMS" untuk QUEUED (mengirim ke API LMS saat LIVE, acknowledgment lokal saat SIM) dan "Retry" untuk FAILED.
- Panel kontrak integrasi dan contoh payload; prinsip idempotensi dan transactional outbox. Pada mode LIVE, `lmsRef`, `lmsTxnId`, dan `lmsScheduleUrl` disimpan dari respons LMS.

## 4.12 Notifikasi (`/notifications`)

- Daftar notifikasi pengguna: jenis, judul, isi, tautan, waktu relatif, status baca.
- Aksi: tandai satu dibaca; tandai semua dibaca. Lonceng di header menampilkan jumlah belum dibaca.

## 4.13 Laporan (`/reports`)

- Komposisi segmen (nilai, porsi), produk, status pengajuan.
- Konversi pipeline (prospek → menang), rata-rata siklus hari (dari dibuat hingga keputusan), persentase kepatuhan SLA langkah selesai.

## 4.14 Pengetahuan (`/knowledge`)

- Referensi in-app: ringkasan proses, peran, gate, dan integrasi; membantu pengguna demo memahami alur.

## 4.15 Administrasi

- **Pengguna** (`/admin/users`): daftar pengguna, peran, unit, status aktif; toggle aktif/nonaktif.
- **Delegasi** (`/admin/delegations`): daftar delegasi (delegator, delegate, cakupan, batas nilai, periode, status); form buat delegasi; aksi cabut.
- **DoA** (`/admin/doa`): daftar aturan (segmen, rentang nilai, langkah, kuorum, SLA, catatan); simulator memilih segmen, nilai, grade lalu menampilkan matriks hasil.
- **Template Dokumen** (`/admin/templates`): daftar template per segmen/produk dengan kode, nama, tahap, kewajiban.
- **Audit Trail** (`/admin/audit`): daftar entri audit terbaru dengan pelaku, aksi, entitas, ringkasan, waktu.

# 5. Validasi dan Pesan Kesalahan

| Konteks | Aturan | Pesan |
|---------|--------|-------|
| Login | Cookie identitas valid | "Identitas tidak dikenali." |
| Prospek | Field wajib terisi; nilai > 0 | Validasi HTML + pesan server |
| Konversi | Prospek WON, belum dikonversi, profil SLIK lengkap (data wajib, kepemilikan 100%, UBO) | "Profil debitur belum lengkap untuk konversi: … Lengkapi melalui tautan Profil debitur pada kartu pipeline." |
| Pengajuan (ajukan) | Status DRAFT, pemilik pengajuan, KYC VERIFIED, dokumen intake tidak MISSING | "Hanya draf yang dapat diajukan." / "KYC nasabah belum terverifikasi." / "Dokumen intake wajib belum lengkap (lihat tab Dokumen)." |
| Siap persetujuan | Dokumen wajib VERIFIED, rating dan memo tersedia, kelengkapan municipal | "Belum siap: …" (daftar alasan) |
| Kirim persetujuan | Status READY_FOR_APPROVAL, rating tersedia, matriks DoA terbentuk | "Pengajuan belum siap persetujuan." / "Rating belum tersedia." |
| Keputusan | Langkah aktif, pengguna berperan sesuai langkah atau delegasi valid, belum menandatangani | "Anda tidak berwenang menandatangani tahap …" / "Anda sudah menandatangani tahap ini." |
| Kembalikan/Tolak | Catatan wajib selain setuju | "Catatan wajib diisi untuk penolakan/pengembalian." |
| CP | Hanya LEGAL/ADMIN; bukti pemenuhan atau alasan waiver wajib | "Bukti pemenuhan wajib diisi." / "Alasan waiver wajib diisi." |
| Profil/pemegang saham | Nama wajib; persentase 0–100; total ≤ 100,5%; hanya satu pengendali | "Total kepemilikan melebihi 100% …" |
| Master nasabah | Hanya RM pemilik prospek/pengajuan atau ADMIN | "Hanya RM pemilik prospek/pengajuan atau Administrator yang dapat mengubah profil." |
| Book limit | Legal SIGNED/REGISTERED; CP wajib terpenuhi; sub-limit menunggu plafon utama ACTIVE | "Pengikatan belum ditandatangani." / "CP wajib belum terpenuhi: …" / "Plafon utama harus dibukukan lebih dahulu." |
| Pencairan | Nominal ≤ sisa limit transaksi; date valid; rekening wajib | "Nominal melebihi sisa limit." |
| Checker | Maker ≠ checker; status sesuai | "Pengaju tidak dapat menjadi penyetuju." |
| Outbox | Status QUEUED/FAILED; percobaan < 5 | "Pesan tidak dapat diproses pada status ini." |

Semua kegagalan ditampilkan sebagai banner merah melalui parameter `err` setelah redirect; keberhasilan sebagai banner hijau `ok`.

# 6. Notifikasi yang Dihasilkan

| Pemicu | Penerima | Jenis |
|--------|----------|-------|
| Pengajuan diajukan | ANALYST | TASK |
| Dokumen diunggah | ANALYST/LEGAL terkait | DOCUMENT |
| Dokumen ditolak | RM | DOCUMENT |
| Pengajuan siap persetujuan | Approver langkah pertama | TASK |
| Langkah selesai, ada langkah berikut | Approver langkah berikut | TASK |
| Delegasi dibuat | Delegate | INFO |
| Pengajuan disetujui final | LEGAL | TASK |
| Pengajuan dikembalikan/ditolak | RM | INFO |
| SLA mendekati/terlampaui | Approver + Kepala Kredit | SLA |
| Limit dibukukan | OPS | SYSTEM |
| Pencairan disetujui | OPS | SYSTEM |
| Pencairan ditolak | RM | INFO |
| Pesan LMS gagal | OPS | SYSTEM |

# 7. Aturan Tampilan dan Format

- Nilai uang: `Rp 750 miliar` (ringkas) atau `Rp 750.000.000.000` (penuh) dengan pemisah id-ID.
- Tanggal: `28 Nov 2026`; waktu: `28 Nov 2026 09:28`.
- Status memakai label Indonesia (Draf, Diajukan, Review Kredit, Siap Persetujuan, Dalam Persetujuan, Dikembalikan, Ditolak, Disetujui, Pengikatan Legal, Limit Terbentuk, Selesai, Dibatalkan).
- Warna status: netral (draf), biru (berjalan), amber (menunggu/SLA), hijau (selesai/ACK), merah (ditolak/gagal).
- Tanda tangan delegasi selalu menampilkan "ATAS NAMA <delegator>".

# 8. Skenario Pengujian Penerimaan (UAT)

| ID | Skenario | Langkah | Hasil Diharapkan |
|----|----------|---------|------------------|
| TC-01 | Login per peran | Pilih setiap identitas | Dashboard dan menu sesuai matriks akses (AUDITOR hanya baca; matriks DoA dapat dilihat semua) |
| TC-02 | Buat prospek | Pipeline → Tambah prospek | Kartu muncul di kolom Prospek; audit tercatat |
| TC-03 | Pindah tahap | Ubah tahap prospek → Pindah | Kartu berpindah; audit `PIPELINE_MOVE` |
| TC-04 | Konversi | Prospek WON → Konversi | Pengajuan baru DRAFT, fasilitas & checklist terbentuk |
| TC-05 | Ajukan dengan syarat belum lengkap | DRAFT dengan KYC belum terverifikasi atau dokumen intake MISSING → Ajukan | Ditolak dengan pesan yang jelas |
| TC-06 | Rating | ANALYST → Evaluasi → Jalankan rating | Grade dan band tampil; faktor tersimpan |
| TC-07 | Gate dokumen | Tandai siap tanpa verifikasi dokumen wajib | Ditolak; daftar prasyarat tampil |
| TC-08 | Verifikasi dokumen | ANALYST → Dokumen → Verifikasi | Status VERIFIED; gate terbuka |
| TC-09 | Matriks DoA | Kirim pengajuan Rp 750 M grade 2 | Langkah: Head of Credit (1), Committee (3), Board (2) |
| TC-10 | Eskalasi grade | Simulator DoA grade 8 | Langkah Komite bertambah/kuorum naik |
| TC-11 | Delegasi | Login delegate → Tugas Saya | Tugas delegator tampil; tanda tangan "ATAS NAMA" |
| TC-12 | Batas delegasi | Nilai melebihi batas delegasi | Tugas tidak tampil; keputusan ditolak |
| TC-13 | Kuorum komite | Tiga anggota menandatangani | Langkah selesai setelah tanda tangan ke-3 |
| TC-14 | Pengembalian | Kembalikan dengan catatan | Status RETURNED; RM dinotifikasi |
| TC-15 | Pengajuan ulang | RM revisi → Ajukan ulang | Siklus baru; langkah lama tersimpan pada audit |
| TC-16 | Persetujuan final | Semua langkah selesai | Status APPROVED; Legal dinotifikasi |
| TC-17 | Gate limit | Book limit saat CP wajib terbuka | Ditolak dengan daftar CP |
| TC-18 | Book limit | Legal sign + CP terpenuhi → Book | Limit terbentuk; outbox QUEUED |
| TC-19 | Pencairan melebihi limit | Request > sisa limit | Ditolak |
| TC-20 | Maker–checker | Maker mencoba approve | Ditolak |
| TC-21 | Checker flow | OPS verifikasi → setujui | Status APPROVED; outbox QUEUED; notifikasi |
| TC-22 | ACK LMS | Interface → Kirim ke LMS | Status ACKED; utilized bertambah; lmsTxnId terisi |
| TC-23 | Retry gagal | Pesan FAILED → Retry | Percobaan bertambah; status berubah sesuai hasil |
| TC-24 | Idempotensi | Approve pencairan dua kali | Pesan kedua tidak dibuat |
| TC-25 | Notifikasi | Tandai dibaca / semua dibaca | Penghitung lonceng berkurang |
| TC-26 | Laporan | Buka laporan | Angka konsisten dengan dataset |
| TC-27 | Audit | Buka audit trail | Aksi TC-02..TC-25 tercatat |
| TC-28 | Akses tanpa sesi | Buka rute langsung tanpa cookie | Dialihkan ke login |
| TC-29 | Gate profil SLIK | Prospek WON dengan profil belum lengkap → Konversi | Ditolak; pesan menyebut field kurang dan tautan Profil debitur |
| TC-30 | Master nasabah | RM pemilik buka `/borrowers/[id]`, ubah sektor dan tambah pemegang saham; RM lain mencoba | Perubahan tersimpan dan tercatat audit; RM lain melihat kartu baca-saja tanpa form |
| TC-31 | Fasilitas multi-transaksi | Book sub-limit sebelum plafon utama ACTIVE, lalu book plafon utama dan ulangi sub-limit | Percobaan pertama ditolak ("Plafon utama harus dibukukan lebih dahulu"); setelah plafon utama aktif, sub-limit terbentuk dengan transaksi sendiri |
| TC-32 | Atribut limit per transaksi | Buka tab Limit setelah booking | Tiap transaksi menampilkan plafon, utilized, sisa, outstanding, masa tersedia, grace, target pencairan, tanggal aktivasi, dan jenis akad/kontrak |
| TC-33 | Pencairan per transaksi | Ajukan pencairan memilih sub-limit; nominal > sisa transaksi | Pilihan menampilkan sisa per transaksi; nominal berlebih ditolak |
| TC-34 | Outstanding pasca-ACK | ACK pesan pencairan | Outstanding dan utilized limit bertambah; tanggal pencairan pertama terisi bila kosong |

# 9. Data Demo

| Identitas | Peran | Login |
|-----------|-------|-------|
| Budi Hartono | RM | Pilih kartu "BH" |
| Rina Kusuma | RM (Public Sector & SOE) | "RK" |
| Aditya Pratama | Analis Kredit | "AP" |
| Maya Sari | Analis Kredit | "MS" |
| Hendra Wijaya | Kepala Kredit | "HW" |
| Dewi Anggraini, Rudi Santoso, Siti Rahmawati, Agus Salim | Komite Kredit | "DA", "RS", "SR", "AS" |
| Anton Nugroho | Legal & Dokumentasi | "AN" |
| Fitri Handayani | Operasional Kredit | "FH" |
| Bayu Setiawan | Kepatuhan | "BS" |
| Sari Wulandari | Administrator | "SW" |
| Lestari Puspita | Audit Internal | "LP" |

Dataset mencakup tujuh pengajuan pada berbagai status (DRAFT, CREDIT_REVIEW, READY_FOR_APPROVAL, IN_APPROVAL, RETURNED, LEGAL_BINDING, LIMIT_ESTABLISHED), sembilan prospek, dua limit aktif (plafon utama KMK dan sub-limit BG) dengan empat pencairan (ACKNOWLEDGED, CHECKED, FAILED, APPROVED), empat pesan outbox (dua ACKED, satu FAILED, satu QUEUED), dan satu delegasi aktif Kepala Kredit kepada Rudi Santoso.

Profil debitur pada dataset sudah diperkaya mengikuti kebutuhan pelaporan SLIK OJK: bentuk badan hukum, kepemilikan, kategori debitur, skala usaha, status, sektor/KBLI, NPWP, serta daftar pemegang saham dengan porsi dan penanda pengendali (UBO). Beberapa pengajuan memuat fasilitas multi-transaksi: plafon utama (TRX 1) ditambah sub-limit BG/LC/KMK dengan masa tersedia, grace period, target pencairan, dan tanggal aktivasi sendiri. Menjalankan `npm run seed` mengembalikan dataset ke kondisi awal dan menghapus prospek, pengajuan, limit, serta pencairan yang dibuat saat pengujian manual.

# 10. Lampiran: Definisi Status

| Domain | Nilai | Label |
|--------|-------|-------|
| Pengajuan | DRAFT, SUBMITTED, CREDIT_REVIEW, READY_FOR_APPROVAL, IN_APPROVAL, RETURNED, REJECTED, APPROVED, LEGAL_BINDING, LIMIT_ESTABLISHED, CLOSED, CANCELLED | Draf … Dibatalkan |
| Dokumen | MISSING, RECEIVED, VERIFIED, REJECTED | Belum ada, Diterima, Terverifikasi, Ditolak |
| Langkah | PENDING, APPROVED, RETURNED, REJECTED, CANCELLED | Menunggu, Disetujui, Dikembalikan, Ditolak, Dibatalkan |
| Legal | PENDING, DRAFTED, SIGNED, REGISTERED | Menunggu, Draf, Ditandatangani, Diregistrasi |
| CP | OPEN, SATISFIED, WAIVED | Terbuka, Terpenuhi, Di-waive |
| Pencairan | REQUESTED, CHECKED, APPROVED, SENT, ACKNOWLEDGED, FAILED, REJECTED | Diajukan … Ditolak |
| Outbox | QUEUED, SENT, ACKED, FAILED | Dalam antrian, Terkirim, Di-acknowledge, Gagal |
