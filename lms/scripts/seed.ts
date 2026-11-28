import {
  applyRefloat,
  applyRestructure,
  applyStandstill,
  applyWriteOff,
  countDrawdowns,
  countFacilities,
  createDrawdown,
  createFacility,
  getDrawdown,
  portfolioReport,
  recordPayment,
} from "../src/services";
import { resetDB } from "../src/store";

function payDue(id: string, cutoff: string): void {
  const view = getDrawdown(id);
  if (!view) return;
  const rows = view.schedule.filter(
    (r) => r.dueDate <= cutoff && r.status !== "PAID" && r.status !== "CANCELLED" && r.totalDue > 0,
  );
  for (const row of rows) {
    recordPayment(id, { periodNo: row.periodNo, valueDate: row.dueDate, amount: row.totalDue }, { actor: "seed" });
  }
}

function main(): void {
  resetDB();

  const facNusa = createFacility(
    {
      externalRef: "LOS:fac_nusa",
      borrowerName: "PT Nusantara Infrastruktur Tbk",
      borrowerRef: "b_nusantara",
      applicationCode: "LA-2026-0001",
      contractType: "KI",
      akadType: "KONVENSIONAL",
      limitAmount: 500_000_000_000,
      effectiveFrom: "2026-01-01",
      availabilityEndDate: "2027-12-31",
      rate: { type: "FLOATING", baseRatePct: 8.25, marginPct: 2.25 },
      defaultSchedule: {
        dayCountBasis: "ACT_360",
        interestFrequency: "MONTHLY",
        principalFrequency: "QUARTERLY",
        amortization: "EFFECTIVE",
        tenorMonths: 24,
        graceMonths: 3,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
    },
    { actor: "seed" },
  ).facility;

  const nusa1 = createDrawdown(
    facNusa.id,
    {
      reference: "TRX-001",
      amount: 120_000_000_000,
      valueDate: "2026-02-15",
      scheduleConfig: {
        dayCountBasis: "ACT_360",
        interestFrequency: "MONTHLY",
        principalFrequency: "QUARTERLY",
        amortization: "EFFECTIVE",
        tenorMonths: 24,
        graceMonths: 3,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
      fees: { provisionFee: 600_000_000, adminFee: 15_000_000, insuranceFee: 0 },
    },
    { actor: "seed" },
  ).drawdown;
  payDue(nusa1.id, "2026-11-20");
  applyRefloat(
    nusa1.id,
    { effectiveDate: "2026-12-15", baseRatePct: 8.5, marginPct: 2.25, reason: "Penyesuaian base rate Q4 2026" },
    { actor: "seed" },
  );

  const nusa2 = createDrawdown(
    facNusa.id,
    {
      reference: "TRX-002",
      amount: 60_000_000_000,
      valueDate: "2026-04-30",
      scheduleConfig: {
        dayCountBasis: "ACT_365",
        interestFrequency: "MONTHLY",
        principalFrequency: "BULLET",
        amortization: "BULLET",
        tenorMonths: 12,
        graceMonths: 0,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
      rate: { type: "FIXED", fixedRatePct: 10.5 },
      fees: { provisionFee: 180_000_000, adminFee: 7_500_000, insuranceFee: 0 },
    },
    { actor: "seed" },
  ).drawdown;
  payDue(nusa2.id, "2026-11-20");

  const facAgro = createFacility(
    {
      externalRef: "LOS:fac_agro",
      borrowerName: "PT Agro Lestari Mandiri",
      borrowerRef: "b_agro",
      applicationCode: "LA-2026-0003",
      contractType: "KMK",
      akadType: "MURABAHAH",
      limitAmount: 100_000_000_000,
      effectiveFrom: "2026-01-01",
      availabilityEndDate: "2027-12-31",
      rate: { type: "FIXED", fixedRatePct: 10.75 },
      defaultSchedule: {
        dayCountBasis: "ACT_360",
        interestFrequency: "MONTHLY",
        principalFrequency: "MONTHLY",
        amortization: "ANNUITY",
        tenorMonths: 18,
        graceMonths: 3,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
    },
    { actor: "seed" },
  ).facility;

  const agro1 = createDrawdown(
    facAgro.id,
    {
      reference: "TRX-001",
      amount: 40_000_000_000,
      valueDate: "2026-05-10",
      scheduleConfig: {
        dayCountBasis: "ACT_360",
        interestFrequency: "MONTHLY",
        principalFrequency: "MONTHLY",
        amortization: "ANNUITY",
        tenorMonths: 18,
        graceMonths: 3,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
      fees: { provisionFee: 200_000_000, adminFee: 5_000_000, insuranceFee: 0 },
    },
    { actor: "seed" },
  ).drawdown;
  payDue(agro1.id, "2026-11-20");
  applyStandstill(
    agro1.id,
    { effectiveDate: "2026-12-10", months: 3, capitalizeInterest: false, reason: "Standstill agreement dengan debitur" },
    { actor: "seed" },
  );

  const facBumi = createFacility(
    {
      externalRef: "LOS:fac_bumi",
      borrowerName: "PT Bumi Energi Nusantara",
      borrowerRef: "b_bumi",
      applicationCode: "LA-2026-0002",
      contractType: "PROJECT_FINANCE",
      akadType: "KONVENSIONAL",
      limitAmount: 250_000_000_000,
      effectiveFrom: "2025-01-01",
      availabilityEndDate: "2028-12-31",
      rate: { type: "FLOATING", baseRatePct: 9, marginPct: 3 },
      defaultSchedule: {
        dayCountBasis: "ACT_365",
        interestFrequency: "MONTHLY",
        principalFrequency: "SEMI_ANNUAL",
        amortization: "EFFECTIVE",
        tenorMonths: 36,
        graceMonths: 0,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
    },
    { actor: "seed" },
  ).facility;

  const bumi1 = createDrawdown(
    facBumi.id,
    {
      reference: "TRX-001",
      amount: 150_000_000_000,
      valueDate: "2025-10-01",
      scheduleConfig: {
        dayCountBasis: "ACT_365",
        interestFrequency: "MONTHLY",
        principalFrequency: "SEMI_ANNUAL",
        amortization: "EFFECTIVE",
        tenorMonths: 36,
        graceMonths: 0,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
      fees: { provisionFee: 750_000_000, adminFee: 20_000_000, insuranceFee: 0 },
    },
    { actor: "seed" },
  ).drawdown;
  payDue(bumi1.id, "2026-10-15");
  applyRestructure(
    bumi1.id,
    {
      effectiveDate: "2026-11-01",
      newTenorMonths: 24,
      newRateType: "FIXED",
      newFixedRatePct: 12,
      graceMonths: 3,
      graceMode: "INTEREST_ONLY",
      capitalizeGraceInterest: false,
      amortization: "EFFECTIVE",
      interestFrequency: "MONTHLY",
      principalFrequency: "QUARTERLY",
      reason: "Restrukturisasi atas perubahan arus kas proyek",
    },
    { actor: "seed" },
  );

  const facKarya = createFacility(
    {
      externalRef: "LOS:fac_karya",
      borrowerName: "PT Karya Abadi Sentosa",
      borrowerRef: "b_karya",
      applicationCode: "LA-2025-0011",
      contractType: "KMK",
      akadType: "KONVENSIONAL",
      limitAmount: 50_000_000_000,
      effectiveFrom: "2025-12-01",
      availabilityEndDate: "2026-12-31",
      rate: { type: "FIXED", fixedRatePct: 11.5 },
      defaultSchedule: {
        dayCountBasis: "ACT_360",
        interestFrequency: "MONTHLY",
        principalFrequency: "BULLET",
        amortization: "BULLET",
        tenorMonths: 12,
        graceMonths: 0,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
    },
    { actor: "seed" },
  ).facility;

  const karya1 = createDrawdown(
    facKarya.id,
    {
      reference: "TRX-001",
      amount: 10_000_000_000,
      valueDate: "2026-01-15",
      scheduleConfig: {
        dayCountBasis: "ACT_360",
        interestFrequency: "MONTHLY",
        principalFrequency: "BULLET",
        amortization: "BULLET",
        tenorMonths: 12,
        graceMonths: 0,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
      fees: { provisionFee: 50_000_000, adminFee: 2_500_000, insuranceFee: 0 },
    },
    { actor: "seed" },
  ).drawdown;
  payDue(karya1.id, "2026-08-15");
  applyWriteOff(
    karya1.id,
    { effectiveDate: "2026-09-01", reason: "Debitur pailit; write-off sesuai keputusan komite" },
    { actor: "seed" },
  );

  const facPerumda = createFacility(
    {
      externalRef: "LOS:fac_perumda",
      borrowerName: "Perumda Tirta Kencana",
      borrowerRef: "b_perumda",
      applicationCode: "LA-2026-0006",
      contractType: "KI",
      akadType: "KONVENSIONAL",
      limitAmount: 75_000_000_000,
      effectiveFrom: "2026-01-01",
      availabilityEndDate: "2027-06-30",
      rate: { type: "FIXED", fixedRatePct: 9.75 },
      defaultSchedule: {
        dayCountBasis: "ACT_360",
        interestFrequency: "QUARTERLY",
        principalFrequency: "QUARTERLY",
        amortization: "EFFECTIVE",
        tenorMonths: 12,
        graceMonths: 0,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
    },
    { actor: "seed" },
  ).facility;

  const perumda1 = createDrawdown(
    facPerumda.id,
    {
      reference: "TRX-001",
      amount: 30_000_000_000,
      valueDate: "2026-03-31",
      scheduleConfig: {
        dayCountBasis: "ACT_360",
        interestFrequency: "QUARTERLY",
        principalFrequency: "QUARTERLY",
        amortization: "EFFECTIVE",
        tenorMonths: 12,
        graceMonths: 0,
        graceMode: "INTEREST_ONLY",
        capitalizeGraceInterest: false,
        balloonPct: 0,
      },
      fees: { provisionFee: 90_000_000, adminFee: 3_000_000, insuranceFee: 0 },
    },
    { actor: "seed" },
  ).drawdown;
  payDue(perumda1.id, "2026-11-20");

  const portfolio = portfolioReport();
  const outstanding = portfolio.reduce((s, r) => s + r.facility.outstandingPrincipal, 0);
  console.log(`Seed LMS selesai: ${countFacilities()} fasilitas, ${countDrawdowns()} drawdown, outstanding Rp ${outstanding.toLocaleString("id-ID")}.`);
  console.log("Buka http://127.0.0.1:4311 untuk UI LMS.");
}

main();
