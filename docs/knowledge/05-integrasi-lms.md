# 05 — Integrasi LMS (Transactional Outbox)

Referensi: `lib/actions.ts` (`bookLimit`, `approveDisbursement`, `processOutbox`, `retryOutbox`), `lib/types.ts` (`OutboxMessage`, `LimitRecord`, `Disbursement`), layar `app/(console)/interfaces/page.tsx`, serta microservice `lms/` (`docs/knowledge` ini hanya membahas sisi LOS).

## 1. Mengapa outbox, bukan API call langsung

LOS **tidak** memanggil LMS di dalam Server Action yang sama dengan penyimpanan data. Alasannya:

1. **Konsistensi** — keputusan bisnis dan pesan integrasi harus ada atau tidak ada bersama. Keduanya ditulis dalam satu `mutate()`.
2. **Bisa diulang** — kegagalan jaringan tidak kehilangan instruksi; pesan tetap tersimpan dan dapat dikirim ulang.
3. **Idempotensi** — LMS menerima pesan yang sama lebih dari sekali tanpa mencatat transaksi ganda.
4. **Observabilitas** — antrian dapat diperiksa, di-retry, dan diaudit tanpa membuka log server.

LMS adalah pemilik jadwal angsuran, bunga, amortisasi, dan outstanding. LOS hanya mengirim fakta: limit yang harus dibukukan dan instruksi pencairan.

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

Siklus status: `QUEUED → ACKED`, atau `QUEUED → FAILED` lalu `FAILED → QUEUED` via retry. `ACKED` final.

### Kunci idempotensi

| Kejadian | Kunci | Catatan |
|----------|-------|---------|
| Pembukuan limit baru | `lim-<limitId>-v1` | Versi naik bila limit diperbarui (`LIMIT_UPDATE`) |
| Pencairan | `dis-<disbursementId>` | Satu pencairan hanya boleh punya satu instruksi |

`approveDisbursement` menolak bila kunci `dis-<id>` sudah ada, termasuk bila pesan lama `FAILED`. Untuk mengirim ulang, gunakan retry pesan yang sama — jangan menyetujui ulang.

## 3. Titik pembuatan pesan

### `bookLimit` (OPS/ADMIN), per transaksi

Prasyarat: status `LEGAL_BINDING`/`LIMIT_ESTABLISHED`, perjanjian `SIGNED`/`REGISTERED`, tidak ada CP wajib `OPEN`, belum ada limit `ACTIVE` untuk fasilitas itu, dan bila `subLimitOf` terisi plafon induk harus `ACTIVE`.

Menulis bersamaan: `LimitRecord` (`ACTIVE`, utilised 0), pesan `LIMIT_BOOKING` `QUEUED`, status pengajuan `LIMIT_ESTABLISHED`, audit `LIMIT_BOOK`, notifikasi ke pemilik.

Payload aktual:

```json
{
  "facilityId": "fac_4",
  "facilityName": "BG Pelaksanaan — Jembatan Cisomang",
  "transactionNo": 1,
  "isMain": true,
  "contractType": "BG",
  "financingScheme": "CONVENTIONAL",
  "amount": 45000000000,
  "currency": "IDR",
  "effectiveFrom": "2026-11-28T00:00:00.000Z",
  "expiry": "2028-11-17T00:00:00.000Z",
  "availabilityEndDate": "2028-11-17T00:00:00.000Z",
  "targetDisbursementDate": "2026-12-08T00:00:00.000Z",
  "gracePeriodMonths": 0,
  "borrowerName": "PT Bumi Karya Konstruksi",
  "borrowerRef": "b_bumi",
  "applicationCode": "LA-2026-0004",
  "tenorMonths": 24,
  "rateType": "FIXED",
  "ratePct": 1.25
}
```

Untuk fasilitas floating, payload menambahkan `baseRatePct` dan `marginPct`. LMS membentuk fasilitas dengan `externalRef = LOS:<facilityId>` dan mengembalikan `facilityId` + `lmsFacilityRef`.

### `approveDisbursement` (OPS/CREDIT_HEAD/ADMIN)

Prasyarat: status `CHECKED`, penyetuju bukan pengaju, kunci `dis-<id>` belum ada.

| Peran | Aksi | Status hasil |
|-------|------|--------------|
| Pemilik/RM | `requestDisbursement` | `REQUESTED` |
| OPS | `checkDisbursement` | `CHECKED` |
| OPS/CREDIT_HEAD/ADMIN (selain pengaju) | `approveDisbursement` | `APPROVED` + outbox `QUEUED` |
| OPS/CREDIT_HEAD/ADMIN | `rejectDisbursement` | `REJECTED` |

Payload aktual:

```json
{
  "txnRef": "DIS-2026-0193",
  "limitRef": "FAC-2026-0006",
  "amount": 5000000000,
  "valueDate": "2026-11-30T00:00:00.000Z",
  "beneficiary": "Kementerian PUPR — Satker Jembatan Cisomang",
  "account": "998-01-0004455-2",
  "bank": "Bank Nusa Cab. Bandung",
  "method": "TRANSFER",
  "tenorMonths": 24
}
```

`limitRef` memakai `lmsRef` dari limit bila sudah tersinkron. Bila limit masih memakai referensi simulasi, pengiriman LIVE akan ditolak LMS — gunakan limit yang dibukukan melalui gateway aktif.

## 4. Pemrosesan dan acknowledgment

`processOutbox` (OPS/ADMIN) menerima `QUEUED`/`FAILED`.

### Mode LIVE — `LMS_API_URL` diset

1. `POST <LMS_API_URL>/api/v1/integrations/los/limit-booking` atau `/disbursement`.
2. Header: `content-type: application/json`, `idempotency-key: <kunci>`, dan `x-api-key` bila `LMS_API_KEY` diset. Timeout 15 detik.
3. Respons sukses:
   - limit → `data.lmsFacilityRef` (atau `facilityId`) disimpan ke `LimitRecord.lmsRef`;
   - pencairan → `data.drawdownId` disimpan ke `Disbursement.lmsTxnId`, `data.scheduleUrl` dinormalisasi menjadi URL absolut di `Disbursement.lmsScheduleUrl`.
4. Efek pencairan ACK: status `ACKNOWLEDGED`, `LimitRecord.utilized += amount`, `outstandingPrincipal += amount`, `firstDrawdownDate` diisi value date bila kosong.
5. Audit `LMS_ACK` mencatat referensi.

### Mode simulasi — `LMS_API_URL` kosong

Gateway lokal mengembalikan `LMS-LIM-<6 digit>` / `LMS-TX-<5 digit>`, status `ACKED`, tanpa panggilan jaringan. Berguna untuk demo tanpa dua proses.

### Kegagalan

Respons non-2xx, timeout, atau payload tanpa referensi menandai pesan `FAILED` dengan `lastError`, menandai pencairan `FAILED`, dan menulis audit `LMS_NACK`. Pengiriman ulang lewat `retryOutbox` memakai kunci idempoten yang sama.

**Penting:** utilisasi dan outstanding **hanya** bertambah saat ACK, bukan saat pengajuan atau persetujuan. Perlindungan overdisbursement dihitung di `requestDisbursement` dengan memasukkan nominal `REQUESTED/CHECKED/APPROVED/SENT` sebagai *pending* per `limitId`.

## 5. Kontrak API LMS yang dipakai

| Elemen | Nilai |
|--------|-------|
| Transport | HTTP REST, `LMS_API_URL` |
| Limit booking | `POST /api/v1/integrations/los/limit-booking` |
| Pencairan | `POST /api/v1/integrations/los/disbursement` |
| Idempotensi | header `Idempotency-Key` |
| Autentikasi opsional | header `x-api-key` (`LMS_API_KEY`) |
| ACK limit | `data.facilityId`, `data.lmsFacilityRef`, `data.idempotent` |
| ACK pencairan | `data.drawdownId`, `data.firstDueDate`, `data.totalDue`, `data.scheduleUrl` |
| Jadwal | `GET /api/v1/drawdowns/{id}/schedule` (JSON/CSV) |
| Kegagalan | envelope `{ "error": { "code", "message", "details"? } }` |

Contoh pencairan:

```http
POST /api/v1/integrations/los/disbursement
Idempotency-Key: dis-dis_c0cd7dc3
Content-Type: application/json

{ "txnRef": "DIS-2026-0193", "limitRef": "FAC-2026-0006", "amount": 5000000000,
  "valueDate": "2026-11-30", "beneficiary": "Kementerian PUPR",
  "account": "998-01-0004455-2", "bank": "Bank Nusa Cab. Bandung",
  "method": "TRANSFER", "tenorMonths": 24 }
```

Respons sukses `201`:

```json
{ "data": { "drawdownId": "DD-2026-0007", "firstDueDate": "2026-12-30",
            "totalDue": 51250000000, "scheduleUrl": "/api/v1/drawdowns/DD-2026-0007/schedule" } }
```

## 6. Data demo

| Pesan | Jenis | Status | Catatan |
|-------|-------|--------|---------|
| ob_1 | LIMIT_BOOKING | ACKED | limit `lim_1`, referensi simulasi |
| ob_2 | DISBURSEMENT | ACKED | DIS-2026-0188 |
| ob_3 | DISBURSEMENT | FAILED | DIS-2026-0190 — bahan demo retry |
| ob_4 | DISBURSEMENT | QUEUED | DIS-2026-0192 — bahan demo pengiriman |

Dataset memuat sub-limit `lim_2` (BG Rp 20 M) di bawah fasilitas yang sama, sudah `ACTIVE` dengan referensi sendiri.

Alur LIVE terakhir (28 Nov 2026) membukukan limit `LA-2026-0004` → LMS `FAC-2026-0006`, lalu pencairan `DIS-2026-0193` → LMS `DD-2026-0007` dengan schedule 24 periode; `lmsTxnId` dan `lmsScheduleUrl` tersimpan dan tampil sebagai tautan **jadwal** di tabel pencairan.

## 7. Migrasi ke produksi

1. Ganti `processOutbox` dengan worker yang membaca pesan `QUEUED`/`FAILED` dari tabel outbox; gunakan `SELECT … FOR UPDATE SKIP LOCKED`.
2. Pertahankan pola kunci idempotensi; jangan membangkitkan kunci baru saat retry.
3. Tambahkan `nextAttemptAt` dan backoff; batasi percobaan lalu eskalasi ke OPS.
4. Verifikasi acknowledgment lewat webhook/polling, bukan hanya respons sinkron.
5. Rekonsiliasi harian: instruksi `ACKED` vs drawdown LMS vs mutasi utilisasi.
6. Jangan menghitung bunga/angsuran di LOS; parameter fasilitas dikirim sekali saat pembukuan limit, schedule dan outstanding tetap milik LMS.
