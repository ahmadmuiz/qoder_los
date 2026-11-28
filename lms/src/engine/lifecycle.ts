import { randomUUID } from "node:crypto";
import type {
  Drawdown,
  DrawdownStatus,
  EventType,
  LmsEvent,
  RateConfig,
  ScheduleConfig,
  ScheduleRow,
} from "../types";
import { conflict, unprocessable } from "../errors";
import { addMonths, dayCount, frequencyMonths } from "./date";
import { buildSchedule, effectiveRatePct, validateConfig, validateRate } from "./schedule";

export interface ActorContext {
  actor?: string;
  asOf?: string;
}

function event(type: EventType, actor: string, reason?: string, effectiveDate?: string, payload?: Record<string, unknown>): LmsEvent {
  return {
    id: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
    at: new Date().toISOString(),
    type,
    effectiveDate,
    actor,
    reason,
    payload,
  };
}

function round0(value: number): number {
  return Math.round(value);
}

function assertActive(d: Drawdown): void {
  if (d.status === "WRITTEN_OFF" || d.status === "CLOSED") {
    throw unprocessable(`Drawdown berstatus ${d.status} tidak dapat diubah.`);
  }
}

function assertNoArrears(d: Drawdown, effectiveDate: string): void {
  const overdue = d.schedule.filter(
    (r) =>
      r.status !== "PAID" &&
      r.status !== "CANCELLED" &&
      r.dueDate < effectiveDate &&
      r.paidPrincipal + r.paidInterest < r.totalDue,
  );
  if (overdue.length > 0) {
    throw unprocessable(
      `Selesaikan ${overdue.length} periode jatuh tempo sebelum ${effectiveDate} terlebih dahulu.`,
      { periodNos: overdue.map((r) => r.periodNo) },
    );
  }
}

export function paidPrincipal(d: Drawdown): number {
  return d.schedule.reduce((sum, r) => sum + r.paidPrincipal, 0);
}

export function paidInterest(d: Drawdown): number {
  return d.schedule.reduce((sum, r) => sum + r.paidInterest, 0);
}

export function outstandingOf(d: Drawdown): number {
  return Math.max(0, round0(d.originalPrincipal + d.capitalizedAmount - paidPrincipal(d) - d.writtenOffPrincipal));
}

function retainedRows(d: Drawdown, effectiveDate: string): ScheduleRow[] {
  return d.schedule.filter((r) => r.dueDate < effectiveDate || r.status === "PAID");
}

function futureRows(d: Drawdown, effectiveDate: string): ScheduleRow[] {
  return d.schedule.filter((r) => r.dueDate >= effectiveDate && r.status !== "PAID" && r.status !== "CANCELLED");
}

function mergeRows(retained: ScheduleRow[], fresh: ScheduleRow[]): ScheduleRow[] {
  const maxPeriod = retained.reduce((max, r) => Math.max(max, r.periodNo), 0);
  const renumbered = fresh.map((r, idx) => ({ ...r, periodNo: maxPeriod + idx + 1 }));
  return [...retained, ...renumbered].sort((a, b) => {
    if (a.dueDate === b.dueDate) return a.periodNo - b.periodNo;
    return a.dueDate < b.dueDate ? -1 : 1;
  });
}

function baseConfig(d: Drawdown, intervalMonths: number, periods: number): ScheduleConfig {
  return {
    ...d.scheduleConfig,
    tenorMonths: Math.max(intervalMonths, periods * intervalMonths),
    graceMonths: 0,
    graceMode: "INTEREST_ONLY",
    capitalizeGraceInterest: false,
    firstDueDate: undefined,
  };
}

export function refloat(
  input: Drawdown,
  params: { effectiveDate: string; baseRatePct: number; marginPct: number; reason: string; actor?: string },
): Drawdown {
  assertActive(input);
  const d = structuredClone(input);
  if (!params.reason?.trim()) throw unprocessable("Alasan refloating wajib diisi.");
  assertNoArrears(d, params.effectiveDate);
  const future = futureRows(d, params.effectiveDate);
  if (future.length === 0) throw unprocessable("Tidak ada periode tersisa untuk direfloat.");
  const outstanding = outstandingOf(d);
  if (outstanding <= 0) throw unprocessable("Outstanding sudah nol.");

  const interval = frequencyMonths(d.scheduleConfig.interestFrequency);
  const nextDue = future[0].dueDate;
  const intervalStart = addMonths(nextDue, -interval);
  const newRate: RateConfig = {
    ...d.rate,
    type: "FLOATING",
    baseRatePct: params.baseRatePct,
    marginPct: params.marginPct,
  };
  validateRate(newRate);
  const newConfig = baseConfig(d, interval, future.length);
  newConfig.firstDueDate = nextDue;
  const result = buildSchedule({
    principal: outstanding,
    valueDate: intervalStart,
    rate: newRate,
    config: newConfig,
    akadType: findAkad(d),
    profitSharing: d.profitSharing,
  });
  const retained = retainedRows(d, params.effectiveDate);
  d.schedule = mergeRows(retained, result.rows);
  d.scheduleConfig = newConfig;
  d.rate = newRate;
  d.rateChanges.push({
    effectiveDate: params.effectiveDate,
    baseRatePct: params.baseRatePct,
    marginPct: params.marginPct,
    fixedRatePct: 0,
    reason: params.reason,
    at: new Date().toISOString(),
  });
  d.refloatCount += 1;
  d.status = "ACTIVE";
  d.standstillUntil = undefined;
  d.events.push(
    event("REFLOAT", params.actor ?? "system", params.reason, params.effectiveDate, {
      oldRate: input.rate,
      newRate,
      outstanding,
      futurePeriods: future.length,
    }),
  );
  d.outstandingPrincipal = outstandingOf(d);
  d.updatedAt = new Date().toISOString();
  return d;
}

export function restructure(
  input: Drawdown,
  params: {
    effectiveDate: string;
    newTenorMonths?: number;
    additionalTenorMonths?: number;
    newRate?: RateConfig;
    graceMonths?: number;
    graceMode?: ScheduleConfig["graceMode"];
    capitalizeGraceInterest?: boolean;
    amortization?: ScheduleConfig["amortization"];
    interestFrequency?: ScheduleConfig["interestFrequency"];
    principalFrequency?: ScheduleConfig["principalFrequency"];
    reason: string;
    actor?: string;
  },
): Drawdown {
  assertActive(input);
  const d = structuredClone(input);
  if (!params.reason?.trim()) throw unprocessable("Alasan restrukturisasi wajib diisi.");
  assertNoArrears(d, params.effectiveDate);
  const future = futureRows(d, params.effectiveDate);
  if (future.length === 0) throw unprocessable("Tidak ada periode tersisa untuk direstrukturisasi.");
  const outstanding = outstandingOf(d);
  if (outstanding <= 0) throw unprocessable("Outstanding sudah nol.");

  const interestFrequency = params.interestFrequency ?? d.scheduleConfig.interestFrequency;
  const interval = frequencyMonths(interestFrequency);
  const remainingTenor = future.length * frequencyMonths(d.scheduleConfig.interestFrequency);
  const additional = Math.max(0, Number(params.additionalTenorMonths || 0));
  const requestedTenor = params.newTenorMonths && params.newTenorMonths > 0 ? Number(params.newTenorMonths) : remainingTenor + additional;
  const tenor = Math.max(interval, Math.round(requestedTenor / interval) * interval);
  const newConfig: ScheduleConfig = {
    ...d.scheduleConfig,
    tenorMonths: tenor,
    graceMonths: Math.max(0, Number(params.graceMonths ?? 0)),
    graceMode: params.graceMode ?? d.scheduleConfig.graceMode,
    capitalizeGraceInterest: params.capitalizeGraceInterest ?? d.scheduleConfig.capitalizeGraceInterest,
    amortization: params.amortization ?? d.scheduleConfig.amortization,
    interestFrequency,
    principalFrequency: params.principalFrequency ?? d.scheduleConfig.principalFrequency,
    firstDueDate: addMonths(params.effectiveDate, interval),
  };
  validateConfig(newConfig);
  const newRate = params.newRate ?? d.rate;
  validateRate(newRate);
  const result = buildSchedule({
    principal: outstanding,
    valueDate: params.effectiveDate,
    rate: newRate,
    config: newConfig,
    akadType: findAkad(d),
    profitSharing: d.profitSharing,
  });
  const retained = retainedRows(d, params.effectiveDate);
  d.schedule = mergeRows(retained, result.rows);
  d.scheduleConfig = newConfig;
  d.rate = newRate;
  d.restructuredCount += 1;
  d.status = "ACTIVE";
  d.standstillUntil = undefined;
  d.events.push(
    event("RESTRUCTURE", params.actor ?? "system", params.reason, params.effectiveDate, {
      oldTenorMonths: remainingTenor,
      newTenorMonths: tenor,
      oldRate: input.rate,
      newRate,
      outstanding,
    }),
  );
  d.outstandingPrincipal = outstandingOf(d);
  d.updatedAt = new Date().toISOString();
  return d;
}

export function standstill(
  input: Drawdown,
  params: { effectiveDate: string; months: number; capitalizeInterest: boolean; reason: string; actor?: string },
): Drawdown {
  assertActive(input);
  const d = structuredClone(input);
  if (!params.reason?.trim()) throw unprocessable("Alasan standstill wajib diisi.");
  if (!Number.isInteger(params.months) || params.months <= 0) throw unprocessable("Durasi standstill harus bilangan bulat bulan.");
  assertNoArrears(d, params.effectiveDate);
  const future = futureRows(d, params.effectiveDate);
  if (future.length === 0) throw unprocessable("Tidak ada periode tersisa untuk standstill.");
  const outstanding = outstandingOf(d);
  if (outstanding <= 0) throw unprocessable("Outstanding sudah nol.");

  const standstillEnd = addMonths(params.effectiveDate, params.months);
  const rate = effectiveRatePct(d.rate);
  const basisDivisor = d.scheduleConfig.dayCountBasis === "ACT_365" ? 365 : 360;
  const accrued = round0(outstanding * (rate / 100) * (dayCount(params.effectiveDate, standstillEnd, d.scheduleConfig.dayCountBasis) / basisDivisor));
  const newPrincipal = outstanding + (params.capitalizeInterest ? accrued : 0);
  const interval = frequencyMonths(d.scheduleConfig.interestFrequency);
  const newConfig = baseConfig(d, interval, future.length);
  newConfig.firstDueDate = addMonths(standstillEnd, interval);
  const result = buildSchedule({
    principal: newPrincipal,
    valueDate: standstillEnd,
    rate: d.rate,
    config: newConfig,
    akadType: findAkad(d),
    profitSharing: d.profitSharing,
  });
  if (!params.capitalizeInterest && accrued > 0 && result.rows.length > 0) {
    result.rows[0].interestDue += accrued;
    result.rows[0].totalDue += accrued;
    result.rows[0].note = "Termasuk bunga standstill";
  }
  const retained = retainedRows(d, params.effectiveDate);
  d.schedule = mergeRows(retained, result.rows);
  d.scheduleConfig = newConfig;
  if (params.capitalizeInterest) d.capitalizedAmount += accrued;
  d.status = "STANDSTILL";
  d.standstillUntil = standstillEnd;
  d.events.push(
    event("STANDSTILL", params.actor ?? "system", params.reason, params.effectiveDate, {
      months: params.months,
      standstillEnd,
      accrued,
      capitalizeInterest: params.capitalizeInterest,
      outstanding,
    }),
  );
  d.outstandingPrincipal = outstandingOf(d);
  d.updatedAt = new Date().toISOString();
  return d;
}

export function writeOff(
  input: Drawdown,
  params: { effectiveDate: string; amount?: number; reason: string; actor?: string },
): Drawdown {
  assertActive(input);
  const d = structuredClone(input);
  if (!params.reason?.trim()) throw unprocessable("Alasan write-off wajib diisi.");
  const outstanding = outstandingOf(d);
  if (outstanding <= 0) throw unprocessable("Outstanding sudah nol.");
  const amount = params.amount && params.amount > 0 ? round0(params.amount) : outstanding;
  if (amount > outstanding) throw unprocessable("Nilai write-off melebihi outstanding.");
  d.writtenOffPrincipal += amount;
  d.outstandingPrincipal = outstandingOf(d);
  const full = d.outstandingPrincipal <= 0;
  if (full) {
    for (const row of d.schedule) {
      if (row.dueDate >= params.effectiveDate && row.status !== "PAID") {
        row.status = "CANCELLED";
        row.note = "Write-off";
      }
    }
    d.status = "WRITTEN_OFF";
    d.standstillUntil = undefined;
  }
  d.events.push(
    event("WRITE_OFF", params.actor ?? "system", params.reason, params.effectiveDate, {
      amount,
      outstandingBefore: outstanding,
      outstandingAfter: d.outstandingPrincipal,
      full,
    }),
  );
  d.updatedAt = new Date().toISOString();
  return d;
}

export function postPayment(
  input: Drawdown,
  params: { periodNo: number; valueDate: string; amount?: number; actor?: string },
): Drawdown {
  assertActive(input);
  const d = structuredClone(input);
  const row = d.schedule.find((r) => r.periodNo === params.periodNo);
  if (!row) throw unprocessable("Periode tidak ditemukan.");
  if (row.status === "PAID") throw conflict("Periode sudah lunas.");
  if (row.status === "CANCELLED") throw conflict("Periode sudah dibatalkan.");
  const due = row.totalDue - row.paidPrincipal - row.paidInterest;
  if (due <= 0) throw conflict("Tidak ada tagihan tersisa pada periode ini.");
  const amount = params.amount == null ? due : round0(params.amount);
  if (amount <= 0) throw unprocessable("Nominal pembayaran harus lebih dari nol.");
  if (amount > due) throw unprocessable(`Nominal melebihi tagihan periode (Rp ${due.toLocaleString("id-ID")}).`);

  let remaining = amount;
  const interestRemaining = Math.max(0, row.interestDue - row.paidInterest);
  const payInterest = Math.min(remaining, interestRemaining);
  remaining -= payInterest;
  const principalRemaining = Math.max(0, row.principalDue - row.paidPrincipal);
  const payPrincipal = Math.min(remaining, principalRemaining);
  remaining -= payPrincipal;
  if (remaining > 0) throw unprocessable("Alokasi pembayaran melebihi komponen periode.");

  row.paidInterest += payInterest;
  row.paidPrincipal += payPrincipal;
  row.paidDate = params.valueDate;
  row.status = row.paidPrincipal + row.paidInterest >= row.totalDue ? "PAID" : "PARTIAL";

  d.payments.push({
    id: `PAY-${randomUUID().slice(0, 8).toUpperCase()}`,
    periodNo: params.periodNo,
    valueDate: params.valueDate,
    amount,
    principal: payPrincipal,
    interest: payInterest,
    actor: params.actor ?? "system",
    createdAt: new Date().toISOString(),
  });
  d.events.push(event("PAYMENT", params.actor ?? "system", `Pembayaran periode ${params.periodNo}`, params.valueDate, { amount, payPrincipal, payInterest }));
  d.outstandingPrincipal = outstandingOf(d);
  if (d.outstandingPrincipal <= 0) d.status = "CLOSED";
  d.updatedAt = new Date().toISOString();
  return d;
}

function findAkad(d: Drawdown): Drawdown["akadType"] {
  return d.akadType;
}

export function statusLabel(status: DrawdownStatus): string {
  switch (status) {
    case "ACTIVE":
      return "Aktif";
    case "STANDSTILL":
      return "Standstill";
    case "WRITTEN_OFF":
      return "Write-off";
    case "CLOSED":
      return "Lunas";
  }
}
