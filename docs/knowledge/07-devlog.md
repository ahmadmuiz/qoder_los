# 07 — Log Pengembangan

Catatan kronologis pembangunan NusaLOS, alasan keputusan, dan masalah yang ditemukan. Gunakan sebagai jejak untuk review; bukan panduan langkah demi langkah.

## Ringkasan fase

| Fase | Hasil utama | Keluaran |
|------|-------------|----------|
| 1. Fondasi | Next.js 15 App Router, TypeScript strict, Tailwind, port 4310 | Kerangka aplikasi |
| 2. Domain | Tipe entitas, seed 14 pengguna/7 pengajuan, matriks DoA, fungsi workflow | `lib/types.ts`, `lib/workflow.ts`, `scripts/seed.ts` |
| 3. Fitur | Pipeline → pencairan, delegasi, notifikasi, antarmuka LMS, admin | `lib/actions.ts`, 18 rute halaman |
| 4. Verifikasi | Alur utama diuji di browser, termasuk delegasi dan ACK LMS | Catatan uji |
| 5. Dokumentasi | BRD, TRD, FSD (Markdown + Word) | `docs/`, `deliverables/` |
| 6. Presentasi | Dek 18 slide (termasuk profil SLIK dan fasilitas multi-transaksi) | `deliverables/NusaLOS-Presentation.pptx` |
| 7. Knowledge base | Dokumen 01–10 dan graf pengetahuan | `docs/knowledge/` |
| 8. Pengayaan SLIK | Profil debitur, master nasabah, fasilitas multi-transaksi, limit per transaksi | Model, seed, `/borrowers/[id]`, BRD/TRD/FSD v1.1 |
| 9. LMS microservice | Engine schedule, API v1, UI terpisah, lifecycle, reporting, integrasi LIVE | `lms/`, docs LMS, 48 automated tests |

## Fase 1 — Fondasi

- Dipilih Next.js App Router dengan Server Actions agar tidak perlu lapisan API terpisah untuk aplikasi internal. Semua mutasi berada di `lib/actions.ts`.
- Port 4310 dipakai konsisten untuk `dev` dan `start` agar tidak bentrok dengan aplikasi lain di mesin pengembang.
- Penyimpanan awal langsung berupa JSON (`data/los.json`) dengan tulisan atomik (tulis `.tmp` lalu `rename`) dan `mutate()` sinkron. Node satu thread membuat pola baca-ubah-tulis aman per permintaan pada skala demo.
- Palet navy/brass dipilih untuk memberi kesan perbankan korporat tanpa bergantung pada pustaka UI berat.

## Fase 2 — Domain dan aturan

- Status domain disimpan dalam bahasa Inggris; label Indonesia dipusatkan di `lib/labels.ts`. Keputusan ini mencegah percabangan string berbahasa Indonesia di logika.
- Matriks DoA dijadikan data (`DoaRule[]`) dan algoritmanya fungsi murni agar dapat disimulasikan di layar admin.
- `defaultConditions` membuat CP/covenant standar saat pengajuan masuk persetujuan, sehingga gate limit dan pencairan punya objek nyata untuk diperiksa.
- Seed dibuat deterministik secara struktur (id tetap untuk pengajuan, limit, dan pesan outbox) agar skenario demo dan dokumentasi merujuk id yang sama.

## Fase 3 — Fitur

Urutan implementasi mengikuti alur bisnis, bukan urutan menu:

1. Pipeline (prospek, konversi WON → pengajuan DRAFT).
2. Draft dan submit dengan prasyarat KYC serta dokumen intake.
3. Review (klaim analis, dokumen, rating, memo, siap persetujuan).
4. Persetujuan (kirim, kuorum, delegasi, kembalikan, setujui ulang).
5. Legal dan CP.
6. Limit dan outbox.
7. Pencairan maker–checker dan ACK LMS.
8. Notifikasi, laporan, audit, admin.

Keputusan penting:

- **Flash berbasis redirect** (`?ok=`/`?err=`) dipilih agar Server Action tetap kompatibel dengan form biasa dan tidak memerlukan state klien.
- **`revalidatePath("/", "layout")`** setelah setiap mutasi menyederhanakan invalidasi; dataset kecil sehingga biaya render ulang dapat diterima.
- **Utilisasi limit hanya bertambah saat ACK**, sementara pengajuan pencairan memakai perhitungan *pending* untuk mencegah overdisbursement.
- **Maker–checker** ditegakkan di server, bukan hanya dengan menyembunyikan tombol.

## Fase 4 — Verifikasi

- Alur golden path dijalankan di browser: login Budi (RM) → ajukan → Aditya (ANALYST) → rating/memo → Hendra (CREDIT_HEAD) → komite → legal → limit → pencairan → ACK.
- Delegasi diuji dengan Rudi Santoso menandatangani atas nama Hendra Wijaya; audit mencatat "atas nama".
- Antarmuka LMS diuji: pesan `QUEUED` dikirim, menjadi `ACKED`, `utilised` bertambah, `lmsTxnId` terisi.
- Semua rute utama diperiksa mengembalikan HTTP 200 untuk admin.
- Pengayaan diuji: prospek baru dengan debitur baru → gate SLIK menolak konversi → profil dilengkapi lewat `/borrowers/[id]` → konversi berhasil; pembukuan limit transaksi utama dan verifikasi pencairan per transaksi di `LA-2026-0003`.
- Tangkapan layar asli tidak tersedia di lingkungan browser otomatis (`NATIVE_BROWSER_VIEWPORT_UNAVAILABLE`); verifikasi dilakukan melalui accessibility snapshot.

## Fase 5 — Dokumen formal

- BRD, TRD, dan FSD ditulis dalam Markdown agar mudah di-diff, lalu diekspor ke Word dengan `scripts/md2docx.py`.
- Ekspor memakai `python-docx` dengan halaman sampul, field TOC, header tabel berulang, dan footer bernomor halaman. `updateFields` diaktifkan agar Word memperbarui daftar isi saat dibuka.
- Semua dokumen memakai penomoran requirement yang dapat dilacak (BR-*, TC-*) dan matriks ketertelusuran di TRD.

## Fase 6 — Presentasi

- Dek 18 slide dibangun dengan `python-pptx` (16:9), tanpa template pihak ketiga. Dua slide tambahan (05–06) membahas profil SLIK/pemegang saham dan fasilitas multi-transaksi beserta limit per transaksi; slide setelahnya bergeser nomornya.
- Setiap slide diberi catatan pembicara; angka demo (14 pengguna, 9 prospek, 7 pengajuan, 61 dokumen) diambil dari seed agar konsisten dengan aplikasi.
- Pratinjau dilakukan dengan mengekspor PPTX ke PDF melalui Microsoft PowerPoint (AppleScript), lalu merender halaman dengan `pypdfium2`. `qlmanage` tidak dipakai untuk PPTX karena menggantung.

## Fase 7 — Knowledge base

- Dokumen 01–10 disusun dari kode aktual, bukan dari niat desain. Setiap klaim tentang guard atau status diperiksa ke `lib/actions.ts`.
- Graf pengetahuan dibangun dari daftar entitas, aksi, dan dokumen melalui `scripts/build_knowledge_graph.mjs`; hasilnya Mermaid (untuk dibaca manusia) dan JSON (untuk mesin).

## Fase 8 — Pengayaan data SLIK dan fasilitas multi-transaksi

Permintaan lanjutan: menyelaraskan data pipeline dan nasabah dengan kebutuhan pelaporan SLIK OJK dan praktik bank besar Indonesia, serta mencatat limit per transaksi/sub-fasilitas.

- **Model**: `Borrower` diperluas (bentuk badan hukum, jenis kepemilikan, kategori debitur, skala usaha, status, KBLI, NIB, alamat lengkap, pemegang saham + UBO); `Opportunity`/`Application` menyimpan profil proyek dan atribut pembiayaan; `Facility` mendapat `transactionNo`, `isMain`, `subLimitOf`, masa tersedia, grace, target pencairan, asuransi; `LimitRecord` menyalin atribut transaksi dan menambah `outstandingPrincipal`, `firstDrawdownDate`, `availabilityEndDate`, `targetUtilizationPct`.
- **Gate konversi**: `profileCompleteness()` mewajibkan data wajib, kepemilikan 99–101%, dan minimal satu pengendali. Pesan penolakan menyebut field kurang dan menautkan ke halaman profil.
- **Master nasabah**: rute `/borrowers/[id]` memungkinkan profil dan pemegang saham diubah tanpa harus mengonversi prospek. Otorisasi `canEditBorrower()` = ADMIN atau RM pemilik prospek/pengajuan; RM lain melihat kartu baca-saja.
- **Form pipeline**: satu formulir tiga bagian (debitur lama/baru, proyek, struktur pembiayaan) dengan field SLIK; kartu pipeline menampilkan nama proyek, kategori/kontrak/skema/akad, dan tautan profil.
- **Limit multi-transaksi**: `bookLimit` membukukan per fasilitas; sub-limit menunggu plafon utama `ACTIVE`. Pencairan memilih transaksi dan menghitung sisa per `limitId`.
- **Seed**: tujuh pengajuan kini memuat sub-limit BG/LC/KMK, profil SLIK lengkap untuk seluruh debitur, dan dua limit aktif (plafon utama + sub-limit BG).

## Fase 9 — LMS Nusantara sebagai microservice

Permintaan: LMS terpisah dengan UI sendiri, API untuk LOS, dan kalkulator lengkap untuk parameter pembiayaan, akad, schedule, day basis, grace, frekuensi pokok/bunga, rate + margin, serta lifecycle.

- **Riset dan requirement**: konvensi pembiayaan korporasi Indonesia (ACT/360, grace, balloon, floating), lifecycle refloat/restrukturisasi/standstill/write-off, dan kontrak integrasi ditulis di `lms/docs/01`–`03` sebelum implementasi.
- **Engine**: fungsi murni di `lms/src/engine/`; schedule selalu menutup pokok di periode terakhir, pembulatan rupiah penuh, dan tanggal bisnis Asia/Jakarta.
- **Server**: Node `http` tanpa framework agar dependensi minimal; route HTML dan API v1 berbagi service layer. Store JSON atomik terpisah dari LOS.
- **UI**: dashboard, fasilitas, tranche, schedule sticky, aksi lifecycle dalam `<details>`, report dan CSV; CSS/JS vanilla untuk filter, konfirmasi, format uang, dan print.
- **Integrasi**: endpoint `limit-booking` dan `disbursement` idempoten dengan header `Idempotency-Key`. LOS `processOutbox` memanggil keduanya saat `LMS_API_URL` diset dan menyimpan `lmsRef`, `lmsTxnId`, `lmsScheduleUrl`.
- **Verifikasi**: 36 engine test + 12 API test lulus; alur LIVE LOS → LMS diuji dari UI (limit `LA-2026-0004` → `FAC-2026-0006`; pencairan `DIS-2026-0193` → `DD-2026-0007`, schedule 24 periode).

## Masalah yang ditemukan dan perbaikan

| # | Gejala | Akar masalah | Perbaikan |
|---|--------|--------------|-----------|
| 1 | Halaman kosong setelah sampul Word; glyph page break aneh | `doc.add_page_break()` menambah paragraf berisi break | Ganti dengan `page_break_before` pada heading "Daftar Isi" dan setiap Heading 1; validasi 15 `pageBreakBefore` |
| 2 | `build_deck.py` IndexError | 7 kartu masalah, tetapi tata letak hanya 6 posisi | Kurangi menjadi 6 kartu dan sesuaikan subjudul |
| 3 | `qlmanage -t` menggantung pada PPTX | Quick Look tidak menangani berkas besar dengan baik | Ekspor ke PDF via PowerPoint, render dengan `pypdfium2` |
| 4 | Kunci outbox ganda `dis-dis_2` | Seed membuat pesan untuk pencairan yang belum disetujui | Tambah `dis_4` (APPROVED) dan pesan `dis-dis_4`; tambah guard duplikat di `approveDisbursement` |
| 5 | Waiver CP dapat disimpan tanpa alasan | Form hanya mengirim status | Wajibkan `evidence` untuk `WAIVED` di aksi dan form; selaraskan BRD/TRD/FSD |
| 6 | Pengaju dapat menyetujui pencairannya sendiri | Guard hanya memeriksa status | Tambah pemeriksaan `requestedBy === user.id` pada verifikasi dan persetujuan |
| 7 | Prospek non-WON dapat dikonversi | Konversi hanya memeriksa keberadaan prospek | Tambah guard `stage === "WON"` |
| 8 | Cakupan kartu pada sampul menutupi teks tahap | Bentuk dekoratif ditempatkan di area teks | Pindahkan dua lingkaran kecil ke sudut kanan |
| 9 | Chip gate pada slide alur bertumpuk | Lebar dan posisi chip tidak dihitung ulang | Sesuaikan `x`/`width` ke 0.75/3.6/6.85/9.7 |
| 10 | Tombol "Simpan prospek" tidak berefek | Input nominal memakai `min=1` + `step=1000000` sehingga basis step 1 dan nilai bulat ditolak `stepMismatch` | Hapus `step` dari input nominal; validasi tetap lewat `min` dan server |
| 11 | Prospek tidak bisa dikonversi karena profil belum lengkap, tetapi profil hanya bisa diubah setelah konversi | Gate SLIK ditambahkan tanpa jalur edit pra-konversi | Tambah `canEditBorrower`, aksi profil berbasis `borrowerId`, halaman `/borrowers/[id]`, dan tautan dari kartu pipeline |
| 12 | Restrukturisasi LMS mengabaikan rate baru | Payload form mengirim `newRate` bertingkat, service membaca field datar | `applyRestructure` membaca `payload.newRate` sebelum fallback field lama |
| 13 | Nomor pencairan duplikat `DIS-2026-0192` saat membuat pencairan baru | Seed menambah `dis_4` tanpa menaikkan `sequences.DIS` | `sequences.DIS` dinaikkan ke 192 di seed, data runtime dirapikan |

## Keputusan yang ditunda (utang teknis yang disadari)

- Tidak ada autentikasi nyata; login adalah pemilihan akun.
- Tidak ada job latar untuk SLA dan outbox; semuanya dipicu operator.
- Halaman administrasi tidak memiliki guard peran di level halaman; hanya aksinya yang dijaga.
- `LIMIT_UPDATE` dan scope delegasi `DISBURSEMENT` ada di tipe tetapi belum diimplementasikan.
- Dokumen hanya menyimpan nama berkas; tidak ada unggahan biner.

Daftar lengkap ada di `09-review-checklist.md` dan `06-keamanan-audit.md`.
