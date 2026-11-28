# LMS Nusantara — Loan Management Service

Microservice terpisah untuk pembiayaan korporasi: kalkulasi schedule angsuran per tranche, lifecycle fasilitas, dan reporting portfolio. Berjalan sebagai Node HTTP server mandiri dengan UI server-rendered dan REST API v1, tanpa framework tambahan.

- **UI**: `http://127.0.0.1:4311/`
- **API**: `http://127.0.0.1:4311/api/v1/health`
- **Kontrak API di UI**: `/api-docs`
- **Data**: file JSON atomik di `lms/data/lms.json` (dibuat dari seed bila belum ada)

## Menjalankan

```bash
npm install
npm run lms:seed     # opsional, menulis ulang data demo
npm run lms:dev      # http://127.0.0.1:4311
```

Untuk pengembangan bersama LOS (dua terminal):

```bash
# terminal 1
npm run dev                    # LOS  :4310

# terminal 2
npm run lms:dev                # LMS :4311

# jalankan LOS dengan gateway LMS aktif
LMS_API_URL=http://127.0.0.1:4311 npm run dev
```

Bila `LMS_API_URL` diset, outbox LOS mengirim `LIMIT_BOOKING` dan `DISBURSEMENT` secara nyata ke LMS dan menyimpan `lmsRef`, `lmsTxnId`, serta `lmsScheduleUrl`. Tanpa variabel itu, LOS memakai acknowledgment simulasi lokal.

## Konfigurasi

| Variabel | Default | Fungsi |
|---|---|---|
| `LMS_PORT` | `4311` | Port HTTP LMS |
| `LMS_DATA_FILE` | `lms/data/lms.json` | Lokasi store JSON |
| `LMS_API_KEY` | kosong | Bila diset, API wajib header `x-api-key` |
| `LMS_TODAY` | tanggal Asia/Jakarta | Override tanggal bisnis (berguna untuk test) |
| `LMS_NO_LISTEN` | kosong | `1` = jangan buka port (dipakai test) |
| `LOS_PUBLIC_URL` | `http://127.0.0.1:4310` | Tautan "Buka LOS" di UI |

## Cakupan engine

- Day count `ACT/360`, `ACT/365`, `30/360` (NASD).
- Amortisasi `ANNUITY`, `EFFECTIVE`, `FLAT`, `BULLET`.
- Frekuensi bunga dan pokok terpisah (`MONTHLY`, `QUARTERLY`, `SEMI_ANNUAL`, `ANNUAL`, `BULLET`).
- Grace `INTEREST_ONLY` dan `FULL_MORATORIUM` dengan opsi kapitalisasi.
- Balloon, first due date override, pembulatan rupiah penuh, periode terakhir menutup pokok.
- Rate fixed atau floating (`baseRatePct + marginPct`).
- Syariah: Murabahah/Ijarah margin tetap; Musyarakah/Mudharabah memerlukan `bankRatioPct` + `projectedProfitPerPeriod`.
- Lifecycle: refloat, restrukturisasi, standstill, write-off penuh/parsial, pembayaran.

## API ringkas

```text
GET  /api/v1/health
GET  /api/v1/facilities
POST /api/v1/facilities
GET  /api/v1/facilities/{id}
POST /api/v1/facilities/{id}/drawdowns
POST /api/v1/simulate
GET  /api/v1/drawdowns
GET  /api/v1/drawdowns/{id}
GET  /api/v1/drawdowns/{id}/schedule        (?format=csv)
POST /api/v1/drawdowns/{id}/payments
POST /api/v1/drawdowns/{id}/refloat
POST /api/v1/drawdowns/{id}/restructure
POST /api/v1/drawdowns/{id}/standstill
POST /api/v1/drawdowns/{id}/write-off
GET  /api/v1/reports/portfolio              (?format=csv)
GET  /api/v1/reports/maturity               (?format=csv)
GET  /api/v1/reports/cashflow               (?format=csv)
GET  /api/v1/reports/due                    (?format=csv)
GET  /api/v1/reports/lifecycle              (?format=csv)
POST /api/v1/integrations/los/limit-booking
POST /api/v1/integrations/los/disbursement
```

Header integrasi: `Idempotency-Key` wajib unik per transaksi logis; `x-api-key` bila `LMS_API_KEY` aktif. Error memakai envelope `{ "error": { "code", "message", "details"? } }`.

## Test

```bash
npm run lms:test
npm run lms:typecheck
```

- `lms/tests/engine.test.ts` — 36 pengujian formula, tanggal, pembulatan, lifecycle.
- `lms/tests/api.test.ts` — 12 pengujian kontrak HTTP, idempotensi, integrasi LOS, report, validasi.

## Dokumentasi

- `docs/01-requirements.md` — kebutuhan fungsional dan non-fungsional.
- `docs/02-konvensi-pembiayaan.md` — konvensi bunga, hari, grace, lifecycle.
- `docs/03-api.md` — kontrak API lengkap.
- `docs/04-test-plan.md` — matriks uji dan status pelaksanaan.

## Batas tanggung jawab

LMS adalah sumber kebenaran schedule, outstanding, dan lifecycle pembiayaan. LOS hanya mengirim fakta fasilitas dan instruksi pencairan; LOS tidak menghitung bunga atau angsuran.
