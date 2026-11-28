---
title: Business Requirements Document (BRD)
subtitle: NusaLOS — Loan Origination System untuk Kredit Korporasi, BUMN, dan Pemerintah Daerah
doc_id: BRD-LOS-001
version: 1.1
date: 28 November 2026
classification: Internal — Lingkungan Demonstrasi
---

# 1. Ringkasan Eksekutif

NusaLOS adalah sistem origination kredit (Loan Origination System/LOS) yang mencakup seluruh aktivitas administrasi pemberian kredit korporasi, BUMN, dan pemerintah daerah: pencatatan pipeline, evaluasi dan rating kredit, pemeriksaan dokumen, persetujuan berjenjang sesuai matriks kewenangan (Delegation of Authority/DoA), pengikatan legal dan pemenuhan Conditions Precedent (CP), pembentukan limit, serta instruksi pencairan yang dijembatani ke Loan Management System (LMS) melalui API.

Fokus sistem adalah **proses administratif dan pengendalian**: pencatatan yang tertelusur, kelengkapan dokumen, alur persetujuan yang dapat didelegasikan, notifikasi, SLA, dan jejak audit yang tidak dapat diubah. Kalkulasi jadwal angsuran, bunga, dan amortisasi **bukan** merupakan ruang lingkup LOS; perhitungan tersebut sepenuhnya dimiliki LMS dan dihubungkan melalui antarmuka idempotent.

Dokumen ini menjadi acuan kebutuhan bisnis bagi pengembangan, pengujian penerimaan pengguna (UAT), dan tata kelola perubahan.

# 2. Latar Belakang dan Permasalahan

Proses origination kredit korporasi pada umumnya masih tersebar pada berkas spreadsheets, email persetujuan, dan dokumen fisik. Kondisi tersebut menimbulkan permasalahan berikut:

| Kode | Permasalahan | Dampak Bisnis |
|------|--------------|---------------|
| P-01 | Pipeline dan status pengajuan tidak terpusat | Proyeksi bisnis tidak akurat; duplikasi pengajuan |
| P-02 | Kewenangan persetujuan tidak terdokumentasi konsisten | Risiko kepatuhan; persetujuan tanpa kewenangan |
| P-03 | Delegasi pejabat tidak tercatat | Ketidakjelasan akuntabilitas keputusan |
| P-04 | Kelengkapan dokumen dan CP tidak terkontrol | Limit terbentuk atau pencairan terjadi tanpa dasar yang sah |
| P-05 | SLA tahapan tidak terpantau | Keterlambatan keputusan dan hilangnya peluang bisnis |
| P-06 | Serah terima limit/pencairan ke LMS manual | Risiko pencatatan ganda dan ketidaksesuaian data |
| P-07 | Jejak audit tersebar | Sulit diaudit dan direkonstruksi |

# 3. Tujuan dan Manfaat

1. Menyediakan satu sumber kebenaran (single source of truth) atas pipeline dan pengajuan kredit.
2. Menegakkan matriks kewenangan persetujuan secara sistemik, termasuk eskalasi berdasarkan nilai, segmen, dan grade risiko.
3. Mencatat delegasi kewenangan beserta jejak tanda tangan "atas nama".
4. Menjamin limit hanya terbentuk setelah pengikatan legal ditandatangani dan seluruh CP wajib terpenuhi.
5. Menerapkan pemisahan fungsi (maker–checker) pada pencairan.
6. Menjembatani pembukuan limit dan instruksi pencairan ke LMS secara idempotent dan dapat di-retry.
7. Menyediakan notifikasi, pemantauan SLA, laporan manajemen, dan audit trail imutabel.

# 4. Ruang Lingkup

## 4.1 Termasuk dalam Ruang Lingkup

- Manajemen pipeline prospek hingga konversi menjadi pengajuan kredit.
- Pencatatan profil debitur sesuai kebutuhan pelaporan SLIK OJK: identitas badan hukum, kategori & skala usaha, KBLI, struktur pemegang saham termasuk pemegang saham pengendali (UBO), dan profil proyek.
- Master data nasabah yang dapat dilengkapi dan dipelihara sebelum maupun sesudah konversi prospek.
- Pencatatan pengajuan, fasilitas multi-transaksi (plafon utama dan sub-limit), data keuangan, collateral, dan dokumen pendukung per tahap.
- Rating risiko kredit berbasis faktor terbobot dan memo analis.
- Pemeriksaan dan verifikasi dokumen oleh Analis, Legal, dan Kepatuhan.
- Alur persetujuan berjenjang dengan jumlah tanda tangan, SLA, delegasi, dan eskalasi grade.
- Pengikatan legal (perjanjian kredit, jaminan) dan register dokumen legal.
- Pengelolaan CP dan covenant sebagai prasyarat limit dan pencairan.
- Pembentukan limit fasilitas dan sinkronisasi ke LMS.
- Instruksi pencairan dengan mekanisme maker–checker dan antarmuka LMS.
- Notifikasi, tugas per peran, laporan, audit trail, administrasi pengguna, delegasi, DoA, dan template dokumen.

## 4.2 Tidak Termasuk dalam Ruang Lingkup

- Kalkulasi jadwal angsuran, bunga, denda, dan amortisasi (milik LMS).
- Akuntansi, posting jurnal, dan pelaporan keuangan bank.
- Proses collection, restrukturisasi, dan penyelesaian kredit bermasalah.
- Integrasi langsung ke core banking, SLIK/OJK, atau credit bureau (disimulasikan pada demo).
- Autentikasi produksi (SSO korporat) — demo menggunakan mock SSO.

# 5. Pemangku Kepentingan dan Peran

| Peran | Tanggung Jawab Utama | Kewenangan Kunci |
|-------|----------------------|------------------|
| Relationship Manager (RM) | Menjaga pipeline, menyusun pengajuan, melengkapi dokumen, mengajukan pencairan | Membuat/mengubah draft, mengunggah dokumen, mengajukan persetujuan, request pencairan |
| Analis Kredit | Spreading laporan keuangan, rating, memo, verifikasi dokumen | Klaim review, jalankan rating, simpan memo, verifikasi/tolak dokumen, tandai siap persetujuan |
| Kepala Kredit | Persetujuan tahap pertama, pengawasan portofolio | Approve/return/reject sesuai matriks, delegasi kewenangan |
| Komite Kredit | Persetujuan kolektif (multi-tanda tangan) | Approve/return/reject sesuai kuorum |
| Legal & Dokumentasi | Pengikatan, registrasi akta, verifikasi dokumen legal | Catat pengikatan, verifikasi dokumen, kelola CP/covenant |
| Operasional Kredit | Maker–checker pencairan, pembukuan limit, antrian LMS | Verifikasi/approve/reject pencairan, book limit, kirim/retry antrian |
| Kepatuhan | Clearance kepatuhan (wajib untuk pinjaman daerah) | Verifikasi dokumen kepatuhan, tanda tangan tahap compliance |
| Audit Internal | Pembacaan menyeluruh, audit trail | Akses baca seluruh modul dan audit |
| Administrator Sistem | Konfigurasi pengguna, delegasi, DoA, template | Kelola user, delegasi, aturan DoA, template dokumen |

# 6. Proses Bisnis Target

Alur utama terdiri atas sembilan tahap yang tercermin pada status pengajuan:

1. **Pipeline** — prospek dicatat, dikualifikasi, hingga dimenangkan; dikonversi menjadi pengajuan.
2. **Draf** — RM melengkapi data fasilitas, dokumen awal, dan mengajukan.
3. **Review Kredit** — Analis mengambil alih, melakukan spreading, rating, memo, dan verifikasi dokumen.
4. **Siap Persetujuan** — Pengajuan dinyatakan lengkap (dokumen wajib terverifikasi, rating dan memo tersedia).
5. **Dalam Persetujuan** — Langkah persetujuan dibentuk dari matriks DoA; keputusan dicatat per tanda tangan.
6. **Disetujui** — Seluruh langkah selesai; pengajuan diteruskan ke Legal.
7. **Pengikatan Legal** — Perjanjian dicatat, ditandatangani, dan diregistrasi; CP dipenuhi.
8. **Limit Terbentuk** — Limit dibukukan (gated oleh legal dan CP) dan disinkronkan ke LMS.
9. **Selesai / Pencairan** — Instruksi pencairan diajukan RM, diverifikasi dan disetujui Operasional, lalu dikirim ke LMS.

Setiap perpindahan status menghasilkan entri audit dan notifikasi kepada pihak yang berkepentingan.

# 7. Kebutuhan Fungsional

## 7.1 Modul Pipeline (BR-PIPE)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-PIPE-01 | Sistem mencatat prospek: nasabah, segmen, produk, nilai indikatif, target tanggal, catatan | Wajib |
| BR-PIPE-02 | Sistem menampilkan papan kanban per tahap (Prospek, Terkualifikasi, Proposal, Negosiasi, Dimenangkan, Gagal) | Wajib |
| BR-PIPE-03 | RM dapat memindahkan tahap prospek; perpindahan tercatat pada audit | Wajib |
| BR-PIPE-04 | Prospek yang dimenangkan dapat dikonversi menjadi pengajuan beserta checklist dokumen awal | Wajib |
| BR-PIPE-05 | RM hanya melihat prospek miliknya; peran lain melihat sesuai cakupan | Wajib |
| BR-PIPE-06 | Sistem mencatat profil debitur baru lengkap dengan bentuk badan hukum, jenis kepemilikan, kategori & skala usaha, KBLI, NIB, dan alamat sesuai kebutuhan SLIK OJK | Wajib |
| BR-PIPE-07 | Sistem mencatat profil proyek (nama, lokasi, nilai, pemilik, jadwal, sumber dana) dan struktur pembiayaan (kategori, jenis kontrak, skema, akad) | Wajib |
| BR-PIPE-08 | Sistem mencatat struktur pemegang saham awal termasuk persentase, jenis, negara, dan penanda pengendali (UBO) | Wajib |
| BR-PIPE-09 | Konversi prospek menjadi pengajuan diblokir selama profil debitur belum lengkap (kepemilikan 100%, UBO, data wajib terisi) | Wajib |
| BR-PIPE-10 | Profil debitur dapat dilengkapi melalui halaman master nasabah tanpa harus terlebih dahulu mengonversi prospek | Wajib |

## 7.2 Modul Pengajuan (BR-APP)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-APP-01 | Pengajuan memiliki nomor unik berformat LA-YYYY-NNNN | Wajib |
| BR-APP-02 | RM dapat mengubah data pengajuan selama berstatus Draf atau Dikembalikan | Wajib |
| BR-APP-03 | Pengajuan hanya dapat diajukan bila data wajib dan dokumen minimum terpenuhi | Wajib |
| BR-APP-04 | Daftar pengajuan dapat dicari dan difilter berdasarkan status dan segmen | Wajib |
| BR-APP-05 | Halaman detail menampilkan stepper sembilan tahap dan tab konteks (ringkasan, fasilitas, evaluasi, dokumen, persetujuan, legal, limit, pencairan, audit) | Wajib |
| BR-APP-06 | Setiap perubahan data pengajuan tercatat pada audit trail | Wajib |
| BR-APP-07 | Pengajuan mendukung beberapa transaksi fasilitas: satu plafon utama (isMain) dan satu atau beberapa sub-limit yang merujuk pada transaksi induk | Wajib |
| BR-APP-08 | Setiap transaksi mencatat masa tersedia, grace period, tanggal mulai penarikan, target pencairan, dan asuransi | Wajib |

## 7.3 Modul Evaluasi Kredit (BR-EVAL)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-EVAL-01 | Sistem menyimpan laporan keuangan tahunan (minimal tiga periode) dan menghitung rasio (DSCR, DER, current ratio, EBITDA margin, interest coverage) | Wajib |
| BR-EVAL-02 | Analis dapat menjalankan rating risiko berbasis faktor terbobot; hasil berupa grade 1–10 dan band risiko | Wajib |
| BR-EVAL-03 | Analis menyusun memo kredit; memo wajib ada sebelum siap persetujuan | Wajib |
| BR-EVAL-04 | Rating dan memo memiliki jejak pembuat dan waktu | Wajib |

## 7.4 Modul Dokumen (BR-DOC)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-DOC-01 | Checklist dokumen dibentuk otomatis dari template sesuai segmen dan produk | Wajib |
| BR-DOC-02 | Dokumen dikelompokkan per tahap (Awal, Review Kredit, Legal, Pencairan) | Wajib |
| BR-DOC-03 | RM mengunggah dokumen (nama berkas, simulasi lampiran); Analis/Legal/Kepatuhan memverifikasi atau menolak dengan alasan | Wajib |
| BR-DOC-04 | Dokumen wajib yang belum terverifikasi menghalangi status siap persetujuan | Wajib |
| BR-DOC-05 | Khusus pinjaman daerah, kelengkapan dokumen publik (persetujuan DPRD, perda, SK KPA, dll.) menjadi prasyarat | Wajib |

## 7.5 Modul Persetujuan (BR-APR)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-APR-01 | Langkah persetujuan dibentuk otomatis dari matriks DoA berdasarkan segmen, nilai, dan grade | Wajib |
| BR-APR-02 | Setiap langkah memiliki jumlah tanda tangan minimum, peran penanda tangan, dan SLA | Wajib |
| BR-APR-03 | Grade 7–10 menambahkan/menaikkan langkah Komite Kredit | Wajib |
| BR-APR-04 | Pinjaman daerah selalu memerlukan langkah Kepatuhan | Wajib |
| BR-APR-05 | Anggota komite tidak dapat menandatangani dua kali pada langkah yang sama | Wajib |
| BR-APR-06 | Pengguna dengan delegasi aktif dapat menandatangani "atas nama" delegator dalam batas nilai dan masa berlaku | Wajib |
| BR-APR-07 | Keputusan Kembalikan/Tolak mewajibkan catatan dan menghentikan alur | Wajib |
| BR-APR-08 | Pengembalian mengembalikan pengajuan ke RM; pengajuan ulang membuka siklus persetujuan baru | Wajib |
| BR-APR-09 | Keputusan akhir menyimpan referensi tanda tangan (signature reference) | Wajib |

## 7.6 Modul Legal dan CP (BR-LEG)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-LEG-01 | Legal mencatat dokumen pengikatan: jenis perjanjian, nomor akta, notaris, tanggal tanda tangan, materai, status registrasi | Wajib |
| BR-LEG-02 | CP memiliki uraian, jenis (CP/covenant), status wajib/tidak, bukti, dan status pemenuhan | Wajib |
| BR-LEG-03 | CP hanya dapat dinyatakan terpenuhi bila bukti diisi; waiver hanya dengan alasan tercatat | Wajib |
| BR-LEG-04 | Pembentukan limit diblokir apabila pengikatan belum ditandatangani atau CP wajib belum terpenuhi | Wajib |
| BR-LEG-05 | Register dokumen legal dapat dilihat lintas pengajuan | Wajib |

## 7.7 Modul Limit dan Fasilitas (BR-LIM)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-LIM-01 | Limit dibentuk per fasilitas dengan nilai disetujui, masa berlaku, dan status | Wajib |
| BR-LIM-02 | Pembentukan limit memerlukan status pengikatan legal aktif dan prasyarat CP | Wajib |
| BR-LIM-03 | Pembentukan limit menulis pesan LIMIT_BOOKING ke antrian LMS dalam transaksi yang sama | Wajib |
| BR-LIM-04 | Sistem menampilkan utilisasi limit dan sisa limit | Wajib |
| BR-LIM-05 | Acknowledgment LMS menyimpan referensi limit eksternal | Wajib |
| BR-LIM-06 | Limit dibukukan per transaksi fasilitas (plafon utama dan sub-limit), dengan penomoran transaksi dan penanda utama/sub | Wajib |
| BR-LIM-07 | Sub-limit hanya dapat dibukukan setelah plafon utama pada pengajuan yang sama berstatus aktif | Wajib |
| BR-LIM-08 | Limit mencatat tanggal aktivasi, akhir masa tersedia, mulai penarikan, target pencairan, jatuh tempo, target utilisasi, dan grace period | Wajib |
| BR-LIM-09 | Limit menampilkan plafon disetujui, terpakai, sisa plafon, dan sisa outstanding secara terpisah | Wajib |
| BR-LIM-10 | Limit mencatat jenis kontrak (KMK/KI/project finance/BG/LC/OD/sindikasi), skema konvensional/syariah, dan jenis akad | Wajib |

## 7.8 Modul Pencairan (BR-DIS)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-DIS-01 | RM mengajukan instruksi pencairan: nominal, value date, penerima, bank, metode, catatan | Wajib |
| BR-DIS-02 | Pencairan tidak boleh melebihi sisa limit aktif | Wajib |
| BR-DIS-03 | Maker (RM) dan checker (Operasional) wajib berbeda orang | Wajib |
| BR-DIS-04 | Checker memverifikasi, lalu menyetujui atau menolak dengan alasan | Wajib |
| BR-DIS-05 | Persetujuan menulis pesan DISBURSEMENT ke antrian LMS dan menaikkan utilisasi setelah acknowledgment | Wajib |
| BR-DIS-06 | Kegagalan pengiriman tidak membatalkan transaksi; status FAILED dapat di-retry | Wajib |
| BR-DIS-07 | Pencairan diajukan terhadap limit transaksi tertentu; sisa plafon dan outstanding ditampilkan per transaksi | Wajib |
| BR-DIS-08 | Outstanding dan tanggal penarikan pertama diperbarui saat LMS meng-acknowledge instruksi pencairan | Wajib |

## 7.9 Modul Integrasi LMS (BR-INT)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-INT-01 | Seluruh pesan keluar menggunakan transactional outbox dengan idempotency key deterministik | Wajib |
| BR-INT-02 | Antrian menampilkan status QUEUED, ACKED, FAILED, jumlah percobaan, dan pesan galat | Wajib |
| BR-INT-03 | Pesan gagal dapat di-retry; percobaan maksimum lima kali | Wajib |
| BR-INT-04 | Kontrak API dan contoh payload terdokumentasi di aplikasi | Wajib |
| BR-INT-05 | Kalkulasi angsuran diserahkan ke LMS; LOS mengirim parameter fasilitas dan drawdown, LMS membentuk schedule | Wajib |

## 7.10 Modul Notifikasi, Tugas, Laporan, dan Audit (BR-SUP)

| Kode | Kebutuhan | Prioritas |
|------|-----------|-----------|
| BR-SUP-01 | Notifikasi in-app dibuat untuk tugas, dokumen, SLA, dan perubahan status | Wajib |
| BR-SUP-02 | Halaman Tugas Saya menampilkan langkah persetujuan yang menjadi kewenangan pengguna (langsung maupun delegasi) | Wajib |
| BR-SUP-03 | Notifikasi dapat ditandai dibaca satu per satu atau seluruhnya | Wajib |
| BR-SUP-04 | Laporan menyajikan komposisi segmen, produk, status, konversi pipeline, rata-rata siklus, dan kepatuhan SLA | Wajib |
| BR-SUP-05 | Audit trail bersifat append-only dan dapat difilter | Wajib |
| BR-SUP-06 | Administrator mengelola pengguna, delegasi, aturan DoA, dan template dokumen | Wajib |
| BR-SUP-07 | Simulator DoA menampilkan hasil matriks untuk segmen/nilai/grade tertentu | Sebaiknya |

# 8. Kebutuhan Non-Fungsional

| Kode | Kebutuhan | Target |
|------|-----------|--------|
| BR-NFR-01 | Keamanan akses | Seluruh halaman kecuali login dilindungi sesi; otorisasi aksi di server |
| BR-NFR-02 | Auditabilitas | 100% aksi mutasi tercatat dengan pelaku, waktu, entitas, ringkasan |
| BR-NFR-03 | Kinerja | Waktu muat halaman < 2 detik pada dataset demo |
| BR-NFR-04 | Integritas data | Penulisan penyimpanan atomik; perubahan status dan pesan outbox berada pada transaksi logis yang sama |
| BR-NFR-05 | Idempotensi | Retry pengiriman tidak menggandakan pembukuan |
| BR-NFR-06 | Usabilitas | Antarmuka Bahasa Indonesia, label status jelas, konfirmasi aksi kritis |
| BR-NFR-07 | Portabilitas | Berjalan pada Node.js 20+ tanpa basis data eksternal untuk demo |
| BR-NFR-08 | Ketertelusuran | Setiap keputusan memiliki signature reference dan catatan |

# 9. Aturan Bisnis

1. **Matriks DoA**: aturan dipilih berdasarkan segmen (spesifik segmen diprioritaskan, lalu ALL) dan rentang nilai; jumlah tanda tangan bertingkat sesuai nilai.
2. **Eskalasi grade**: grade 7–10 menambahkan atau menaikkan langkah Komite Kredit.
3. **Kepatuhan**: segmen Pemerintah Daerah selalu memerlukan langkah Kepatuhan.
4. **Delegasi**: hanya berlaku dalam rentang tanggal, batas nilai, dan cakupan segmen; tanda tangan tercatat atas nama delegator.
5. **Kelengkapan**: pengajuan tidak dapat masuk persetujuan tanpa dokumen wajib terverifikasi, rating, dan memo.
6. **Gate limit**: limit hanya terbentuk bila pengikatan legal berstatus aktif, ditandatangani, dan seluruh CP wajib terpenuhi.
7. **Maker–checker**: pengaju dan penyetuju pencairan harus berbeda; verifikasi dan persetujuan dapat dilakukan pejabat yang sama pada tahap checker.
8. **Utilisasi**: utilisasi limit bertambah saat LMS meng-acknowledge instruksi pencairan, bukan saat pengajuan.
9. **SLA**: setiap langkah persetujuan memiliki tenggat; pelanggaran SLA ditampilkan pada dasbor dan laporan.
10. **Siklus ulang**: pengembalian menutup siklus berjalan; pengajuan ulang membuat langkah baru pada siklus berikutnya.
11. **Kelengkapan profil SLIK**: konversi prospek menjadi pengajuan hanya bila data wajib debitur terisi, total kepemilikan saham 100%, dan terdapat pemegang saham pengendali (UBO).
12. **Multi-transaksi**: satu pengajuan dapat memiliki satu plafon utama dan beberapa sub-limit; total plafon adalah penjumlahan seluruh transaksi.
13. **Pembukuan berurutan**: plafon utama harus aktif sebelum sub-limit dapat dibukukan, dan setiap transaksi hanya memiliki satu limit aktif.
14. **Pelacakan outstanding**: terpakai dan sisa outstanding bertambah saat acknowledgment LMS, bukan saat persetujuan pencairan.

# 10. Asumsi dan Ketergantungan

- Bank memiliki matriks kewenangan (DoA) yang disepakati dan diperbarui berkala.
- LMS menyediakan API penerimaan limit dan pencairan beserta acknowledgment.
- Dokumen diunggah sebagai metadata dan tautan; penyimpanan objek produksi berada di luar lingkup demo.
- Identitas pengguna pada produksi berasal dari SSO korporat; demo menggunakan pemilihan identitas.
- Nilai dan tanggal pada dataset demo bersifat fiktif.

# 11. Risiko dan Mitigasi

| Risiko | Dampak | Mitigasi |
|--------|--------|----------|
| Matriks DoA tidak mutakhir | Keputusan tidak sah | Administrasi DoA terpusat + audit perubahan |
| Delegasi disalahgunakan | Akuntabilitas kabur | Batas nilai, masa berlaku, jejak "atas nama" |
| Dokumen palsu/tidak lengkap | Risiko kredit dan hukum | Verifikasi berlapis per peran + blokir gate |
| Pesan LMS ganda | Salah catat limit/pencairan | Idempotency key + transactional outbox |
| Penyimpanan file JSON pada produksi | Korupsi/konkurensi | Demo saja; produksi memakai RDBMS + transaksi |
| Kebocoran data nasabah | Sanksi regulasi | RBAC, audit, dan (produksi) enkripsi serta SSO |

# 12. Kriteria Penerimaan Bisnis

1. Pengajuan dapat berjalan dari prospek hingga pencairan acknowledged LMS tanpa intervensi basis data.
2. Pengguna tanpa kewenangan tidak dapat menandatangani langkah; pengguna dengan delegasi dapat menandatangani atas nama dalam batas yang berlaku.
3. Limit tidak dapat dibukukan saat CP wajib belum terpenuhi (diuji pada data demo).
4. Pencairan tidak dapat diajukan melebihi sisa limit; pengaju tidak dapat menjadi penyetuju.
5. Seluruh aksi kritis muncul pada audit trail dengan pelaku dan waktu.
6. Antrian LMS dapat di-retry tanpa menggandakan pesan.
7. Laporan menampilkan konversi pipeline dan kepatuhan SLA.
8. Prospek dengan profil debitur tidak lengkap tidak dapat dikonversi; profil dapat dilengkapi melalui halaman master nasabah lalu konversi berhasil.
9. Pengajuan dengan plafon utama dan sub-limit dapat membukukan limit per transaksi; sub-limit tertahan sampai plafon utama aktif.
10. Pencairan terhadap transaksi tertentu menampilkan sisa plafon dan sisa outstanding per transaksi.

# 13. Glosarium

| Istilah | Definisi |
|---------|----------|
| LOS | Loan Origination System |
| LMS | Loan Management System |
| DoA | Delegation of Authority — matriks kewenangan persetujuan |
| CP | Conditions Precedent — syarat yang harus dipenuhi sebelum limit/pencairan |
| Covenant | Janji debitur yang dipantau selama masa kredit |
| Maker–checker | Pemisahan fungsi pengaju dan penyetuju |
| Outbox | Pola penulisan pesan integrasi dalam transaksi yang sama dengan perubahan status |
| Grade | Peringkat risiko 1–10 (1 terbaik) |
| SLA | Service Level Agreement — tenggat waktu tiap tahap |
| SLIK OJK | Sistem Layanan Informasi Keuangan OJK — acuan data debitur dan fasilitas yang wajib dilaporkan |
| UBO | Ultimate Beneficial Owner — pemegang saham pengendali |
| KBLI | Klasifikasi Baku Lapangan Usaha Indonesia |
| Plafon utama | Batas kredit transaksi induk (TRX 1) pada satu pengajuan |
| Sub-limit | Batas kredit turunan yang merujuk plafon utama (mis. BG/LC) |
| Masa tersedia | Periode availability penarikan fasilitas |
| Grace period | Tenggang sebelum kewajiban angsuran pertama |
| Outstanding | Saldo pokok terutang yang dilaporkan LMS |
| Akad | Perjanjian syariah (murabahah, mudharabah, musyarakah, ijarah) |

# 14. Persetujuan Dokumen

| Peran | Nama | Tanda Tangan | Tanggal |
|-------|------|--------------|---------|
| Head of Credit |  |  |  |
| Head of Credit Operations |  |  |  |
| Legal & Compliance |  |  |  |
| Product Owner |  |  |  |
