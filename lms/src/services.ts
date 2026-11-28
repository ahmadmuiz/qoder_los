import { randomUUID } from "node:crypto";
import type {
  AkadType,
  Amortization,
  CashflowPoint,
  DayCountBasis,
  Drawdown,
  DrawdownStatus,
  DrawdownView,
  Facility,
  FacilitySummary,
  GraceMode,
  InterestFrequency,
  LifecycleEntry,
  LmsEvent,
  PrincipalFrequency,
  ProfitSharing,
  RateConfig,
  ReportBucket,
  ScheduleConfig,
  ScheduleSummary,
  Fees,
  EventType,
} from "./types";
import { conflict, notFound, unprocessable, validationError } from "./errors";
import { addDays, addMonths, businessToday, daysBetween, frequencyMonths, monthKey, monthLabel, parseISO } from "./engine/date";
import { buildSchedule, effectiveRatePct, validateConfig, validateRate } from "./engine/schedule";
import { outstandingOf, paidInterest, paidPrincipal, postPayment, refloat, restructure, standstill, writeOff } from "./engine/lifecycle";
import { findDrawdown, findFacility, mutate, nextDrawdownId, nextFacilityId, nextSequence, nowISO, readDB } from "./store";

export const DEFAULT_SCHEDULE: ScheduleConfig = {
  dayCountBasis: "ACT_360",
  interestFrequency: "MONTHLY",
  principalFrequency: "MONTHLY",
  amortization: "EFFECTIVE",
  tenorMonths: 12,
  graceMonths: 0,
  graceMode: "INTEREST_ONLY",
  capitalizeGraceInterest: false,
  balloonPct: 0,
};

export interface FacilityView extends Facility {
  utilized: number;
  available: number;
  outstandingPrincipal: number;
  drawdownCount: number;
  drawdowns: DrawdownView[];
}

export interface PortfolioRow {
  facility: FacilitySummary;
  borrowerName: string;
  activeDrawdowns: number;
  writtenOff: number;
  standstill: number;
  restructured: number;
  weightedRatePct: number;
}

export interface DueRow {
  facilityId: string;
  facilityName: string;
  borrowerName: string;
  drawdownId: string;
  drawdownRef: string;
  periodNo: number;
  dueDate: string;
  daysToDue: number;
  principal: number;
  interest: number;
  remaining: number;
  status: string;
}

export interface CashflowReport {
  months: CashflowPoint[];
  totals: { principal: number; interest: number; total: number };
}

export interface MaturityReport {
  buckets: ReportBucket[];
  total: number;
}

function num(value: unknown, field: string, opts: { min?: number; max?: number; integer?: boolean; optional?: boolean } = {}): number {
  if ((value === undefined || value === null || value === "") && opts.optional) return 0;
  const n = typeof value === "number" ? value : Number(String(value).replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(n)) throw validationError(`${field} harus berupa angka.`);
  if (opts.integer && !Number.isInteger(n)) throw validationError(`${field} harus bilangan bulat.`);
  if (opts.min !== undefined && n < opts.min) throw validationError(`${field} minimal ${opts.min}.`);
  if (opts.max !== undefined && n > opts.max) throw validationError(`${field} maksimal ${opts.max}.`);
  return n;
}

function optionalNum(value: unknown, field: string, opts: { min?: number; max?: number; integer?: boolean } = {}): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  return num(value, field, opts);
}

function text(value: unknown, field: string, opts: { optional?: boolean; max?: number } = {}): string {
  const s = String(value ?? "").trim();
  if (!s && !opts.optional) throw validationError(`${field} wajib diisi.`);
  if (opts.max && s.length > opts.max) throw validationError(`${field} maksimal ${opts.max} karakter.`);
  return s;
}

function isoDate(value: unknown, field: string): string {
  const s = String(value ?? "").slice(0, 10);
  try {
    parseISO(s);
  } catch {
    throw validationError(`${field} harus tanggal YYYY-MM-DD.`);
  }
  return s;
}

function akad(value: unknown): AkadType {
  const s = String(value || "KONVENSIONAL");
  const allowed: AkadType[] = ["KONVENSIONAL", "MURABAHAH", "MUSYARAKAH", "MUDHARABAH", "IJARAH"];
  if (!allowed.includes(s as AkadType)) throw validationError("Akad tidak valid.");
  return s as AkadType;
}

export function normalizeRate(input: Record<string, unknown>, fallback?: RateConfig): RateConfig {
  const raw = (input.rate ?? input) as Record<string, unknown>;
  const type = String(raw.type ?? input.rateType ?? fallback?.type ?? "FIXED") === "FLOATING" ? "FLOATING" : "FIXED";
  if (type === "FLOATING") {
    const baseRatePct = num(raw.baseRatePct ?? input.baseRatePct ?? raw.ratePct ?? input.ratePct ?? fallback?.baseRatePct ?? 0, "Base rate", { min: 0 });
    const marginPct = num(raw.marginPct ?? input.marginPct ?? fallback?.marginPct ?? 0, "Margin", { min: 0 });
    return { type, baseRatePct, marginPct, fixedRatePct: 0 };
  }
  const fixedRatePct = num(raw.fixedRatePct ?? input.fixedRatePct ?? raw.ratePct ?? input.ratePct ?? fallback?.fixedRatePct ?? 0, "Fixed rate", { min: 0 });
  return { type, baseRatePct: 0, marginPct: 0, fixedRatePct };
}

export function normalizeSchedule(input: Record<string, unknown> | undefined, fallback: ScheduleConfig = DEFAULT_SCHEDULE): ScheduleConfig {
  const raw = input ?? {};
  const interestFrequency = String(raw.interestFrequency ?? fallback.interestFrequency) as InterestFrequency;
  const amortization = String(raw.amortization ?? fallback.amortization) as Amortization;
  const principalFrequency = String(
    raw.principalFrequency ?? (amortization === "BULLET" ? "BULLET" : fallback.principalFrequency),
  ) as PrincipalFrequency;
  const dayCountBasis = String(raw.dayCountBasis ?? fallback.dayCountBasis) as DayCountBasis;
  const graceMode = String(raw.graceMode ?? fallback.graceMode ?? "INTEREST_ONLY") as GraceMode;
  if (!["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "ANNUAL"].includes(interestFrequency)) throw validationError("Interest frequency tidak valid.");
  if (!["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "ANNUAL", "BULLET"].includes(principalFrequency)) throw validationError("Principal frequency tidak valid.");
  if (!["ANNUITY", "EFFECTIVE", "FLAT", "BULLET"].includes(amortization)) throw validationError("Amortization tidak valid.");
  if (!["ACT_360", "ACT_365", "THIRTY_360"].includes(dayCountBasis)) throw validationError("Day count basis tidak valid.");
  if (!["INTEREST_ONLY", "FULL_MORATORIUM"].includes(graceMode)) throw validationError("Grace mode tidak valid.");
  const config: ScheduleConfig = {
    dayCountBasis,
    interestFrequency,
    principalFrequency,
    amortization,
    tenorMonths: num(raw.tenorMonths ?? fallback.tenorMonths, "Tenor", { min: 1, integer: true }),
    graceMonths: num(raw.graceMonths ?? fallback.graceMonths ?? 0, "Grace", { min: 0, integer: true }),
    graceMode,
    capitalizeGraceInterest: Boolean(raw.capitalizeGraceInterest ?? fallback.capitalizeGraceInterest ?? false),
    balloonPct: num(raw.balloonPct ?? fallback.balloonPct ?? 0, "Balloon", { min: 0, max: 100 }),
    firstDueDate: raw.firstDueDate ? isoDate(raw.firstDueDate, "First due date") : undefined,
  };
  validateConfig(config);
  return config;
}

function normalizeFees(input: unknown): Fees {
  const raw = (input ?? {}) as Record<string, unknown>;
  return {
    provisionFee: num(raw.provisionFee ?? 0, "Provisi", { min: 0 }),
    adminFee: num(raw.adminFee ?? 0, "Biaya admin", { min: 0 }),
    insuranceFee: num(raw.insuranceFee ?? 0, "Asuransi", { min: 0 }),
  };
}

function normalizeProfitSharing(input: unknown): ProfitSharing | undefined {
  if (!input) return undefined;
  const raw = input as Record<string, unknown>;
  let profits: number[] = [];
  if (Array.isArray(raw.projectedProfitPerPeriod)) {
    profits = raw.projectedProfitPerPeriod.map((v, i) => num(v, `Proyeksi laba #${i + 1}`, { min: 0 }));
  } else if (raw.projectedProfitPerPeriod != null) {
    const str = String(raw.projectedProfitPerPeriod);
    profits = str
      .split(/[;,\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s, i) => num(s, `Proyeksi laba #${i + 1}`, { min: 0 }));
  }
  return {
    bankRatioPct: num(raw.bankRatioPct, "Rasio bagi hasil", { min: 0, max: 100 }),
    projectedProfitPerPeriod: profits,
  };
}

function makeEvent(type: EventType, actor: string, payload?: Record<string, unknown>, reason?: string): LmsEvent {
  return { id: `EVT-${randomUUID().slice(0, 8).toUpperCase()}`, at: nowISO(), type, actor, payload, reason };
}

function remember(db: ReturnType<typeof readDB>, key: string | undefined, kind: string, refId: string): void {
  if (!key) return;
  if (!db.idempotency.some((x) => x.key === key)) {
    db.idempotency.push({ key, kind, refId, createdAt: nowISO() });
  }
}

function facilityByKey(db: ReturnType<typeof readDB>, key: string | undefined): Facility | undefined {
  if (!key) return undefined;
  const hit = db.idempotency.find((x) => x.key === key && x.kind === "facility");
  return hit ? db.facilities.find((f) => f.id === hit.refId) : undefined;
}

function drawdownByKey(db: ReturnType<typeof readDB>, key: string | undefined): Drawdown | undefined {
  if (!key) return undefined;
  const hit = db.idempotency.find((x) => x.key === key && x.kind === "drawdown");
  return hit ? db.drawdowns.find((d) => d.id === hit.refId) : undefined;
}

export function facilityUtilized(db: ReturnType<typeof readDB>, facilityId: string): number {
  return db.drawdowns.filter((d) => d.facilityId === facilityId).reduce((sum, d) => sum + d.amount, 0);
}

export function facilityOutstanding(db: ReturnType<typeof readDB>, facilityId: string): number {
  return db.drawdowns.filter((d) => d.facilityId === facilityId).reduce((sum, d) => sum + outstandingOf(d), 0);
}

export function facilitySummary(db: ReturnType<typeof readDB>, facility: Facility): FacilitySummary {
  const utilized = facilityUtilized(db, facility.id);
  return {
    ...facility,
    utilized,
    available: Math.max(0, facility.limitAmount - utilized),
    outstandingPrincipal: facilityOutstanding(db, facility.id),
    drawdownCount: db.drawdowns.filter((d) => d.facilityId === facility.id).length,
    currencyLabel: "IDR",
  };
}

export function createFacility(
  payload: Record<string, unknown>,
  opts: { actor?: string; idempotencyKey?: string } = {},
): { facility: FacilitySummary; idempotent: boolean } {
  const externalRef = text(payload.externalRef, "External ref", { optional: true, max: 120 });
  const idem = facilityByKey(readDB(), opts.idempotencyKey);
  if (idem) return { facility: facilitySummary(readDB(), idem), idempotent: true };

  return mutate((db) => {
    if (externalRef) {
      const existing = db.facilities.find((f) => f.externalRef === externalRef);
      if (existing) return { facility: facilitySummary(db, existing), idempotent: true };
    }
    const borrowerName = text(payload.borrowerName ?? payload.facilityName, "Nama debitur", { max: 160 });
    const limitAmount = num(payload.limitAmount ?? payload.amount, "Plafon", { min: 1 });
    const effectiveFrom = isoDate(payload.effectiveFrom, "Effective from");
    const availabilityEndDate = isoDate(payload.availabilityEndDate ?? payload.expiry, "Availability end");
    if (availabilityEndDate < effectiveFrom) throw validationError("Availability end harus setelah effective from.");
    const rate = normalizeRate(payload);
    validateRate(rate);
    const defaultSchedule = normalizeSchedule(payload.defaultSchedule as Record<string, unknown> | undefined);
    const now = nowISO();
    const facility: Facility = {
      id: nextFacilityId(db),
      externalRef: externalRef || `FAC:${randomUUID().slice(0, 8)}`,
      borrowerName,
      borrowerRef: text(payload.borrowerRef, "Borrower ref", { optional: true }),
      applicationCode: text(payload.applicationCode, "Application code", { optional: true }),
      contractType: text(payload.contractType ?? "TERM_LOAN", "Contract type", { max: 40 }),
      akadType: akad(payload.akadType),
      currency: "IDR",
      limitAmount,
      effectiveFrom,
      availabilityEndDate,
      rate,
      defaultSchedule,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
      events: [makeEvent("FACILITY_CREATED", opts.actor ?? "ui", { rate, defaultSchedule })],
    };
    db.facilities.push(facility);
    remember(db, opts.idempotencyKey, "facility", facility.id);
    remember(db, `facility:${facility.externalRef}`, "facility", facility.id);
    return { facility: facilitySummary(db, facility), idempotent: false };
  });
}

export function createDrawdown(
  facilityId: string,
  payload: Record<string, unknown>,
  opts: { actor?: string; idempotencyKey?: string } = {},
): { drawdown: DrawdownView; idempotent: boolean } {
  const externalRef = text(payload.externalRef, "External ref", { optional: true, max: 120 });
  const idem = drawdownByKey(readDB(), opts.idempotencyKey);
  if (idem) return { drawdown: drawdownView(idem), idempotent: true };

  return mutate((db) => {
    const facility = findFacility(db, facilityId);
    if (!facility) throw notFound("Fasilitas tidak ditemukan.");
    if (externalRef) {
      const existing = db.drawdowns.find((d) => d.externalRef === externalRef);
      if (existing) return { drawdown: drawdownView(existing), idempotent: true };
    }
    const amount = num(payload.amount, "Nominal drawdown", { min: 1 });
    const valueDate = isoDate(payload.valueDate, "Value date");
    if (valueDate < facility.effectiveFrom) throw unprocessable(`Value date sebelum effective date fasilitas (${facility.effectiveFrom}).`);
    if (valueDate > facility.availabilityEndDate) throw unprocessable(`Value date melewati availability period (${facility.availabilityEndDate}).`);
    const utilized = facilityUtilized(db, facility.id);
    const available = facility.limitAmount - utilized;
    if (amount > available) throw unprocessable(`Nominal melebihi sisa plafon (Rp ${available.toLocaleString("id-ID")}).`);

    const mergedSchedule: Record<string, unknown> = { ...facility.defaultSchedule };
    if (payload.tenorMonths != null) mergedSchedule.tenorMonths = payload.tenorMonths;
    if (payload.firstDueDate) mergedSchedule.firstDueDate = payload.firstDueDate;
    const scheduleOverride = (payload.scheduleConfig ?? {}) as Record<string, unknown>;
    Object.assign(mergedSchedule, scheduleOverride);
    const config = normalizeSchedule(mergedSchedule, facility.defaultSchedule);
    const rate = normalizeRate((payload.rate as Record<string, unknown>) ?? payload, facility.rate);
    validateRate(rate);
    const fees = normalizeFees(payload.fees);
    const profitSharing = normalizeProfitSharing(payload.profitSharing);
    const result = buildSchedule({
      principal: amount,
      valueDate,
      rate,
      config,
      akadType: facility.akadType,
      profitSharing,
    });
    const now = nowISO();
    const id = nextDrawdownId(db);
    const reference = text(payload.reference, "Reference", { optional: true }) || `TRX-${nextSequence(db, "reference", 3)}`;
    const drawdown: Drawdown = {
      id,
      facilityId: facility.id,
      externalRef: externalRef || `DRAWDOWN:${id}`,
      reference,
      akadType: facility.akadType,
      amount,
      valueDate,
      fees,
      rate,
      scheduleConfig: config,
      profitSharing,
      originalPrincipal: amount,
      capitalizedAmount: result.summary.capitalizedInterest,
      writtenOffPrincipal: 0,
      outstandingPrincipal: amount + result.summary.capitalizedInterest,
      status: "ACTIVE",
      schedule: result.rows,
      rateChanges: [],
      refloatCount: 0,
      restructuredCount: 0,
      payments: [],
      events: [
        makeEvent("DRAWDOWN_CREATED", opts.actor ?? "ui", {
          amount,
          rate,
          scheduleConfig: config,
          profitSharing,
          akadType: facility.akadType,
          fees,
        }),
      ],
      createdAt: now,
      updatedAt: now,
    };
    db.drawdowns.push(drawdown);
    remember(db, opts.idempotencyKey, "drawdown", drawdown.id);
    remember(db, `drawdown:${drawdown.externalRef}`, "drawdown", drawdown.id);
    return { drawdown: drawdownView(drawdown), idempotent: false };
  });
}

export function getFacility(id: string): FacilityView | undefined {
  const db = readDB();
  const facility = findFacility(db, id);
  if (!facility) return undefined;
  const summary = facilitySummary(db, facility);
  const drawdowns = db.drawdowns.filter((d) => d.facilityId === facility.id).map((d) => drawdownView(d));
  return { ...summary, drawdowns };
}

export function listFacilities(): FacilitySummary[] {
  const db = readDB();
  return db.facilities
    .map((f) => facilitySummary(db, f))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function listDrawdowns(): DrawdownView[] {
  return readDB().drawdowns.map((d) => drawdownView(d));
}

export function getDrawdown(id: string): DrawdownView | undefined {
  const db = readDB();
  const d = findDrawdown(db, id);
  return d ? drawdownView(d, db) : undefined;
}

export function recordPayment(
  id: string,
  payload: Record<string, unknown>,
  opts: { actor?: string } = {},
): DrawdownView {
  return mutate((db) => {
    const index = db.drawdowns.findIndex((d) => d.id === id || d.externalRef === id || d.reference === id);
    if (index < 0) throw notFound("Drawdown tidak ditemukan.");
    const updated = postPayment(db.drawdowns[index], {
      periodNo: num(payload.periodNo, "Periode", { min: 1, integer: true }),
      valueDate: isoDate(payload.valueDate ?? businessToday(), "Tanggal bayar"),
      amount: optionalNum(payload.amount, "Nominal bayar", { min: 1 }),
      actor: opts.actor ?? "ui",
    });
    db.drawdowns[index] = updated;
    return drawdownView(updated, db);
  });
}

export function applyRefloat(id: string, payload: Record<string, unknown>, opts: { actor?: string } = {}): DrawdownView {
  return mutate((db) => {
    const index = db.drawdowns.findIndex((d) => d.id === id || d.externalRef === id || d.reference === id);
    if (index < 0) throw notFound("Drawdown tidak ditemukan.");
    const updated = refloat(db.drawdowns[index], {
      effectiveDate: isoDate(payload.effectiveDate, "Tanggal efektif"),
      baseRatePct: num(payload.baseRatePct, "Base rate", { min: 0 }),
      marginPct: num(payload.marginPct, "Margin", { min: 0 }),
      reason: text(payload.reason, "Alasan", { max: 240 }),
      actor: opts.actor ?? "ui",
    });
    db.drawdowns[index] = updated;
    return drawdownView(updated, db);
  });
}

export function applyRestructure(id: string, payload: Record<string, unknown>, opts: { actor?: string } = {}): DrawdownView {
  return mutate((db) => {
    const index = db.drawdowns.findIndex((d) => d.id === id || d.externalRef === id || d.reference === id);
    if (index < 0) throw notFound("Drawdown tidak ditemukan.");
    const supplied = (payload.newRate ?? {}) as Record<string, unknown>;
    const rateType = String(supplied.type ?? payload.newRateType ?? "FIXED") === "FLOATING" ? "FLOATING" : "FIXED";
    const newRate: RateConfig =
      rateType === "FLOATING"
        ? {
            type: "FLOATING",
            baseRatePct: num(supplied.baseRatePct ?? payload.newBaseRatePct, "Base rate baru", { min: 0 }),
            marginPct: num(supplied.marginPct ?? payload.newMarginPct, "Margin baru", { min: 0 }),
            fixedRatePct: 0,
          }
        : {
            type: "FIXED",
            baseRatePct: 0,
            marginPct: 0,
            fixedRatePct: num(supplied.fixedRatePct ?? payload.newFixedRatePct, "Fixed rate baru", { min: 0 }),
          };
    const updated = restructure(db.drawdowns[index], {
      effectiveDate: isoDate(payload.effectiveDate, "Tanggal efektif"),
      newTenorMonths: optionalNum(payload.newTenorMonths, "Tenor baru", { min: 1, integer: true }),
      additionalTenorMonths: optionalNum(payload.additionalTenorMonths, "Tambahan tenor", { min: 0, integer: true }),
      newRate,
      graceMonths: optionalNum(payload.graceMonths, "Grace baru", { min: 0, integer: true }),
      graceMode: (String(payload.graceMode ?? "INTEREST_ONLY") as GraceMode),
      capitalizeGraceInterest: Boolean(payload.capitalizeGraceInterest ?? false),
      amortization: (String(payload.amortization ?? "EFFECTIVE") as Amortization),
      interestFrequency: (String(payload.interestFrequency ?? "MONTHLY") as InterestFrequency),
      principalFrequency: (String(payload.principalFrequency ?? "MONTHLY") as PrincipalFrequency),
      reason: text(payload.reason, "Alasan", { max: 240 }),
      actor: opts.actor ?? "ui",
    });
    db.drawdowns[index] = updated;
    return drawdownView(updated, db);
  });
}

export function applyStandstill(id: string, payload: Record<string, unknown>, opts: { actor?: string } = {}): DrawdownView {
  return mutate((db) => {
    const index = db.drawdowns.findIndex((d) => d.id === id || d.externalRef === id || d.reference === id);
    if (index < 0) throw notFound("Drawdown tidak ditemukan.");
    const updated = standstill(db.drawdowns[index], {
      effectiveDate: isoDate(payload.effectiveDate, "Tanggal efektif"),
      months: num(payload.months, "Durasi standstill", { min: 1, integer: true }),
      capitalizeInterest: Boolean(payload.capitalizeInterest),
      reason: text(payload.reason, "Alasan", { max: 240 }),
      actor: opts.actor ?? "ui",
    });
    db.drawdowns[index] = updated;
    return drawdownView(updated, db);
  });
}

export function applyWriteOff(id: string, payload: Record<string, unknown>, opts: { actor?: string } = {}): DrawdownView {
  return mutate((db) => {
    const index = db.drawdowns.findIndex((d) => d.id === id || d.externalRef === id || d.reference === id);
    if (index < 0) throw notFound("Drawdown tidak ditemukan.");
    const updated = writeOff(db.drawdowns[index], {
      effectiveDate: isoDate(payload.effectiveDate, "Tanggal efektif"),
      amount: optionalNum(payload.amount, "Nominal write-off", { min: 1 }),
      reason: text(payload.reason, "Alasan", { max: 240 }),
      actor: opts.actor ?? "ui",
    });
    db.drawdowns[index] = updated;
    return drawdownView(updated, db);
  });
}

export function deriveRowStatus(row: { dueDate: string; totalDue: number; paidPrincipal: number; paidInterest: number; status: string }, asOf: string) {
  if (row.status === "PAID" || row.status === "CANCELLED") return row.status;
  const paid = row.paidPrincipal + row.paidInterest;
  if (row.dueDate < asOf && paid < row.totalDue) return "OVERDUE";
  if (paid > 0 && paid < row.totalDue) return "PARTIAL";
  return "PENDING";
}

export function drawdownView(input: Drawdown, db = readDB(), asOf = businessToday()): DrawdownView {
  const rows = input.schedule.map((r) => ({ ...r, status: deriveRowStatus(r, asOf) as Drawdown["schedule"][number]["status"] }));
  const facility = db.facilities.find((f) => f.id === input.facilityId);
  const totalPrincipal = rows.reduce((s, r) => s + r.principalDue, 0);
  const totalInterest = rows.reduce((s, r) => s + r.interestDue, 0) + input.capitalizedAmount;
  const totalFees = rows.reduce((s, r) => s + r.feeDue, 0) + input.fees.provisionFee + input.fees.adminFee + input.fees.insuranceFee;
  const totalDue = rows.reduce((s, r) => s + r.totalDue, 0);
  const paidP = rows.reduce((s, r) => s + r.paidPrincipal, 0);
  const paidI = rows.reduce((s, r) => s + r.paidInterest, 0);
  const outstanding = outstandingOf(input);
  const pendingRows = rows.filter((r) => r.status !== "PAID" && r.status !== "CANCELLED" && r.totalDue > r.paidPrincipal + r.paidInterest);
  const next = pendingRows[0];
  const overdueAmount = pendingRows
    .filter((r) => r.dueDate < asOf)
    .reduce((s, r) => s + Math.max(0, r.totalDue - r.paidPrincipal - r.paidInterest), 0);
  const last = [...rows].reverse().find((r) => r.status !== "CANCELLED");
  let status: DrawdownStatus = input.status;
  if (status === "STANDSTILL" && input.standstillUntil && input.standstillUntil <= asOf) status = "ACTIVE";
  if (status !== "WRITTEN_OFF" && outstanding <= 0 && rows.length > 0) status = "CLOSED";
  const summary: ScheduleSummary = {
    principal: input.originalPrincipal + input.capitalizedAmount,
    originalAmount: input.originalPrincipal,
    capitalizedInterest: input.capitalizedAmount,
    totalPrincipal,
    totalInterest,
    totalFees,
    totalDue,
    paidPrincipal: paidP,
    paidInterest: paidI,
    outstanding,
    periods: rows.length,
    gracePeriods: rows.filter((r) => r.note?.startsWith("Grace") || r.note?.startsWith("Full moratorium")).length,
    firstDueDate: rows[0]?.dueDate,
    lastDueDate: last?.dueDate,
    effectiveRatePct: effectiveRatePct(input.rate),
    balloonAmount: Math.round((input.originalPrincipal + input.capitalizedAmount) * (input.scheduleConfig.balloonPct / 100)),
    nextDueDate: next?.dueDate,
    nextDueAmount: next ? Math.max(0, next.totalDue - next.paidPrincipal - next.paidInterest) : 0,
    overdueAmount,
  };
  return { ...input, schedule: rows, facility, summary, status };
}

export function simulate(payload: Record<string, unknown>): { summary: ScheduleSummary; schedule: Drawdown["schedule"] } {
  const amount = num(payload.amount, "Nominal", { min: 1 });
  const valueDate = isoDate(payload.valueDate, "Value date");
  const rate = normalizeRate(payload);
  const config = normalizeSchedule(payload.scheduleConfig as Record<string, unknown> | undefined);
  const profitSharing = normalizeProfitSharing(payload.profitSharing);
  const result = buildSchedule({
    principal: amount,
    valueDate,
    rate,
    config,
    akadType: akad(payload.akadType ?? "KONVENSIONAL"),
    profitSharing,
  });
  return {
    summary: { ...result.summary, outstanding: result.summary.principal },
    schedule: result.rows,
  };
}

export function portfolioReport(): PortfolioRow[] {
  const db = readDB();
  return db.facilities.map((facility) => {
    const summary = facilitySummary(db, facility);
    const draws = db.drawdowns.filter((d) => d.facilityId === facility.id);
    const rateTotal = draws.reduce((s, d) => s + effectiveRatePct(d.rate) * outstandingOf(d), 0);
    const outstanding = draws.reduce((s, d) => s + outstandingOf(d), 0);
    return {
      facility: summary,
      borrowerName: facility.borrowerName,
      activeDrawdowns: draws.filter((d) => ["ACTIVE", "STANDSTILL"].includes(d.status)).length,
      writtenOff: draws.reduce((s, d) => s + d.writtenOffPrincipal, 0),
      standstill: draws.filter((d) => d.status === "STANDSTILL").length,
      restructured: draws.reduce((s, d) => s + d.restructuredCount, 0),
      weightedRatePct: outstanding > 0 ? Math.round((rateTotal / outstanding) * 100) / 100 : 0,
    };
  });
}

export function maturityReport(asOf = businessToday()): MaturityReport {
  const db = readDB();
  const buckets: ReportBucket[] = [
    { label: "0–30 hari", from: 0, to: 30, amount: 0, drawdowns: 0 },
    { label: "31–90 hari", from: 31, to: 90, amount: 0, drawdowns: 0 },
    { label: "91–180 hari", from: 91, to: 180, amount: 0, drawdowns: 0 },
    { label: "181–365 hari", from: 181, to: 365, amount: 0, drawdowns: 0 },
    { label: ">365 hari", from: 366, amount: 0, drawdowns: 0 },
  ];
  for (const d of db.drawdowns) {
    const outstanding = outstandingOf(d);
    if (outstanding <= 0 || d.status === "WRITTEN_OFF" || d.status === "CLOSED") continue;
    const last = [...d.schedule].reverse().find((r) => r.status !== "CANCELLED");
    if (!last) continue;
    const days = Math.max(0, daysBetween(asOf, last.dueDate));
    const bucket = buckets.find((b) => days >= b.from && (b.to === undefined || days <= b.to)) ?? buckets[buckets.length - 1];
    bucket.amount += outstanding;
    bucket.drawdowns += 1;
  }
  return { buckets, total: buckets.reduce((s, b) => s + b.amount, 0) };
}

export function cashflowReport(months = 12, asOf = businessToday()): CashflowReport {
  const db = readDB();
  const start = `${asOf.slice(0, 7)}-01`;
  const end = addMonths(start, Math.max(1, Math.min(36, months)));
  const map = new Map<string, CashflowPoint>();
  for (const d of db.drawdowns) {
    if (d.status === "WRITTEN_OFF" || d.status === "CLOSED") continue;
    for (const r of d.schedule) {
      if (r.status === "CANCELLED" || r.status === "PAID") continue;
      if (r.dueDate < start || r.dueDate >= end) continue;
      const key = monthKey(r.dueDate);
      const point = map.get(key) ?? { month: key, label: monthLabel(key), principal: 0, interest: 0, total: 0 };
      point.principal += Math.max(0, r.principalDue - r.paidPrincipal);
      point.interest += Math.max(0, r.interestDue - r.paidInterest);
      point.total = point.principal + point.interest;
      map.set(key, point);
    }
  }
  const points: CashflowPoint[] = [];
  for (let i = 0; i < months; i += 1) {
    const key = monthKey(addMonths(start, i));
    points.push(map.get(key) ?? { month: key, label: monthLabel(key), principal: 0, interest: 0, total: 0 });
  }
  const totals = points.reduce(
    (acc, p) => ({ principal: acc.principal + p.principal, interest: acc.interest + p.interest, total: acc.total + p.total }),
    { principal: 0, interest: 0, total: 0 },
  );
  return { months: points, totals };
}

export function dueReport(days = 30, asOf = businessToday()): DueRow[] {
  const db = readDB();
  const end = addDays(asOf, Math.max(1, Math.min(365, days)));
  const rows: DueRow[] = [];
  for (const d of db.drawdowns) {
    if (d.status === "WRITTEN_OFF" || d.status === "CLOSED") continue;
    const facility = db.facilities.find((f) => f.id === d.facilityId);
    for (const r of d.schedule) {
      if (r.status === "CANCELLED" || r.status === "PAID") continue;
      const remaining = Math.max(0, r.totalDue - r.paidPrincipal - r.paidInterest);
      if (remaining <= 0) continue;
      if (r.dueDate <= end) {
        rows.push({
          facilityId: d.facilityId,
          facilityName: facility?.contractType ? `${facility.contractType} ${facility.id}` : d.facilityId,
          borrowerName: facility?.borrowerName ?? "-",
          drawdownId: d.id,
          drawdownRef: d.reference,
          periodNo: r.periodNo,
          dueDate: r.dueDate,
          daysToDue: daysBetween(asOf, r.dueDate),
          principal: Math.max(0, r.principalDue - r.paidPrincipal),
          interest: Math.max(0, r.interestDue - r.paidInterest),
          remaining,
          status: r.dueDate < asOf ? "OVERDUE" : "UPCOMING",
        });
      }
    }
  }
  return rows.sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));
}

export function lifecycleReport(): LifecycleEntry[] {
  const db = readDB();
  const entries: LifecycleEntry[] = [];
  for (const d of db.drawdowns) {
    const facility = db.facilities.find((f) => f.id === d.facilityId);
    for (const e of d.events) {
      if (["REFLOAT", "RESTRUCTURE", "STANDSTILL", "WRITE_OFF"].includes(e.type)) {
        entries.push({
          drawdownId: d.id,
          drawdownRef: d.reference,
          facilityId: d.facilityId,
          borrowerName: facility?.borrowerName ?? "-",
          type: e.type,
          effectiveDate: e.effectiveDate,
          reason: e.reason,
          at: e.at,
          payload: e.payload,
        });
      }
    }
  }
  return entries.sort((a, b) => (a.at < b.at ? 1 : -1));
}

export function scheduleCsv(drawdown: DrawdownView): string {
  const header = [
    "Periode",
    "Mulai",
    "Jatuh tempo",
    "Hari",
    "Pokok awal",
    "Pokok",
    "Bunga/Margin",
    "Total",
    "Sisa pokok",
    "Rate",
    "Status",
    "Dibayar pokok",
    "Dibayar bunga",
    "Tanggal bayar",
    "Catatan",
  ];
  const rows = drawdown.schedule.map((r) => [
    r.periodNo,
    r.startDate,
    r.dueDate,
    r.days,
    r.openingPrincipal,
    r.principalDue,
    r.interestDue,
    r.totalDue,
    r.closingPrincipal,
    r.effectiveRatePct,
    r.status,
    r.paidPrincipal,
    r.paidInterest,
    r.paidDate ?? "",
    r.note ?? "",
  ]);
  return toCsv(header, rows);
}

export function toCsv(headers: string[], rows: Array<Array<string | number>>): string {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n");
}

// --------------------------------------------------------------- integration
export function mapLimitBooking(
  payload: Record<string, unknown>,
  opts: { actor?: string; idempotencyKey?: string } = {},
): { facility: FacilitySummary; idempotent: boolean } {
  const facilityId = text(payload.facilityId, "facilityId", { max: 120 });
  const rateType = String(payload.rateType ?? "FIXED") === "FLOATING" ? "FLOATING" : "FIXED";
  const ratePct = num(payload.ratePct ?? 0, "ratePct", { min: 0 });
  const rate: RateConfig =
    rateType === "FLOATING"
      ? {
          type: "FLOATING",
          baseRatePct: num(payload.baseRatePct ?? ratePct, "baseRatePct", { min: 0 }),
          marginPct: num(payload.marginPct ?? 0, "marginPct", { min: 0 }),
          fixedRatePct: 0,
        }
      : { type: "FIXED", baseRatePct: 0, marginPct: 0, fixedRatePct: ratePct };
  const tenorMonths = num(payload.tenorMonths ?? 12, "tenorMonths", { min: 1, integer: true });
  const graceMonths = num(payload.gracePeriodMonths ?? 0, "gracePeriodMonths", { min: 0, integer: true });
  const defaultSchedule: ScheduleConfig = {
    ...DEFAULT_SCHEDULE,
    tenorMonths,
    graceMonths,
    principalFrequency: "MONTHLY",
    amortization: "EFFECTIVE",
  };
  return createFacility(
    {
      externalRef: payload.externalRef ?? `LOS:${facilityId}`,
      borrowerName: payload.borrowerName ?? payload.facilityName ?? facilityId,
      borrowerRef: payload.borrowerRef,
      applicationCode: payload.applicationCode,
      contractType: payload.contractType ?? "TERM_LOAN",
      akadType: payload.akadType ?? "KONVENSIONAL",
      limitAmount: payload.amount,
      effectiveFrom: payload.effectiveFrom,
      availabilityEndDate: payload.availabilityEndDate ?? payload.expiry,
      rate,
      defaultSchedule,
    },
    { actor: opts.actor ?? "LOS", idempotencyKey: opts.idempotencyKey },
  );
}

export function mapDisbursement(
  payload: Record<string, unknown>,
  opts: { actor?: string; idempotencyKey?: string } = {},
): { drawdown: DrawdownView; idempotent: boolean } {
  const txnRef = text(payload.txnRef, "txnRef", { max: 120 });
  const limitRef = text(payload.limitRef, "limitRef", { max: 160 });
  const db = readDB();
  const facility = findFacility(db, limitRef);
  if (!facility) {
    throw notFound(`Fasilitas LMS untuk limitRef ${limitRef} tidak ditemukan. Pastikan LIMIT_BOOKING sudah diproses.`);
  }
  return createDrawdown(
    facility.id,
    {
      externalRef: `LOS:${txnRef}`,
      reference: txnRef,
      amount: payload.amount,
      valueDate: payload.valueDate,
      tenorMonths: payload.tenorMonths,
      referenceNote: payload.beneficiary,
    },
    { actor: opts.actor ?? "LOS", idempotencyKey: opts.idempotencyKey },
  );
}

export function reportPortfolioCsv(): string {
  const rows = portfolioReport();
  return toCsv(
    ["Fasilitas", "Debitur", "Plafon", "Utilisasi", "Tersedia", "Outstanding", "Tranche", "Aktif", "Standstill", "Write-off", "Rate rata-rata"],
    rows.map((r) => [
      r.facility.id,
      r.borrowerName,
      r.facility.limitAmount,
      r.facility.utilized,
      r.facility.available,
      r.facility.outstandingPrincipal,
      r.facility.drawdownCount,
      r.activeDrawdowns,
      r.standstill,
      r.writtenOff,
      r.weightedRatePct,
    ]),
  );
}

export function reportMaturityCsv(): string {
  const report = maturityReport();
  return toCsv(["Bucket", "Outstanding", "Jumlah drawdown"], report.buckets.map((b) => [b.label, b.amount, b.drawdowns]));
}

export function reportCashflowCsv(months = 12): string {
  const report = cashflowReport(months);
  return toCsv(["Bulan", "Label", "Pokok", "Bunga", "Total"], report.months.map((p) => [p.month, p.label, p.principal, p.interest, p.total]));
}

export function reportDueCsv(days = 30): string {
  return toCsv(
    ["Fasilitas", "Debitur", "Drawdown", "Periode", "Jatuh tempo", "Hari", "Pokok", "Bunga", "Sisa", "Status"],
    dueReport(days).map((r) => [
      r.facilityId,
      r.borrowerName,
      r.drawdownRef,
      r.periodNo,
      r.dueDate,
      r.daysToDue,
      r.principal,
      r.interest,
      r.remaining,
      r.status,
    ]),
  );
}

export function reportLifecycleCsv(): string {
  return toCsv(
    ["Drawdown", "Fasilitas", "Debitur", "Tipe", "Tanggal efektif", "Alasan", "Waktu"],
    lifecycleReport().map((e) => [e.drawdownRef, e.facilityId, e.borrowerName, e.type, e.effectiveDate ?? "", e.reason ?? "", e.at]),
  );
}

export function countDrawdowns(): number {
  return readDB().drawdowns.length;
}

export function countFacilities(): number {
  return readDB().facilities.length;
}
