---
title: LMS Nusantara — API Contract
subtitle: REST API v1 fasilitas, tranche, lifecycle, report, integrasi LOS
doc_id: LMS-API-001
version: 1.0
date: 28 November 2026
classification: Internal — Lingkungan Demonstrasi
---

# 1. Prinsip

- JSON UTF-8; tanggal `YYYY-MM-DD`; timestamp ISO-8601.
- Nominal integer rupiah; rate persen per annum (contoh `10.5`).
- Respons sukses: `{ "data": ..., "meta"?: ... }`.
- Respons gagal: `{ "error": { "code": "...", "message": "...", "details"?: ... } }`.
- Idempotency: header `Idempotency-Key` atau field `externalRef`. Retry dengan kunci sama mengembalikan record yang sudah ada (`meta.idempotent=true`).
- Autentikasi opsional: bila env `LMS_API_KEY` diset, sertakan header `x-api-key`.
- CORS terbuka untuk demo; produksi harus dibatasi.

# 2. Health

`GET /api/v1/health`

```json
{ "data": { "status": "ok", "service": "lms-nusantara", "version": "1.0.0", "time": "2026-11-28T09:00:00.000Z" } }
```

# 3. Fasilitas

## POST /api/v1/facilities

```json
{
  "externalRef": "LOS:fac_001",
  "borrowerName": "PT Nusantara Infrastruktur Tbk",
  "borrowerRef": "b_nusantara",
  "contractType": "KI",
  "akadType": "KONVENSIONAL",
  "limitAmount": 500000000000,
  "effectiveFrom": "2026-01-01",
  "availabilityEndDate": "2027-12-31",
  "rate": { "type": "FLOATING", "baseRatePct": 8.25, "marginPct": 2.25 },
  "defaultSchedule": {
    "dayCountBasis": "ACT_360",
    "interestFrequency": "MONTHLY",
    "principalFrequency": "QUARTERLY",
    "amortization": "EFFECTIVE",
    "tenorMonths": 24,
    "graceMonths": 3,
    "graceMode": "INTEREST_ONLY",
    "capitalizeGraceInterest": false,
    "balloonPct": 0
  }
}
```

Respons `201`:

```json
{
  "data": {
    "id": "FAC-2026-0001",
    "externalRef": "LOS:fac_001",
    "borrowerName": "PT Nusantara Infrastruktur Tbk",
    "limitAmount": 500000000000,
    "utilized": 0,
    "available": 500000000000,
    "status": "ACTIVE"
  }
}
```

Bila `externalRef` sudah ada, respons `200` dengan `meta.idempotent=true`.

## GET /api/v1/facilities

Mengembalikan daftar fasilitas beserta utilisasi, outstanding, dan jumlah drawdown.

## GET /api/v1/facilities/:id

Mengembalikan detail fasilitas dan ringkasan drawdown:

```json
{
  "data": {
    "id": "FAC-2026-0001",
    "limitAmount": 500000000000,
    "utilized": 180000000000,
    "outstandingPrincipal": 171500000000,
    "drawdowns": [
      { "id": "DD-2026-0001", "reference": "TRX-001", "amount": 120000000000, "outstandingPrincipal": 111500000000, "status": "ACTIVE" }
    ]
  }
}
```

# 4. Simulasi

## POST /api/v1/simulate

Menghitung schedule tanpa menyimpan data.

```json
{
  "amount": 120000000000,
  "valueDate": "2026-02-15",
  "rate": { "type": "FLOATING", "baseRatePct": 8.25, "marginPct": 2.25 },
  "scheduleConfig": {
    "dayCountBasis": "ACT_360",
    "interestFrequency": "MONTHLY",
    "principalFrequency": "QUARTERLY",
    "amortization": "EFFECTIVE",
    "tenorMonths": 24,
    "graceMonths": 3,
    "graceMode": "INTEREST_ONLY",
    "capitalizeGraceInterest": false,
    "balloonPct": 0
  }
}
```

Respons:

```json
{
  "data": {
    "summary": {
      "principal": 120000000000,
      "totalInterest": 18750000000,
      "totalDue": 138750000000,
      "periods": 24,
      "firstDueDate": "2026-03-15",
      "lastDueDate": "2028-02-15",
      "effectiveRatePct": 10.5
    },
    "schedule": [
      {
        "periodNo": 1,
        "startDate": "2026-02-15",
        "dueDate": "2026-03-15",
        "days": 28,
        "openingPrincipal": 120000000000,
        "principalDue": 0,
        "interestDue": 980000000,
        "feeDue": 0,
        "totalDue": 980000000,
        "closingPrincipal": 120000000000,
        "effectiveRatePct": 10.5,
        "status": "PENDING",
        "note": "Grace pokok — bunga tetap dibayar"
      }
    ]
  }
}
```

# 5. Drawdown

## POST /api/v1/facilities/:id/drawdowns

```json
{
  "externalRef": "LOS:DIS-2026-0001",
  "reference": "TRX-003",
  "amount": 60000000000,
  "valueDate": "2026-06-30",
  "tenorMonths": 12,
  "scheduleConfig": { "amortization": "BULLET", "principalFrequency": "BULLET" },
  "rate": { "type": "FIXED", "fixedRatePct": 10.75 },
  "fees": { "provisionFee": 300000000, "adminFee": 5000000, "insuranceFee": 0 }
}
```

`scheduleConfig` dan `rate` bersifat override parsial terhadap default fasilitas. `tenorMonths` juga override.

Respons `201` berisi drawdown lengkap dengan `schedule`.

Aturan validasi:

- `amount > 0` dan `amount <= sisa plafon`.
- `valueDate` di dalam availability period (kecuali bypass admin, tidak tersedia di UI v1).
- `interestFrequency` harus membagi `tenorMonths`.
- Annuity mensyaratkan `interestFrequency == principalFrequency`.
- `graceMonths < tenorMonths`.
- `balloonPct` 0–100.
- Full moratorium dengan kapitalisasi tidak boleh membuat pokok melebihi plafon (diperiksa saat schedule).

## GET /api/v1/drawdowns/:id

Mengembalikan drawdown, facility ringkas, schedule, event, payment, dan summary:

```json
{
  "data": {
    "id": "DD-2026-0001",
    "reference": "TRX-001",
    "status": "ACTIVE",
    "originalPrincipal": 120000000000,
    "outstandingPrincipal": 111500000000,
    "writtenOffPrincipal": 0,
    "schedule": [],
    "events": [],
    "payments": []
  }
}
```

## GET /api/v1/drawdowns/:id/schedule?format=csv

Mengembalikan CSV schedule; tanpa `format=csv` mengembalikan JSON.

# 6. Pembayaran

## POST /api/v1/drawdowns/:id/payments

```json
{ "periodNo": 4, "valueDate": "2026-06-15", "amount": 5000000000 }
```

- `amount` opsional; default = sisa tagihan periode.
- Alokasi: bunga tertunggak lebih dulu, lalu pokok.
- Respons memuat payment, status periode, outstanding terbaru.
- Periode `CANCELLED`/`PAID` → `409`.

# 7. Lifecycle

## POST /api/v1/drawdowns/:id/refloat

```json
{
  "effectiveDate": "2027-03-15",
  "baseRatePct": 8.75,
  "marginPct": 2.5,
  "reason": "Penyesuaian base rate periode Q2 2027"
}
```

Baris dengan `dueDate < effectiveDate` dan seluruh baris `PAID` tidak berubah. Schedule sisa dibentuk ulang dengan rate baru; `refloatCount` bertambah; event `REFLOAT` tercatat.

## POST /api/v1/drawdowns/:id/restructure

```json
{
  "effectiveDate": "2027-01-15",
  "newTenorMonths": 18,
  "newRate": { "type": "FIXED", "fixedRatePct": 9.75 },
  "graceMonths": 3,
  "graceMode": "INTEREST_ONLY",
  "amortization": "EFFECTIVE",
  "interestFrequency": "MONTHLY",
  "principalFrequency": "QUARTERLY",
  "reason": "Restrukturisasi COVID-19"
}
```

Outstanding per effective date menjadi pokok schedule baru. Baris future lama menjadi `CANCELLED`; histori tetap. `newRate`, `graceMonths`, `amortization`, dan frekuensi opsional; default memakai nilai berjalan.

## POST /api/v1/drawdowns/:id/standstill

```json
{ "effectiveDate": "2027-04-15", "months": 6, "capitalizeInterest": true, "reason": "Standstill agreement" }
```

Tidak ada tagihan di dalam periode standstill. Maturity bergeser 6 bulan. Bila `capitalizeInterest=true`, bunga standstill masuk pokok; bila false, ditagihkan pada baris pertama setelah standstill.

## POST /api/v1/drawdowns/:id/write-off

```json
{ "effectiveDate": "2027-10-15", "amount": 12500000000, "reason": "Write-off sesuai keputusan komite" }
```

`amount` opsional; default seluruh outstanding. Status menjadi `WRITTEN_OFF` bila outstanding menjadi 0, atau tetap aktif dengan outstanding berkurang bila parsial.

# 8. Report

| Endpoint | Isi |
|---|---|
| `GET /api/v1/reports/portfolio` | Fasilitas, plafon, utilisasi, outstanding, status, jumlah tranche. |
| `GET /api/v1/reports/maturity` | Bucket 0–30, 31–90, 91–180, 181–365, >365 hari. |
| `GET /api/v1/reports/cashflow?months=12` | Proyeksi principal + interest + fee per bulan. |
| `GET /api/v1/reports/due?days=30` | Tagihan jatuh tempo dalam N hari, termasuk overdue. |
| `GET /api/v1/reports/lifecycle` | Register refloat/restructure/standstill/write-off. |

Semua endpoint report menerima `?format=csv` untuk unduhan CSV.

# 9. Integrasi LOS

## POST /api/v1/integrations/los/limit-booking

Payload dari outbox LOS:

```json
{
  "facilityId": "fac_001",
  "facilityName": "KI Nusantara Infrastruktur",
  "borrowerName": "PT Nusantara Infrastruktur Tbk",
  "applicationCode": "LA-2026-0001",
  "transactionNo": 1,
  "isMain": true,
  "contractType": "KI",
  "financingScheme": "CONVENTIONAL",
  "akadType": "KONVENSIONAL",
  "amount": 500000000000,
  "currency": "IDR",
  "effectiveFrom": "2026-01-01",
  "expiry": "2027-12-31",
  "availabilityEndDate": "2027-12-31",
  "drawdownStartDate": "2026-01-15",
  "targetDisbursementDate": "2026-03-31",
  "gracePeriodMonths": 3,
  "tenorMonths": 24,
  "rateType": "FLOATING",
  "ratePct": 10.5,
  "baseRatePct": 8.25,
  "marginPct": 2.25
}
```

Respons:

```json
{
  "data": {
    "facilityId": "FAC-2026-0001",
    "lmsFacilityRef": "FAC-2026-0001",
    "status": "ACTIVE",
    "idempotent": false
  }
}
```

LMS memakai `externalRef = "LOS:" + facilityId` (atau `externalRef` eksplisit). Bila `rateType=FLOATING` dan `baseRatePct`/`marginPct` tidak dikirim, effective rate LOS dipetakan ke `baseRatePct` dan margin 0.

## POST /api/v1/integrations/los/disbursement

```json
{
  "txnRef": "DIS-2026-0001",
  "limitRef": "FAC-2026-0001",
  "amount": 120000000000,
  "valueDate": "2026-02-15",
  "beneficiary": "PT Kontraktor Mitra",
  "account": "1230004567890",
  "bank": "Bank Mandiri",
  "method": "TRANSFER",
  "tenorMonths": 24
}
```

Respons:

```json
{
  "data": {
    "drawdownId": "DD-2026-0001",
    "reference": "DIS-2026-0001",
    "facilityId": "FAC-2026-0001",
    "outstandingPrincipal": 120000000000,
    "firstDueDate": "2026-03-15",
    "lastDueDate": "2028-02-15",
    "totalDue": 138750000000,
    "scheduleUrl": "/api/v1/drawdowns/DD-2026-0001/schedule"
  }
}
```

Idempotency: `txnRef` unik per drawdown. Retry mengembalikan drawdown yang sama.

# 10. Error code

| HTTP | Code | Contoh |
|---:|---|---|
| 400 | `VALIDATION_ERROR` | field wajib kosong, nominal negatif |
| 401 | `UNAUTHORIZED` | API key salah |
| 404 | `NOT_FOUND` | fasilitas/drawdown tidak ada |
| 409 | `CONFLICT` | periode sudah dibayar, duplikasi aksi |
| 422 | `UNPROCESSABLE` | musyarakah tanpa proyeksi laba, tenor tidak valid |
| 500 | `INTERNAL_ERROR` | kegagalan tak terduga |

# 11. Alur integrasi

```mermaid
sequenceDiagram
  participant LOS
  participant LMS
  LOS->>LMS: POST /integrations/los/limit-booking
  LMS-->>LOS: facilityId + lmsFacilityRef
  LOS->>LMS: POST /integrations/los/disbursement
  LMS->>LMS: buat tranche + schedule
  LMS-->>LOS: drawdownId + scheduleUrl + totalDue
  LOS->>LMS: GET /drawdowns/:id/schedule
  LMS-->>LOS: baris jadwal
```

LOS menyimpan `lmsFacilityRef` pada limit dan `drawdownId` pada disbursement, lalu meng-ACK outbox. Bila LMS tidak tersedia, outbox tetap `FAILED` dan dapat di-retry tanpa menggandakan data.
