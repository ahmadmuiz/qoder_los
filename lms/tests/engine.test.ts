import test from "node:test";
import assert from "node:assert/strict";
import type { Drawdown, RateConfig, ScheduleConfig } from "../src/types";
import { addMonths, dayCount, daysBetween, frequencyMonths } from "../src/engine/date";
import { buildSchedule, effectiveRatePct } from "../src/engine/schedule";
import { outstandingOf, postPayment, refloat, restructure, standstill, writeOff } from "../src/engine/lifecycle";
import { LmsError } from "../src/errors";

const P = 120_000_000;
const baseRate: RateConfig = { type: "FIXED", baseRatePct: 0, marginPct: 0, fixedRatePct: 10.5 };

function config(overrides: Partial<ScheduleConfig> = {}): ScheduleConfig {
  return {
    dayCountBasis: "ACT_360",
    interestFrequency: "MONTHLY",
    principalFrequency: "MONTHLY",
    amortization: "EFFECTIVE",
    tenorMonths: 12,
    graceMonths: 0,
    graceMode: "INTEREST_ONLY",
    capitalizeGraceInterest: false,
    balloonPct: 0,
    ...overrides,
  };
}

function fixture(overrides: Partial<Drawdown> = {}, scheduleOverrides: Partial<ScheduleConfig> = {}): Drawdown {
  const cfg = config(scheduleOverrides);
  const result = buildSchedule({
    principal: P,
    valueDate: "2026-01-15",
    rate: baseRate,
    config: cfg,
    akadType: "KONVENSIONAL",
  });
  const now = new Date().toISOString();
  return {
    id: "DD-TEST-0001",
    facilityId: "FAC-TEST",
    externalRef: "test",
    reference: "TRX-TEST",
    akadType: "KONVENSIONAL",
    amount: P,
    valueDate: "2026-01-15",
    fees: { provisionFee: 0, adminFee: 0, insuranceFee: 0 },
    rate: baseRate,
    scheduleConfig: cfg,
    originalPrincipal: P,
    capitalizedAmount: result.summary.capitalizedInterest,
    writtenOffPrincipal: 0,
    outstandingPrincipal: P + result.summary.capitalizedInterest,
    status: "ACTIVE",
    schedule: result.rows,
    rateChanges: [],
    refloatCount: 0,
    restructuredCount: 0,
    payments: [],
    events: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

test("ACT/360 menghitung bunga aktual", () => {
  const r = buildSchedule({ principal: P, valueDate: "2026-01-01", rate: baseRate, config: config({ firstDueDate: "2026-02-01" }) });
  assert.equal(r.rows[0].days, 31);
  assert.equal(r.rows[0].interestDue, 1_085_000);
});

test("ACT/365 memakai denominator 365", () => {
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-01",
    rate: baseRate,
    config: config({ dayCountBasis: "ACT_365", firstDueDate: "2026-02-01" }),
  });
  assert.equal(r.rows[0].interestDue, 1_070_137);
});

test("30/360 menormalkan bulan 30 hari", () => {
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-01",
    rate: baseRate,
    config: config({ dayCountBasis: "THIRTY_360", firstDueDate: "2026-01-31" }),
  });
  assert.equal(r.rows[0].days, 30);
  assert.equal(r.rows[0].interestDue, 1_050_000);
});

test("annuity menutup pokok dan membentuk 12 angsuran", () => {
  const r = buildSchedule({ principal: P, valueDate: "2026-01-15", rate: baseRate, config: config({ amortization: "ANNUITY" }) });
  assert.equal(r.rows.length, 12);
  assert.equal(r.rows.reduce((s, x) => s + x.principalDue, 0), P);
  assert.equal(r.rows[r.rows.length - 1].closingPrincipal, 0);
  assert.ok(r.summary.totalInterest > 6_900_000 && r.summary.totalInterest < 7_100_000);
});

test("effective dengan pokok kuartalan hanya melunasi pokok tiap 3 bulan", () => {
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-15",
    rate: baseRate,
    config: config({ principalFrequency: "QUARTERLY" }),
  });
  assert.equal(r.rows.length, 12);
  assert.equal(r.rows[0].principalDue, 0);
  assert.equal(r.rows[1].principalDue, 0);
  assert.ok(r.rows[2].principalDue > 0);
  assert.equal(r.rows[4].principalDue, 0);
  assert.ok(r.rows[5].principalDue > 0);
  assert.equal(r.rows.reduce((s, x) => s + x.principalDue, 0), P);
});

test("flat memakai pokok awal, effective memakai sisa pokok", () => {
  const flat = buildSchedule({ principal: P, valueDate: "2026-01-15", rate: baseRate, config: config({ amortization: "FLAT" }) });
  const eff = buildSchedule({ principal: P, valueDate: "2026-01-15", rate: baseRate, config: config({ amortization: "EFFECTIVE" }) });
  assert.equal(flat.rows[0].interestDue, eff.rows[0].interestDue);
  assert.ok(flat.rows[1].interestDue > eff.rows[1].interestDue);
  assert.equal(flat.rows.reduce((s, x) => s + x.principalDue, 0), P);
});

test("bullet melunasi pokok di maturity", () => {
  const r = buildSchedule({ principal: P, valueDate: "2026-01-15", rate: baseRate, config: config({ amortization: "BULLET", principalFrequency: "BULLET" }) });
  assert.equal(r.rows.slice(0, -1).reduce((s, x) => s + x.principalDue, 0), 0);
  assert.equal(r.rows[r.rows.length - 1].principalDue, P);
  assert.equal(r.rows[r.rows.length - 1].closingPrincipal, 0);
});

test("balloon menahan porsi pokok sampai akhir", () => {
  const r = buildSchedule({ principal: P, valueDate: "2026-01-15", rate: baseRate, config: config({ balloonPct: 20 }) });
  assert.ok(r.rows[r.rows.length - 1].principalDue >= 24_000_000);
  assert.equal(r.rows.reduce((s, x) => s + x.principalDue, 0), P);
  assert.equal(r.rows[r.rows.length - 1].closingPrincipal, 0);
});

test("grace pokok menunda principal tetapi bunga tetap dibayar", () => {
  const r = buildSchedule({ principal: P, valueDate: "2026-01-15", rate: baseRate, config: config({ graceMonths: 3 }) });
  assert.equal(r.rows.slice(0, 3).reduce((s, x) => s + x.principalDue, 0), 0);
  assert.ok(r.rows[3].principalDue > 0);
  assert.ok(r.rows[0].interestDue > 0);
  assert.equal(r.rows.reduce((s, x) => s + x.principalDue, 0), P);
});

test("full moratorium mengapitalisasi bunga", () => {
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-15",
    rate: baseRate,
    config: config({ graceMonths: 3, graceMode: "FULL_MORATORIUM", capitalizeGraceInterest: true }),
  });
  assert.equal(r.rows.slice(0, 3).reduce((s, x) => s + x.totalDue, 0), 0);
  assert.ok(r.summary.capitalizedInterest > 0);
  assert.ok(r.rows[3].openingPrincipal > P);
  assert.equal(r.rows.reduce((s, x) => s + x.principalDue, 0), P + r.summary.capitalizedInterest);
});

test("full moratorium tanpa kapitalisasi menagih bunga di periode pertama setelah grace", () => {
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-15",
    rate: baseRate,
    config: config({ graceMonths: 3, graceMode: "FULL_MORATORIUM", capitalizeGraceInterest: false }),
  });
  assert.equal(r.rows[0].interestDue, 0);
  assert.ok(r.rows[3].interestDue > 3_000_000);
  assert.equal(r.rows[3].openingPrincipal, P);
});

test("floating rate menjumlahkan base dan margin", () => {
  assert.equal(effectiveRatePct({ type: "FLOATING", baseRatePct: 8.25, marginPct: 2.25, fixedRatePct: 0 }), 10.5);
});

test("refloat mengubah sisa schedule tanpa mengubah baris lunas", () => {
  let d = fixture();
  d = postPayment(d, { periodNo: 1, valueDate: "2026-02-15", actor: "test" });
  d = postPayment(d, { periodNo: 2, valueDate: "2026-03-15", actor: "test" });
  d = postPayment(d, { periodNo: 3, valueDate: "2026-04-15", actor: "test" });
  const oldFirst = structuredClone(d.schedule[0]);
  d = refloat(d, { effectiveDate: "2026-05-15", baseRatePct: 9, marginPct: 2.25, reason: "Uji refloat", actor: "test" });
  assert.equal(d.rateChanges.length, 1);
  assert.equal(d.refloatCount, 1);
  assert.equal(d.schedule[0].dueDate, oldFirst.dueDate);
  assert.equal(d.schedule[0].principalDue, oldFirst.principalDue);
  assert.ok(d.schedule.filter((r) => r.dueDate >= "2026-05-15").every((r) => r.effectiveRatePct === 11.25));
  assert.equal(d.events.at(-1)?.type, "REFLOAT");
});

test("restrukturisasi memperpanjang tenor dan membentuk schedule dari outstanding", () => {
  let d = fixture();
  d = postPayment(d, { periodNo: 1, valueDate: "2026-02-15", actor: "test" });
  d = postPayment(d, { periodNo: 2, valueDate: "2026-03-15", actor: "test" });
  d = postPayment(d, { periodNo: 3, valueDate: "2026-04-15", actor: "test" });
  const beforeMaturity = d.schedule.at(-1)!.dueDate;
  d = restructure(d, {
    effectiveDate: "2026-05-15",
    newTenorMonths: 15,
    newRate: { type: "FIXED", baseRatePct: 0, marginPct: 0, fixedRatePct: 9.75 },
    graceMonths: 2,
    reason: "Uji restrukturisasi",
    actor: "test",
  });
  assert.equal(d.restructuredCount, 1);
  assert.ok(d.schedule.at(-1)!.dueDate > beforeMaturity);
  assert.equal(d.events.at(-1)?.type, "RESTRUCTURE");
  assert.ok(outstandingOf(d) > 0);
});

test("standstill menunda jatuh tempo dan mengapitalisasi bunga", () => {
  let d = fixture();
  d = postPayment(d, { periodNo: 1, valueDate: "2026-02-15", actor: "test" });
  d = postPayment(d, { periodNo: 2, valueDate: "2026-03-15", actor: "test" });
  d = postPayment(d, { periodNo: 3, valueDate: "2026-04-15", actor: "test" });
  const beforeMaturity = d.schedule.at(-1)!.dueDate;
  d = standstill(d, { effectiveDate: "2026-05-15", months: 3, capitalizeInterest: true, reason: "Uji standstill", actor: "test" });
  assert.equal(d.status, "STANDSTILL");
  assert.ok(d.capitalizedAmount > 0);
  assert.equal(d.schedule.filter((r) => r.dueDate > "2026-05-15" && r.dueDate < "2026-08-15").length, 0);
  assert.ok(d.schedule.at(-1)!.dueDate > beforeMaturity);
  assert.equal(d.events.at(-1)?.type, "STANDSTILL");
});

test("write-off penuh menghentikan schedule dan outstanding", () => {
  let d = fixture();
  d = writeOff(d, { effectiveDate: "2026-06-15", reason: "Uji write-off", actor: "test" });
  assert.equal(d.status, "WRITTEN_OFF");
  assert.equal(outstandingOf(d), 0);
  assert.ok(d.schedule.filter((r) => r.dueDate >= "2026-06-15").every((r) => r.status === "CANCELLED"));
});

test("pembayaran parsial mengalokasikan bunga lebih dahulu", () => {
  let d = fixture();
  const row = d.schedule[0];
  d = postPayment(d, { periodNo: 1, valueDate: "2026-02-15", amount: Math.floor(row.interestDue / 2), actor: "test" });
  assert.equal(d.schedule[0].status, "PARTIAL");
  assert.equal(d.schedule[0].paidInterest, Math.floor(row.interestDue / 2));
  assert.equal(d.schedule[0].paidPrincipal, 0);
  assert.equal(outstandingOf(d), P);
});

test("pembayaran ganda ditolak", () => {
  let d = fixture();
  d = postPayment(d, { periodNo: 1, valueDate: "2026-02-15", actor: "test" });
  assert.throws(
    () => postPayment(d, { periodNo: 1, valueDate: "2026-02-16", actor: "test" }),
    (err: unknown) => err instanceof LmsError && err.status === 409,
  );
});

test("validasi tenor dan annuity", () => {
  assert.throws(
    () => buildSchedule({ principal: P, valueDate: "2026-01-15", rate: baseRate, config: config({ tenorMonths: 10, interestFrequency: "QUARTERLY" }) }),
    LmsError,
  );
  assert.throws(
    () =>
      buildSchedule({
        principal: P,
        valueDate: "2026-01-15",
        rate: baseRate,
        config: config({ amortization: "ANNUITY", principalFrequency: "QUARTERLY" }),
      }),
    LmsError,
  );
});

test("musyarakah memerlukan proyeksi laba", () => {
  assert.throws(
    () =>
      buildSchedule({
        principal: P,
        valueDate: "2026-01-15",
        rate: { type: "FIXED", baseRatePct: 0, marginPct: 0, fixedRatePct: 0 },
        config: config(),
        akadType: "MUSYARAKAH",
      }),
    LmsError,
  );
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-15",
    rate: { type: "FIXED", baseRatePct: 0, marginPct: 0, fixedRatePct: 0 },
    config: config(),
    akadType: "MUSYARAKAH",
    profitSharing: { bankRatioPct: 25, projectedProfitPerPeriod: [4_000_000] },
  });
  assert.equal(r.rows[0].interestDue, 1_000_000);
});

test("first due date override dihormati", () => {
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-15",
    rate: baseRate,
    config: config({ firstDueDate: "2026-03-01" }),
  });
  assert.equal(r.rows[0].dueDate, "2026-03-01");
  assert.equal(r.rows[0].days, daysBetween("2026-01-15", "2026-03-01"));
});

test("periode terakhir selalu menutup pokok", () => {
  const r = buildSchedule({ principal: 99_999_999, valueDate: "2026-01-15", rate: baseRate, config: config({ tenorMonths: 7 }) });
  assert.equal(r.rows.at(-1)?.closingPrincipal, 0);
  assert.equal(r.rows.reduce((s, x) => s + x.principalDue, 0), 99_999_999);
});

test("schedule memakai tanggal kalender yang konsisten", () => {
  const r = buildSchedule({
    principal: P,
    valueDate: "2026-01-31",
    rate: baseRate,
    config: config({ tenorMonths: 3, firstDueDate: "2026-02-28" }),
  });
  assert.equal(r.rows[0].dueDate, "2026-02-28");
  assert.equal(r.rows[1].dueDate, "2026-03-28");
  assert.equal(r.rows[2].dueDate, "2026-04-28");
});

test("frekuensi bulanan dan kuartalan memiliki jumlah periode yang benar", () => {
  assert.equal(12 / frequencyMonths("MONTHLY"), 12);
  assert.equal(12 / frequencyMonths("QUARTERLY"), 4);
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
});
