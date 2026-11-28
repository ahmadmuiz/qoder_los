import type {
  AkadType,
  Amortization,
  DayCountBasis,
  InterestFrequency,
  PrincipalFrequency,
  ProfitSharing,
  RateConfig,
  ScheduleConfig,
  ScheduleRow,
  ScheduleSummary,
} from "../types";
import { unprocessable } from "../errors";
import { addMonths, dayCount, daysBetween, frequencyMonths, periodsPerYear } from "./date";

export interface BuildScheduleInput {
  principal: number;
  valueDate: string;
  rate: RateConfig;
  config: ScheduleConfig;
  akadType?: AkadType;
  profitSharing?: ProfitSharing;
}

export interface ScheduleResult {
  rows: ScheduleRow[];
  summary: ScheduleSummary;
}

export interface Period {
  index: number;
  startDate: string;
  dueDate: string;
  days: number;
  isGrace: boolean;
}

const FREQ_LABEL: Record<InterestFrequency | PrincipalFrequency, string> = {
  MONTHLY: "bulanan",
  QUARTERLY: "kuartalan",
  SEMI_ANNUAL: "semesteran",
  ANNUAL: "tahunan",
  BULLET: "bullet",
};

export function effectiveRatePct(rate: RateConfig): number {
  if (rate.type === "FIXED") return roundRate(rate.fixedRatePct);
  return roundRate(Number(rate.baseRatePct || 0) + Number(rate.marginPct || 0));
}

function roundRate(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function round0(value: number): number {
  return Math.round(value);
}

function pmt(principal: number, periodicRate: number, periods: number): number {
  if (periods <= 0) throw unprocessable("Jumlah periode harus lebih dari nol.");
  if (periodicRate === 0) return principal / periods;
  return (principal * periodicRate) / (1 - Math.pow(1 + periodicRate, -periods));
}

export function validateConfig(config: ScheduleConfig): void {
  const interval = frequencyMonths(config.interestFrequency);
  if (!interval) throw unprocessable("Interest frequency tidak valid.");
  if (!Number.isInteger(config.tenorMonths) || config.tenorMonths <= 0) {
    throw unprocessable("Tenor harus bilangan bulat bulan dan lebih dari nol.");
  }
  if (config.tenorMonths % interval !== 0) {
    throw unprocessable(`Tenor ${config.tenorMonths} bulan harus kelipatan periode bunga ${FREQ_LABEL[config.interestFrequency]}.`);
  }
  if (!Number.isInteger(config.graceMonths) || config.graceMonths < 0) {
    throw unprocessable("Grace period tidak valid.");
  }
  if (config.graceMonths >= config.tenorMonths) {
    throw unprocessable("Grace period harus lebih pendek dari tenor.");
  }
  if (config.balloonPct < 0 || config.balloonPct > 100) {
    throw unprocessable("Balloon harus berada di antara 0 dan 100 persen.");
  }
  if (config.principalFrequency !== "BULLET") {
    const principalInterval = frequencyMonths(config.principalFrequency);
    if (!principalInterval || principalInterval % interval !== 0) {
      throw unprocessable("Periode pokok harus kelipatan periode bunga.");
    }
  }
  if (config.amortization === "ANNUITY" && config.principalFrequency !== config.interestFrequency) {
    throw unprocessable("Amortisasi annuity memerlukan periode pokok dan bunga yang sama.");
  }
}

export function validateRate(rate: RateConfig): void {
  if (rate.type !== "FIXED" && rate.type !== "FLOATING") throw unprocessable("Rate type tidak valid.");
  if (rate.type === "FIXED") {
    if (!Number.isFinite(rate.fixedRatePct) || rate.fixedRatePct < 0) throw unprocessable("Fixed rate tidak valid.");
  } else {
    if (!Number.isFinite(rate.baseRatePct) || rate.baseRatePct < 0) throw unprocessable("Base rate tidak valid.");
    if (!Number.isFinite(rate.marginPct) || rate.marginPct < 0) throw unprocessable("Margin tidak valid.");
  }
}

export function buildPeriods(valueDate: string, config: ScheduleConfig): Period[] {
  const interval = frequencyMonths(config.interestFrequency);
  const count = config.tenorMonths / interval;
  const firstDue = config.firstDueDate ?? addMonths(valueDate, interval);
  if (firstDue <= valueDate) throw unprocessable("Tanggal jatuh tempo pertama harus setelah value date.");
  const graceEnd = config.graceMonths > 0 ? addMonths(valueDate, config.graceMonths) : valueDate;
  const periods: Period[] = [];
  for (let i = 1; i <= count; i += 1) {
    const dueDate = addMonths(firstDue, (i - 1) * interval);
    const startDate = i === 1 ? valueDate : periods[i - 2].dueDate;
    if (dueDate <= startDate) throw unprocessable("Rentang periode schedule tidak valid.");
    periods.push({
      index: i,
      startDate,
      dueDate,
      days: daysBetween(startDate, dueDate),
      isGrace: config.graceMonths > 0 && dueDate <= graceEnd,
    });
  }
  return periods;
}

function principalIndexSet(periods: Period[], config: ScheduleConfig): Set<number> {
  const result = new Set<number>();
  const postGrace = periods.filter((p) => !p.isGrace);
  if (postGrace.length === 0) throw unprocessable("Tidak ada periode pembayaran setelah grace.");
  const lastIndex = postGrace[postGrace.length - 1].index;

  if (config.amortization === "BULLET" || config.principalFrequency === "BULLET") {
    result.add(lastIndex);
    return result;
  }
  if (config.amortization === "ANNUITY") {
    for (const p of postGrace) result.add(p.index);
    return result;
  }
  const interestInterval = frequencyMonths(config.interestFrequency);
  const principalInterval = frequencyMonths(config.principalFrequency);
  const every = principalInterval / interestInterval;
  postGrace.forEach((p, idx) => {
    if ((idx + 1) % every === 0) result.add(p.index);
  });
  result.add(lastIndex);
  return result;
}

function profitForPeriod(profitSharing: ProfitSharing | undefined, index: number): number {
  if (!profitSharing) return 0;
  const arr = profitSharing.projectedProfitPerPeriod;
  if (!Array.isArray(arr) || arr.length === 0) return 0;
  const value = arr[Math.min(index - 1, arr.length - 1)];
  return Math.max(0, Number(value) || 0);
}

function syariahProfitMode(akadType: AkadType | undefined): boolean {
  return akadType === "MUSYARAKAH" || akadType === "MUDHARABAH";
}

export function buildSchedule(input: BuildScheduleInput): ScheduleResult {
  if (!Number.isFinite(input.principal) || input.principal <= 0) throw unprocessable("Pokok harus lebih dari nol.");
  validateRate(input.rate);
  validateConfig(input.config);
  if (syariahProfitMode(input.akadType)) {
    if (input.config.amortization === "ANNUITY") {
      throw unprocessable("Musyarakah/Mudharabah tidak memakai annuity; gunakan effective atau bullet.");
    }
    if (!input.profitSharing || !Array.isArray(input.profitSharing.projectedProfitPerPeriod) || input.profitSharing.projectedProfitPerPeriod.length === 0) {
      throw unprocessable("Musyarakah/Mudharabah memerlukan proyeksi laba per periode dan rasio bagi hasil.");
    }
    if (!Number.isFinite(input.profitSharing.bankRatioPct) || input.profitSharing.bankRatioPct < 0 || input.profitSharing.bankRatioPct > 100) {
      throw unprocessable("Rasio bagi hasil bank harus 0-100%.");
    }
  }

  const rate = effectiveRatePct(input.rate);
  const periods = buildPeriods(input.valueDate, input.config);
  const principalIndexes = principalIndexSet(periods, input.config);
  const gracePeriods = periods.filter((p) => p.isGrace);
  const postGrace = periods.filter((p) => !p.isGrace);
  const basis = input.config.dayCountBasis;
  const fullMoratorium = input.config.graceMode === "FULL_MORATORIUM";

  let accruedGrace = 0;
  if (fullMoratorium) {
    for (const p of gracePeriods) {
      if (syariahProfitMode(input.akadType)) {
        accruedGrace += Math.max(0, profitForPeriod(input.profitSharing, p.index) * ((input.profitSharing?.bankRatioPct ?? 0) / 100));
      } else {
        accruedGrace += input.principal * (rate / 100) * (dayCount(p.startDate, p.dueDate, basis) / (basis === "ACT_365" ? 365 : 360));
      }
    }
  }
  accruedGrace = round0(accruedGrace);

  const capitalizedInterest = fullMoratorium && input.config.capitalizeGraceInterest ? accruedGrace : 0;
  const carryInterest = fullMoratorium && !input.config.capitalizeGraceInterest ? accruedGrace : 0;
  const principalBase = input.principal + capitalizedInterest;
  const balloonAmount = round0(principalBase * (input.config.balloonPct / 100));
  const nPrincipal = principalIndexes.size;
  const regularPrincipal = round0((principalBase - balloonAmount) / nPrincipal);

  const periodicRate = rate / 100 / periodsPerYear(input.config.interestFrequency);
  let annuityPayment = 0;
  if (input.config.amortization === "ANNUITY") {
    if (periodicRate === 0) {
      annuityPayment = (principalBase - balloonAmount) / postGrace.length;
    } else {
      const discountedBalloon = balloonAmount / Math.pow(1 + periodicRate, postGrace.length);
      annuityPayment = pmt(principalBase - discountedBalloon, periodicRate, postGrace.length);
    }
  }

  const rows: ScheduleRow[] = [];
  let opening = input.principal;
  let carryAdded = false;
  let graceAccruedShown = 0;

  for (const p of periods) {
    let interest = 0;
    let principal = 0;
    let accrued: number | undefined;
    let note: string | undefined;

    if (p.isGrace) {
      if (fullMoratorium) {
        interest = input.principal * (rate / 100) * (dayCount(p.startDate, p.dueDate, basis) / (basis === "ACT_365" ? 365 : 360));
        if (syariahProfitMode(input.akadType)) {
          interest = Math.max(0, profitForPeriod(input.profitSharing, p.index) * ((input.profitSharing?.bankRatioPct ?? 0) / 100));
        }
        accrued = round0(interest);
        graceAccruedShown += accrued;
        interest = 0;
        note = "Full moratorium — bunga diakru";
      } else {
        interest = input.principal * (rate / 100) * (dayCount(p.startDate, p.dueDate, basis) / (basis === "ACT_365" ? 365 : 360));
        if (syariahProfitMode(input.akadType)) {
          interest = Math.max(0, profitForPeriod(input.profitSharing, p.index) * ((input.profitSharing?.bankRatioPct ?? 0) / 100));
        }
        note = "Grace pokok — bunga tetap dibayar";
      }
    } else {
      if (p.index === postGrace[0].index) {
        opening = principalBase;
      }
      if (syariahProfitMode(input.akadType)) {
        interest = Math.max(0, profitForPeriod(input.profitSharing, p.index) * ((input.profitSharing?.bankRatioPct ?? 0) / 100));
      } else if (input.config.amortization === "FLAT") {
        interest = principalBase * (rate / 100) * (dayCount(p.startDate, p.dueDate, basis) / (basis === "ACT_365" ? 365 : 360));
      } else {
        interest = opening * (rate / 100) * (dayCount(p.startDate, p.dueDate, basis) / (basis === "ACT_365" ? 365 : 360));
      }

      if (!carryAdded && carryInterest > 0) {
        interest += carryInterest;
        note = "Termasuk bunga moratorium yang ditagihkan";
        carryAdded = true;
      }

      if (principalIndexes.has(p.index)) {
        if (p.index === postGrace[postGrace.length - 1].index) {
          principal = opening;
        } else if (input.config.amortization === "ANNUITY") {
          principal = annuityPayment - interest;
          if (principal <= 0) {
            throw unprocessable("Rate/tenor menghasilkan angsuran pokok negatif. Periksa rate atau tenor.");
          }
        } else {
          principal = Math.min(regularPrincipal, opening);
        }
      }

      if (input.config.amortization === "ANNUITY" && principal > 0 && Math.abs(principal - (annuityPayment - interest)) > 1) {
        principal = annuityPayment - interest;
      }
    }

    const interestDue = round0(interest);
    const principalDue = round0(principal);
    const totalDue = principalDue + interestDue;
    const closing = Math.max(0, opening - principalDue);
    if (p.dueDate === periods[periods.length - 1].dueDate && closing !== 0) {
      principal = opening;
    }
    const finalPrincipal = p.dueDate === periods[periods.length - 1].dueDate ? opening : principalDue;
    const finalInterest = p.dueDate === periods[periods.length - 1].dueDate && input.config.amortization === "ANNUITY" ? interestDue : interestDue;
    const finalTotal = finalPrincipal + finalInterest;
    const finalClosing = Math.max(0, opening - finalPrincipal);

    rows.push({
      periodNo: p.index,
      startDate: p.startDate,
      dueDate: p.dueDate,
      days: dayCount(p.startDate, p.dueDate, basis),
      openingPrincipal: opening,
      principalDue: finalPrincipal,
      interestDue: finalInterest,
      feeDue: 0,
      totalDue: finalTotal,
      closingPrincipal: finalClosing,
      effectiveRatePct: rate,
      baseRatePct: input.rate.type === "FLOATING" ? input.rate.baseRatePct : 0,
      marginPct: input.rate.type === "FLOATING" ? input.rate.marginPct : 0,
      status: "PENDING",
      paidPrincipal: 0,
      paidInterest: 0,
      accruedInterest: accrued,
      note,
    });
    opening = finalClosing;
  }

  const totalPrincipal = rows.reduce((s, r) => s + r.principalDue, 0);
  const totalInterest = rows.reduce((s, r) => s + r.interestDue, 0) + capitalizedInterest;
  const totalFees = rows.reduce((s, r) => s + r.feeDue, 0);
  const totalDue = rows.reduce((s, r) => s + r.totalDue, 0);
  const summary: ScheduleSummary = {
    principal: principalBase,
    originalAmount: input.principal,
    capitalizedInterest,
    totalPrincipal,
    totalInterest,
    totalFees,
    totalDue,
    paidPrincipal: 0,
    paidInterest: 0,
    outstanding: principalBase,
    periods: rows.length,
    gracePeriods: gracePeriods.length,
    firstDueDate: rows[0]?.dueDate,
    lastDueDate: rows[rows.length - 1]?.dueDate,
    effectiveRatePct: rate,
    balloonAmount,
    nextDueDate: rows.find((r) => r.totalDue > 0)?.dueDate,
    nextDueAmount: rows.find((r) => r.totalDue > 0)?.totalDue ?? 0,
    overdueAmount: 0,
  };
  if (graceAccruedShown > 0 && capitalizedInterest === 0 && carryInterest === 0) {
    summary.totalInterest += graceAccruedShown;
  }

  return { rows, summary };
}

export function inferPrincipalFrequency(amortization: Amortization, frequency: InterestFrequency): PrincipalFrequency {
  if (amortization === "BULLET") return "BULLET";
  return frequency;
}

export function basisLabel(basis: DayCountBasis): string {
  return basis === "ACT_360" ? "ACT/360" : basis === "ACT_365" ? "ACT/365" : "30/360";
}
