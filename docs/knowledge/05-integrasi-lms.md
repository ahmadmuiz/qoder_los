# 05 — Integrasi LMS (Transactional Outbox)

Referensi: `lib/actions.ts` (`approveDisbursement`, `processOutbox`, `retryOutbox`, `bookLimit`), `lib/types.ts` (`OutboxMessage`, `LimitRecord`, `Disbursement`), layar `app/(console)/interfaces/page.tsx`.

## 1. Mengapa outbox, bukan API call langsung

LOS **tidak** memanggil LMS di dalam Server Action yang sama dengan penyimpanan data. Alasannya:

1. **Konsistensi** — keputusan bisnis (pencairan disetujui) dan pesan integrasi harus ada atau tidak ada bersama. Keduanya ditulis dalam satu `mutate()`.
2. **Bisa diulang** — kegagalan jaringan tidak kehilangan instruksi; pesan tetap tersimpan dan dapat dikirim ulang.
3. **Idempotensi** — LMS dapat menerima pesan yang sama lebih dari sekali tanpa mencatat transaksi ganda.
4. **Observabilitas** — antrian dapat diperiksa, di-retry, dan diaudit tanpa membuka log server.

LMS adalah pemilik jadwal angsuran, bunga, dan amortisasi. LOS hanya mengirim fakta: limit yang harus dibukukan dan instruksi pencairan.

## 2. Model pesan

```ts
interface OutboxMessage {
  id: string;
  kind: "LIMIT_BOOKING" | "LIMIT_UPDATE" | "DISBURSEMENT";
  refId: string;                 // id limit atau id disbursement
  applicationId: string;
  idempotencyKey: string;        // kunci anti-duplikasi
  payload: Record<string, unknown>;
  status: "QUEUED" | "SENT" | "ACKED" | "FAILED";
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}
```

Siklus status: `QUEUED → SENT → ACKED`, atau `SENT → FAILED` (di simulasi, `processOutbox` langsung `ACKED`). `FAILED → QUEUED` lewat retry. `ACKED` bersifat final.

### Kunci idempotensi

| Kejadian | Kunci | Catatan |
|----------|-------|---------|
| Pembukuan limit baru | `lim-<limitId>-v1` | Versi naik bila limit diperbarui (`LIMIT_UPDATE`) |
| Pencairan | `dis-<disbursementId>` | Satu pencairan hanya boleh punya satu instruksi |

`approveDisbursement` **menolak** bila kunci `dis-<id>` sudah ada di outbox, termasuk bila pesan lama berstatus `FAILED`. Untuk mengirim ulang, gunakan retry pesan yang sama — jangan menyetujui ulang.

## 3. Titik pembuatan pesan

### `bookLimit` (OPS/ADMIN), per transaksi

Prasyarat: status `LEGAL_BINDING`/`LIMIT_ESTABLISHED`, perjanjian `SIGNED`/`REGISTERED`, tidak ada CP wajib `OPEN`, belum ada limit `ACTIVE` untuk fasilitas itu, dan bila `subLimitOf` terisi plafon utama induk harus sudah `ACTIVE`.

Menulis bersamaan: `LimitRecord` (`ACTIVE`, `utilized: 0`, `outstandingPrincipal: 0`), pesan `LIMIT_BOOKING` berstatus `QUEUED`, status pengajuan `LIMIT_ESTABLISHED`, audit `LIMIT_BOOK`, notifikasi ke pemilik.

Payload:

```json
{
  "facilityId": "fac_1",
  "facilityName": "Plafon Utama — KMK",
  "transactionNo": 1,
  "isMain": true,
  "subLimitOf": null,
  "contractType": "KMK",
  "financingScheme": "CONVENTIONAL",
  "amount": 600000000000,
  "currency": "IDR",
  "effectiveFrom": "2026-10-15T…",
  "availabilityEndDate": "2027-10-15T…",
  "targetDisbursementDate": "2026-12-01T…",
  "gracePeriodMonths": 0,
  "targetUtilizationPct": 90,
  "expiry": "2036-…"
}
```

### `approveDisbursement` (OPS/CREDIT_HEAD/ADMIN)

Prasyarat: status `CHECKED`, penyetuju bukan pengaju, kunci `dis-<id>` belum ada.

Peserta maker–checker:

| Peran | Aksi | Status hasil |
|-------|------|--------------|
| Pemilik/RM | `requestDisbursement` | `REQUESTED` |
| OPS | `checkDisbursement` | `CHECKED` |
| OPS/CREDIT_HEAD (selain pengaju) | `approveDisbursement` | `APPROVED` + outbox `QUEUED` |
| OPS/CREDIT_HEAD | `rejectDisbursement` | `REJECTED` |

Payload:

```json
{
  "txnRef": "DIS-2026-0192",
  "limitRef": "LMS-LIM-000342",
  "amount": 10000000000,
  "valueDate": "2026-12-01T…",
  "beneficiary": "PT Agro Lestari Mandiri",
  "account": "123-00-0456789-1",
  "bank": "Bank Nusa Cab. Surabaya",
  "method": "TRANSFER"
}
```

`limitRef` memakai `lmsRef` limit bila sudah ada; jika belum, dipakai id lokal sebagai referensi sementara.

## 4. Pemrosesan dan acknowledgment

`processOutbox` (OPS/ADMIN), hanya untuk `QUEUED`/`FAILED`:

1. `attempts += 1`, status `SENT`.
2. Simulasi gateway mengembalikan `LMS-TX-<5 digit>` dan status `ACKED`.
3. Efek per jenis:
   - `LIMIT_BOOKING` → `LimitRecord.lmsRef` diisi `LMS-LIM-<6 digit>` bila belum ada.
   - `DISBURSEMENT` → pencairan `ACKNOWLEDGED`, `lmsTxnId` diisi, `LimitRecord.utilized += amount` dan `outstandingPrincipal += amount` pada transaksi yang ditarik; `firstDrawdownDate` diisi tanggal valuta bila masih kosong.
4. Audit `LMS_ACK` mencatat referensi acknowledgment.

**Penting:** utilisasi dan outstanding limit **hanya** bertambah saat ACK, bukan saat pengajuan atau persetujuan. Ini menjaga agar plafon tersedia tidak terpotong oleh instruksi yang belum diterima LMS. Perlindungan terhadap overdisbursement sebelum ACK dilakukan di `requestDisbursement` dengan menghitung nominal berstatus `REQUESTED/CHECKED/APPROVED/SENT` sebagai *pending*, per `limitId` transaksi.

### Retry

`retryOutbox` hanya menerima `FAILED`: status kembali `QUEUED`, `attempts += 1`, audit `LMS_RETRY`. Kebijakan produksi yang disarankan: maksimum 5 percobaan dengan backoff eksponensial, lalu eskalasi manual. Simulasi tidak menjalankan job otomatis; operator menekan tombol di layar **Antarmuka LMS**.

## 5. Kontrak API yang disimulasikan

| Elemen | Nilai simulasi | Rekomendasi produksi |
|--------|----------------|----------------------|
| Transport | fungsi internal `processOutbox` | HTTPS REST + mTLS |
| Endpoint limit | — | `POST /v1/limits`, `PATCH /v1/limits/{ref}` |
| Endpoint pencairan | — | `POST /v1/disbursements` |
| Idempotensi | kolom `idempotencyKey` | header `Idempotency-Key` |
| Acknowledgment | `LMS-TX-…`, `LMS-LIM-…` | `202 Accepted` + `transactionId`, webhook status |
| Kegagalan | status `FAILED` + `lastError` | 4xx final, 5xx/timeout dapat di-retry |
| Jadwal angsuran | tidak dikirim | dibuat LMS dari parameter fasilitas |

Contoh kontrak pencairan:

```http
POST /v1/disbursements
Authorization: Bearer <token>
Idempotency-Key: dis-dis_4
Content-Type: application/json

{ "txnRef": "DIS-2026-0192", "limitRef": "LMS-LIM-000342", "amount": 10000000000,
  "valueDate": "2026-12-01", "beneficiary": { "name": "PT Agro Lestari Mandiri",
  "account": "123-00-0456789-1", "bank": "Bank Nusa Cab. Surabaya" },
  "method": "TRANSFER" }
```

Respons sukses: `202 { "transactionId": "LMS-TX-90551", "status": "ACCEPTED" }`. Respons konflik idempotensi: `409` dengan `transactionId` yang sudah ada — LOS harus memperlakukan ini sebagai sukses dan menyimpan referensi tersebut.

## 6. Data demo

| Pesan | Jenis | Status | Catatan |
|-------|-------|--------|---------|
| ob_1 | LIMIT_BOOKING | ACKED | limit `lim_1`, `lmsRef` terisi |

Dataset juga memuat sub-limit `lim_2` (BG Rp 20 M) di bawah fasilitas yang sama, sudah `ACTIVE` dengan `lmsRef` sendiri — contoh pembukuan transaksi kedua setelah plafon utama.
| ob_2 | DISBURSEMENT | ACKED | DIS-2026-0188, utilised Rp 40 M |
| ob_3 | DISBURSEMENT | FAILED (3/5) | DIS-2026-0190, timeout gateway — bahan demo retry |
| ob_4 | DISBURSEMENT | QUEUED | DIS-2026-0192, siap dikirim — bahan demo ACK |

## 7. Migrasi ke produksi

1. Ganti `processOutbox` dengan worker yang membaca pesan `QUEUED`/`FAILED` dari tabel outbox; gunakan `SELECT … FOR UPDATE SKIP LOCKED`.
2. Pertahankan pola kunci idempotensi; jangan membangkitkan kunci baru saat retry.
3. Tambahkan kolom `nextAttemptAt` dan backoff; batasi percobaan (5) lalu tandai `FAILED` final dan kirim notifikasi OPS.
4. Verifikasi acknowledgment lewat webhook atau polling status, bukan hanya respons sinkron.
5. Rekonsiliasi harian: jumlah instruksi `ACKED` vs transaksi LMS vs mutasi utilisasi.
6. Jangan menghitung bunga/angsuran di LOS; parameter fasilitas (tenor, rate, tipe) cukup dikirim sekali saat pembukuan limit.
