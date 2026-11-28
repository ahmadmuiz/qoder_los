---
title: LMS Nusantara — Konvensi Pembiayaan
subtitle: Formula schedule, day count, grace, rate, dan lifecycle
doc_id: LMS-CONV-001
version: 1.0
date: 28 November 2026
classification: Internal — Lingkungan Demonstrasi
---

Dokumen ini adalah acuan perhitungan engine LMS. Semua formula memakai pokok dalam rupiah penuh, rate dalam persen per annum, dan tanggal kalender.

# 1. Terminologi

| Istilah | Arti |
|---|---|
| Fasilitas | Plafon kredit yang disetujui, dapat memiliki beberapa tranche. |
| Tranche / drawdown | Penarikan aktual atas fasilitas; unit utama perhitungan schedule. |
| Availability period | Rentang waktu fasilitas boleh ditarik. |
| Grace period | Masa tenggang; pada v1 grace pokok berarti bunga tetap dibayar, sedangkan full moratorium menunda seluruh kas. |
| Interest period | Frekuensi perhitungan/tagihan bunga (bulanan, kuartalan, semesteran, tahunan). |
| Principal period | Frekuensi pembayaran pokok; boleh berbeda dari interest period. |
| Day count basis | Konvensi jumlah hari untuk bunga: ACT/360, ACT/365, 30/360. |
| Base rate | Rate acuan pasar (mis. JIBOR/SOFR/repo) yang diinput manual. |
| Margin | Spread bank di atas base rate. |
| Effective rate | Base rate + margin (floating) atau fixed rate. |
| Amortization | Pola pembayaran pokok: annuity, effective/declining, flat, bullet. |
| Balloon | Porsi pokok yang ditahan sampai akhir tenor. |
| Refloating | Perubahan base rate/margin yang memicu perhitungan ulang angsuran sisa. |
| Restrukturisasi | Perubahan syarat kredit (tenor, rate, grace, metode) atas outstanding. |
| Standstill | Penundaan penagihan/eksekusi untuk periode tertentu. |
| Write-off | Penghapusan buku atas outstanding yang dinilai tidak tertagih. |
| Akad | Dasar syariah: Murabahah, Ijarah, Musyarakah, Mudharabah; atau konvensional. |

# 2. Effective rate

```
fixed:     r = fixedRate
floating:  r = baseRate + margin
```

Rate per periode annuity dihitung nominal:

```
i = r / periodsPerYear
```

`periodsPerYear` mengikuti interest period: 12 (bulanan), 4 (kuartalan), 2 (semesteran), 1 (tahunan). Untuk bunga aktual, rate tahunan selalu dipakai bersama basis hari.

# 3. Day count

## ACT/360

```
days = actualDays(start, end)
interest = principal × r × days / 360
```

## ACT/365

```
days = actualDays(start, end)
interest = principal × r × days / 365
```

## 30/360 (US/NASD, disederhanakan)

```
d1 = min(day(start), 30)
d2 = day(end)
if d2 == 31 and d1 == 30: d2 = 30
days = 360 × (year2 − year1) + 30 × (month2 − month1) + (d2 − d1)
interest = principal × r × days / 360
```

Tanggal disimpan sebagai UTC date (`YYYY-MM-DD`) agar tidak bergeser oleh timezone. Tidak ada penyesuaian hari libur pada v1.

## Contoh

Pokok Rp 120.000.000, rate 10,50%, periode 1–31 Januari (31 hari):

| Basis | Hari | Bunga |
|---|---:|---:|
| ACT/360 | 31 | Rp 1.085.000 |
| ACT/365 | 31 | Rp 1.070.137 |
| 30/360 | 30 | Rp 1.050.000 |

# 4. Amortization

## 4.1 Annuity

Angsuran total konstan sampai rate berubah:

```
A = P × i / (1 − (1 + i)^−n)
```

- `P` = pokok efektif pada awal amortization (setelah grace/kapitalisasi).
- `n` = jumlah periode angsuran yang tersisa.
- Bunga tiap periode dihitung dari pokok awal periode dengan day count.
- Pokok = A − bunga.
- Periode terakhir menyesuaikan agar closing principal = 0.
- Annuity mensyaratkan interest period = principal period.

Contoh: P = Rp 120.000.000, r = 10,50%, bulanan, 12 periode → A ≈ Rp 10.577.832; total bunga ≈ Rp 6.933.988.

## 4.2 Effective / declining

Pokok dibagi rata pada principal period; bunga dihitung dari pokok yang masih outstanding:

```
principal_t = P / nPrincipal
interest_t  = opening_t × r × days_t / basis
```

Bila principal period lebih jarang dari interest period, principal hanya jatuh pada periode pokok; periode lain hanya bunga.

## 4.3 Flat

Bunga selalu dihitung dari pokok awal, bukan outstanding:

```
interest_t = P0 × r × days_t / basis
principal_t = P / nPrincipal
```

## 4.4 Bullet

Bunga dibayar setiap interest period; seluruh pokok jatuh pada maturity. Balloon dapat dikombinasikan dengan effective/flat/annuity: porsi balloon tidak diamortisasi dan jatuh pada periode terakhir.

## 4.5 Kombinasi periode

Contoh umum korporasi: bunga bulanan, pokok kuartalan.

- Baris schedule tetap bulanan.
- `principalDue` hanya terisi pada bulan ke-3, 6, 9, dst.
- Bunga tetap dihitung setiap bulan dari outstanding.
- Pada maturity, sisa pokok (termasuk pembulatan/balloon) dilunasi.

# 5. Grace period

## 5.1 Grace pokok / interest-only

- Tidak ada principal due selama `graceMonths`.
- Bunga tetap ditagih setiap interest period.
- Setelah grace, pokok diamortisasi ulang atas sisa tenor.
- Untuk annuity, payment dihitung ulang dengan `n` periode tersisa.

Contoh: P = Rp 120.000.000, 12 bulan, grace 3 bulan, rate 10,50%. Tiga bulan pertama hanya bunga; sisa 9 bulan annuity ≈ Rp 13.923.442 per bulan.

## 5.2 Full moratorium

- Tidak ada kas yang jatuh selama grace.
- Bunga diakru dan dikapitalisasi ke pokok pada akhir grace (default), atau ditagihkan pada periode pertama setelah grace bila `capitalizeInterest=false`.
- Setelah grace, schedule dibentuk dari pokok + bunga kapitalisasi.

# 6. Floating rate dan refloating

- Effective rate = base + margin.
- Refloating mengubah base/margin efektif pada **awal periode berikutnya**. Bunga periode berjalan tetap memakai rate lama.
- Baris yang sudah dibayar tidak diubah.
- Pokok awal periode pertama setelah refloat menjadi basis perhitungan ulang annuity; jumlah periode tersisa dipertahankan.
- Setiap refloat menambah event dengan tanggal efektif, rate lama, rate baru, dan alasan.

# 7. Restrukturisasi

Restrukturisasi v1:

1. Hitung outstanding aktual = pokok awal − pokok dibayar − pokok write-off.
2. Batalkan baris schedule yang belum jatuh (setelah tanggal efektif).
3. Bentuk schedule baru dari outstanding dengan parameter baru: tenor tambahan, rate, grace, amortization, principal/interest period.
4. Maturity baru = tanggal efektif + tenor tersisa + tenor tambahan.
5. Histori pembayaran dan baris lama dipertahankan; event `RESTRUCTURE` mencatat parameter lama dan baru.

Restrukturisasi tidak menghapus tunggakan. Bila ada baris overdue, pokoknya tetap termasuk outstanding dan dapat dimasukkan ke schedule baru.

# 8. Standstill

- Periode standstill = `[effectiveDate, effectiveDate + months)`.
- Tidak ada tagihan pokok/bunga selama periode tersebut.
- Bunga standstill dihitung dari outstanding dengan rate berlaku.
- Bila `capitalizeInterest=true`, bunga ditambahkan ke pokok schedule baru.
- Bila false, bunga ditagihkan sebagai komponen interest pada baris pertama setelah standstill.
- Schedule sisa dibentuk setelah tanggal standstill berakhir; maturity bergeser sebesar durasi standstill.
- Status drawdown menjadi `STANDSTILL` sampai tanggal berakhir, lalu kembali `ACTIVE` secara operasional.

# 9. Write-off

- Write-off penuh: outstanding menjadi 0; semua baris future menjadi `CANCELLED`; status `WRITTEN_OFF`.
- Write-off parsial: mengurangi outstanding sebesar nilai write-off; sisa tetap dijadwalkan.
- Nilai write-off masuk report kerugian dan register lifecycle.
- Tidak ada reversal otomatis pada v1; koreksi dilakukan melalui event manual (di luar scope UI v1).

# 10. Pembayaran dan outstanding

```
outstanding = originalPrincipal
            − Σ paidPrincipal
            − Σ writeOffPrincipal
```

Alokasi pembayaran parsial: bunga tertunggak terlebih dahulu, lalu pokok. Pembayaran penuh menandai baris `PAID`. Pembayaran tidak mengubah schedule kontraktual ke depan; schedule berikutnya membentuk ulang dari outstanding aktual bila ada lifecycle.

# 11. Pembulatan

- Pokok, bunga, biaya, dan total dibulatkan ke rupiah penuh per baris.
- Selisih pembulatan pokok diselesaikan pada baris terakhir.
- Persentase disimpan dengan presisi desimal; perhitungan internal tidak dibulatkan sebelum hasil akhir baris.

# 12. Akad

| Akad | Perlakuan schedule v1 |
|---|---|
| Konvensional | Bunga = rate × pokok × hari / basis. |
| Murabahah | Margin tetap disepakati; schedule memakai margin sebagai rate tetap. Label UI "Margin". |
| Ijarah | Ujrah tetap; schedule memakai rate tetap sebagai rental. Label UI "Ujrah". |
| Musyarakah | Bagi hasil bank = proyeksi laba × rasio bank. Memerlukan input proyeksi laba per periode; tanpa itu API 422. |
| Mudharabah | Sama dengan Musyarakah untuk simulasi bagi hasil; memerlukan proyeksi laba dan rasio. |

Untuk Musyarakah/Mudharabah, pokok dikembalikan menurut principal period; komponen `interestDue` diberi label "Bagi hasil". Ini adalah simulasi schedule, bukan perhitungan akuntansi syariah penuh.

# 13. Sumber riset

- Investopedia — *Day-Count Conventions*: https://www.investopedia.com/terms/d/daycount.asp
- Wikipedia — *Day count convention*: https://en.wikipedia.org/wiki/Day_count_convention
- Frappe Lending — *Loan Interest Accrual*: https://docs.frappe.io/lending/loan-interest-accrual
- World Bank — *Guidelines for Conversion of Loan Terms*: https://thedocs.worldbank.org/en/doc/899841507317693525-0340022017/render/guidelinesibrdloanconversion6ed20140402.pdf
- OJK/industry practice — restrukturisasi, standstill, write-off; ringkasan konsep dari NPA Experts dan Practical Law.
- TAF — *Sharia Financing Schemes*: https://taf.co.id/en/article/sharia-financing-schemes
- FLIN — *Rumus angsuran flat, efektif, anuitas*: https://flin.co.id/blog/rumus-angsuran/

# 14. Catatan implementasi

Engine menghasilkan schedule dari snapshot parameter. Aksi lifecycle membentuk ulang baris future dan menyimpan event; tidak ada mutasi in-place atas baris yang sudah dibayar. Dengan demikian schedule dapat direproduksi dan diaudit.
