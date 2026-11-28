import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Server } from "node:http";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lms-api-"));
process.env.LMS_DATA_FILE = path.join(tempDir, "lms.json");
process.env.LMS_NO_LISTEN = "1";
process.env.LMS_TODAY = "2026-11-28";

let server: Server;
let base = "";

before(async () => {
  const { createServer } = await import("../src/server");
  server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Server test tidak memiliki port.");
  base = `http://127.0.0.1:${address.port}`;
});

interface ApiResult {
  status: number;
  data: any;
  text: string;
  headers: Headers;
}

async function call(method: string, route: string, body?: unknown, headers: Record<string, string> = {}): Promise<ApiResult> {
  const res = await fetch(`${base}${route}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = undefined;
  try {
    data = JSON.parse(text);
  } catch {
    data = undefined;
  }
  return { status: res.status, data, text, headers: res.headers };
}

const post = (route: string, body: unknown, headers?: Record<string, string>) => call("POST", route, body, headers);
const get = (route: string) => call("GET", route);

const facilityPayload = {
  externalRef: "TEST:FAC-001",
  borrowerName: "PT Uji Kontrak API",
  borrowerRef: "b_uji",
  applicationCode: "LA-TEST-001",
  contractType: "KI",
  akadType: "KONVENSIONAL",
  limitAmount: 100_000_000_000,
  effectiveFrom: "2026-12-01",
  availabilityEndDate: "2027-12-31",
  rate: { type: "FLOATING", baseRatePct: 8, marginPct: 2 },
  defaultSchedule: {
    dayCountBasis: "ACT_360",
    interestFrequency: "MONTHLY",
    principalFrequency: "MONTHLY",
    amortization: "EFFECTIVE",
    tenorMonths: 12,
    graceMonths: 0,
    graceMode: "INTEREST_ONLY",
    capitalizeGraceInterest: false,
    balloonPct: 0,
  },
};

let facilityId = "";
let drawdownId = "";

test("TC-29 health dan HTML shell", async () => {
  const health = await get("/api/v1/health");
  assert.equal(health.status, 200);
  assert.equal(health.data.data.status, "ok");
  assert.equal(health.data.data.service, "lms-nusantara");

  const home = await fetch(`${base}/`);
  const html = await home.text();
  assert.equal(home.status, 200);
  assert.match(html, /LMS Nusantara/);
  assert.match(html, /Profil maturity/);

  const css = await fetch(`${base}/assets/app.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get("content-type") ?? "", /text\/css/);

  const missing = await fetch(`${base}/tidak-ada`);
  assert.equal(missing.status, 404);
});

test("TC-30 fasilitas creation, idempotency, dan list", async () => {
  const created = await post("/api/v1/facilities", facilityPayload);
  assert.equal(created.status, 201);
  facilityId = created.data.data.id;
  assert.match(facilityId, /^FAC-/);
  assert.equal(created.data.data.utilized, 0);

  const retry = await post("/api/v1/facilities", facilityPayload);
  assert.equal(retry.status, 200);
  assert.equal(retry.data.meta.idempotent, true);
  assert.equal(retry.data.data.id, facilityId);

  const list = await get("/api/v1/facilities");
  assert.equal(list.status, 200);
  assert.equal(list.data.data.length, 1);
  assert.equal(list.data.data[0].borrowerName, facilityPayload.borrowerName);

  const detail = await get(`/api/v1/facilities/${facilityId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.data.limitAmount, 100_000_000_000);
  assert.equal(detail.data.data.drawdowns.length, 0);
});

test("TC-31 drawdown membuat schedule dan mengunci plafon", async () => {
  const created = await post(`/api/v1/facilities/${facilityId}/drawdowns`, {
    externalRef: "TEST:DD-001",
    reference: "TRX-TEST-001",
    amount: 30_000_000_000,
    valueDate: "2027-01-01",
    tenorMonths: 12,
    fees: { provisionFee: 100_000_000, adminFee: 5_000_000, insuranceFee: 0 },
  });
  assert.equal(created.status, 201);
  drawdownId = created.data.data.id;
  const schedule = created.data.data.schedule;
  assert.equal(schedule.length, 12);
  assert.equal(schedule[0].dueDate, "2027-02-01");
  assert.equal(schedule[11].closingPrincipal, 0);
  assert.equal(created.data.data.rate.type, "FLOATING");

  const facility = await get(`/api/v1/facilities/${facilityId}`);
  assert.equal(facility.data.data.utilized, 30_000_000_000);
  assert.equal(facility.data.data.available, 70_000_000_000);

  const over = await post(`/api/v1/facilities/${facilityId}/drawdowns`, {
    amount: 80_000_000_000,
    valueDate: "2027-01-01",
  });
  assert.equal(over.status, 422);
  assert.equal(over.data.error.code, "UNPROCESSABLE");

  const scheduleJson = await get(`/api/v1/drawdowns/${drawdownId}/schedule`);
  assert.equal(scheduleJson.status, 200);
  assert.equal(scheduleJson.data.data.schedule.length, 12);

  const csv = await get(`/api/v1/drawdowns/${drawdownId}/schedule?format=csv`);
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-type") ?? "", /text\/csv/);
  assert.match(csv.text, /Periode,Mulai,Jatuh tempo/);
});

test("TC-32 simulasi engine tanpa menyimpan data", async () => {
  const sim = await post("/api/v1/simulate", {
    amount: 12_000_000_000,
    valueDate: "2027-01-15",
    rate: { type: "FIXED", fixedRatePct: 10.5 },
    akadType: "KONVENSIONAL",
    scheduleConfig: {
      dayCountBasis: "ACT_360",
      interestFrequency: "MONTHLY",
      principalFrequency: "MONTHLY",
      amortization: "ANNUITY",
      tenorMonths: 12,
      graceMonths: 0,
      graceMode: "INTEREST_ONLY",
      capitalizeGraceInterest: false,
      balloonPct: 0,
    },
  });
  assert.equal(sim.status, 200);
  assert.equal(sim.data.data.schedule.length, 12);
  assert.ok(sim.data.data.summary.totalInterest > 0);
  assert.equal(sim.data.data.schedule[11].closingPrincipal, 0);

  const count = await get("/api/v1/drawdowns");
  assert.equal(count.data.data.length, 1);
});

test("TC-33 pembayaran dan konflik periode lunas", async () => {
  const before = await get(`/api/v1/drawdowns/${drawdownId}`);
  const period1 = before.data.data.schedule[0];
  const paid = await post(`/api/v1/drawdowns/${drawdownId}/payments`, {
    periodNo: period1.periodNo,
    valueDate: "2027-02-01",
    amount: period1.totalDue,
  });
  assert.equal(paid.status, 201);
  assert.equal(paid.data.data.schedule[0].status, "PAID");
  assert.equal(paid.data.meta.payment.amount, period1.totalDue);

  const duplicate = await post(`/api/v1/drawdowns/${drawdownId}/payments`, {
    periodNo: period1.periodNo,
    valueDate: "2027-02-02",
    amount: 1,
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.error.code, "CONFLICT");

  const partial = await post(`/api/v1/drawdowns/${drawdownId}/payments`, {
    periodNo: 2,
    valueDate: "2027-02-10",
    amount: 1_000_000,
  });
  assert.equal(partial.status, 201);
  assert.equal(partial.data.data.schedule[1].status, "PARTIAL");
});

test("TC-34 refloating", async () => {
  const res = await post(`/api/v1/drawdowns/${drawdownId}/refloat`, {
    effectiveDate: "2027-01-02",
    baseRatePct: 9,
    marginPct: 2.5,
    reason: "Penyesuaian base rate pengujian",
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.data.refloatCount, 1);
  assert.equal(res.data.data.rate.baseRatePct, 9);
  assert.equal(res.data.data.status, "ACTIVE");
  assert.ok(res.data.data.rateChanges.length === 1);
  const event = res.data.data.events.find((x: any) => x.type === "REFLOAT");
  assert.ok(event);
});

test("TC-35 restrukturisasi", async () => {
  const created = await post(`/api/v1/facilities/${facilityId}/drawdowns`, {
    reference: "TRX-TEST-RS",
    amount: 10_000_000_000,
    valueDate: "2027-01-01",
    tenorMonths: 12,
  });
  assert.equal(created.status, 201);
  const id = created.data.data.id;
  const res = await post(`/api/v1/drawdowns/${id}/restructure`, {
    effectiveDate: "2027-01-01",
    newTenorMonths: 18,
    newRate: { type: "FIXED", fixedRatePct: 9.5 },
    graceMonths: 0,
    graceMode: "INTEREST_ONLY",
    amortization: "ANNUITY",
    interestFrequency: "MONTHLY",
    principalFrequency: "MONTHLY",
    reason: "Restrukturisasi pengujian",
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.data.restructuredCount, 1);
  assert.equal(res.data.data.scheduleConfig.tenorMonths, 18);
  assert.equal(res.data.data.rate.fixedRatePct, 9.5);
  assert.equal(res.data.data.schedule.length, 18);
});

test("TC-36 standstill dengan kapitalisasi", async () => {
  const created = await post(`/api/v1/facilities/${facilityId}/drawdowns`, {
    reference: "TRX-TEST-SS",
    amount: 10_000_000_000,
    valueDate: "2027-01-01",
    tenorMonths: 12,
  });
  const id = created.data.data.id;
  const res = await post(`/api/v1/drawdowns/${id}/standstill`, {
    effectiveDate: "2027-01-01",
    months: 3,
    capitalizeInterest: true,
    reason: "Standstill pengujian",
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.data.status, "STANDSTILL");
  assert.equal(res.data.data.standstillUntil, "2027-04-01");
  assert.ok(res.data.data.capitalizedAmount > 0);
  assert.equal(res.data.data.events.at(-1).type, "STANDSTILL");
});

test("TC-37 write-off penuh", async () => {
  const created = await post(`/api/v1/facilities/${facilityId}/drawdowns`, {
    reference: "TRX-TEST-WO",
    amount: 5_000_000_000,
    valueDate: "2027-01-01",
    tenorMonths: 12,
  });
  const id = created.data.data.id;
  const res = await post(`/api/v1/drawdowns/${id}/write-off`, {
    effectiveDate: "2027-01-05",
    reason: "Write-off pengujian",
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.data.status, "WRITTEN_OFF");
  assert.equal(res.data.data.summary.outstanding, 0);
  assert.ok(res.data.data.schedule.some((r: any) => r.status === "CANCELLED"));
});

test("TC-38 seluruh report dan CSV", async () => {
  const portfolio = await get("/api/v1/reports/portfolio");
  assert.equal(portfolio.status, 200);
  assert.ok(portfolio.data.data.length >= 1);
  assert.equal(portfolio.data.asOf, "2026-11-28");

  const maturity = await get("/api/v1/reports/maturity");
  assert.equal(maturity.data.data.buckets.length, 5);

  const cashflow = await get("/api/v1/reports/cashflow?months=6");
  assert.equal(cashflow.data.data.months.length, 6);

  const due = await get("/api/v1/reports/due?days=60");
  assert.equal(due.status, 200);
  assert.ok(Array.isArray(due.data.data));

  const lifecycle = await get("/api/v1/reports/lifecycle");
  const types = lifecycle.data.data.map((x: any) => x.type);
  for (const type of ["REFLOAT", "RESTRUCTURE", "STANDSTILL", "WRITE_OFF"]) {
    assert.ok(types.includes(type), `lifecycle harus memuat ${type}`);
  }

  for (const name of ["portfolio", "maturity", "cashflow", "due", "lifecycle"]) {
    const csv = await get(`/api/v1/reports/${name}?format=csv`);
    assert.equal(csv.status, 200, name);
    assert.match(csv.headers.get("content-type") ?? "", /text\/csv/);
    assert.ok(csv.text.length > 20);
  }
});

test("TC-39 integrasi limit booking dan disbursement LOS idempoten", async () => {
  const payload = {
    facilityId: "fac_los_uji",
    facilityName: "KI Integrasi LOS",
    borrowerName: "PT Integrasi LOS",
    applicationCode: "LA-LOS-001",
    contractType: "KI",
    akadType: "KONVENSIONAL",
    amount: 80_000_000_000,
    effectiveFrom: "2027-01-01",
    availabilityEndDate: "2028-12-31",
    tenorMonths: 18,
    gracePeriodMonths: 0,
    rateType: "FIXED",
    ratePct: 11,
  };
  const booking = await post("/api/v1/integrations/los/limit-booking", payload);
  assert.equal(booking.status, 201);
  assert.match(booking.data.data.lmsFacilityRef, /^FAC-/);
  assert.equal(booking.data.data.idempotent, false);

  const bookingRetry = await post("/api/v1/integrations/los/limit-booking", payload);
  assert.equal(bookingRetry.status, 200);
  assert.equal(bookingRetry.data.data.idempotent, true);
  assert.equal(bookingRetry.data.data.lmsFacilityRef, booking.data.data.lmsFacilityRef);

  const disbursement = await post("/api/v1/integrations/los/disbursement", {
    txnRef: "DIS-LOS-001",
    limitRef: booking.data.data.lmsFacilityRef,
    amount: 20_000_000_000,
    valueDate: "2027-02-01",
    beneficiary: "PT Vendor Konstruksi",
    tenorMonths: 18,
  });
  assert.equal(disbursement.status, 201);
  assert.match(disbursement.data.data.drawdownId, /^DD-/);
  assert.equal(disbursement.data.data.totalDue > 20_000_000_000, true);

  const retry = await post("/api/v1/integrations/los/disbursement", {
    txnRef: "DIS-LOS-001",
    limitRef: booking.data.data.lmsFacilityRef,
    amount: 20_000_000_000,
    valueDate: "2027-02-01",
  });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.data.idempotent, true);
  assert.equal(retry.data.data.drawdownId, disbursement.data.data.drawdownId);

  const schedule = await fetch(`${base}${disbursement.data.data.scheduleUrl}`);
  assert.equal(schedule.status, 200);
  const scheduleJson = await schedule.json();
  assert.equal(scheduleJson.data.schedule.length, 18);

  const unknown = await post("/api/v1/integrations/los/disbursement", {
    txnRef: "DIS-LOS-UNKNOWN",
    limitRef: "FAC-TIDAK-ADA",
    amount: 1_000_000,
    valueDate: "2027-02-01",
  });
  assert.equal(unknown.status, 404);
  assert.equal(unknown.data.error.code, "NOT_FOUND");
});

test("TC-40 validasi, 404, dan halaman detail HTML", async () => {
  const invalid = await post("/api/v1/facilities", {
    borrowerName: "",
    limitAmount: -1,
    effectiveFrom: "2027-01-01",
    availabilityEndDate: "2028-01-01",
    rateType: "FIXED",
    ratePct: 10,
  });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.error.code, "VALIDATION_ERROR");

  const missingDrawdown = await get("/api/v1/drawdowns/DD-TIDAK-ADA");
  assert.equal(missingDrawdown.status, 404);

  const page = await fetch(`${base}/drawdowns/${drawdownId}`);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.match(html, /Schedule angsuran/);
  assert.match(html, /Aksi lifecycle/);

  const reports = await fetch(`${base}/reports?days=60`);
  assert.equal(reports.status, 200);
  assert.match(await reports.text(), /Daftar jatuh tempo/);
});

after(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  fs.rmSync(tempDir, { recursive: true, force: true });
});
