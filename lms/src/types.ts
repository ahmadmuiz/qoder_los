export type ISODate = string;

export type RateType = "FIXED" | "FLOATING";
export type DayCountBasis = "ACT_360" | "ACT_365" | "THIRTY_360";
export type InterestFrequency = "MONTHLY" | "QUARTERLY" | "SEMI_ANNUAL" | "ANNUAL";
export type PrincipalFrequency = InterestFrequency | "BULLET";
export type Amortization = "ANNUITY" | "EFFECTIVE" | "FLAT" | "BULLET";
export type GraceMode = "INTEREST_ONLY" | "FULL_MORATORIUM";
export type AkadType = "KONVENSIONAL" | "MURABAHAH" | "MUSYARAKAH" | "MUDHARABAH" | "IJARAH";
export type DrawdownStatus = "ACTIVE" | "STANDSTILL" | "WRITTEN_OFF" | "CLOSED";
export type ScheduleRowStatus = "PENDING" | "PARTIAL" | "PAID" | "CANCELLED" | "OVERDUE";
export type EventType =
  | "FACILITY_CREATED"
  | "DRAWDOWN_CREATED"
  | "PAYMENT"
  | "REFLOAT"
  | "RESTRUCTURE"
  | "STANDSTILL"
  | "WRITE_OFF"
  | "INTEGRATION_LIMIT"
  | "INTEGRATION_DISBURSEMENT";

export type DayCountBasisValue = DayCountBasis | string;

export interface RateConfig {
  type: RateType;
  baseRatePct: number;
  marginPct: number;
  fixedRatePct: number;
}

export interface ScheduleConfig {
  dayCountBasis: DayCountBasis;
  interestFrequency: InterestFrequency;
  principalFrequency: PrincipalFrequency;
  amortization: Amortization;
  tenorMonths: number;
  graceMonths: number;
  graceMode: GraceMode;
  capitalizeGraceInterest: boolean;
  balloonPct: number;
  firstDueDate?: ISODate;
}

export interface Fees {
  provisionFee: number;
  adminFee: number;
  insuranceFee: number;
}

export interface ProfitSharing {
  bankRatioPct: number;
  projectedProfitPerPeriod: number[];
}

export interface ScheduleRow {
  periodNo: number;
  startDate: ISODate;
  dueDate: ISODate;
  days: number;
  openingPrincipal: number;
  principalDue: number;
  interestDue: number;
  feeDue: number;
  totalDue: number;
  closingPrincipal: number;
  effectiveRatePct: number;
  baseRatePct: number;
  marginPct: number;
  status: ScheduleRowStatus;
  paidPrincipal: number;
  paidInterest: number;
  paidDate?: ISODate;
  accruedInterest?: number;
  note?: string;
}

export interface Payment {
  id: string;
  periodNo: number;
  valueDate: ISODate;
  amount: number;
  principal: number;
  interest: number;
  actor: string;
  createdAt: string;
}

export interface LmsEvent {
  id: string;
  at: string;
  type: EventType;
  effectiveDate?: ISODate;
  actor: string;
  reason?: string;
  payload?: Record<string, unknown>;
}

export interface Facility {
  id: string;
  externalRef: string;
  borrowerName: string;
  borrowerRef?: string;
  applicationCode?: string;
  contractType: string;
  akadType: AkadType;
  currency: "IDR";
  limitAmount: number;
  effectiveFrom: ISODate;
  availabilityEndDate: ISODate;
  rate: RateConfig;
  defaultSchedule: ScheduleConfig;
  status: "ACTIVE" | "CLOSED";
  createdAt: string;
  updatedAt: string;
  events: LmsEvent[];
}

export interface RateChange {
  effectiveDate: ISODate;
  baseRatePct: number;
  marginPct: number;
  fixedRatePct: number;
  reason: string;
  at: string;
}

export interface Drawdown {
  id: string;
  facilityId: string;
  externalRef: string;
  reference: string;
  akadType: AkadType;
  amount: number;
  valueDate: ISODate;
  fees: Fees;
  rate: RateConfig;
  scheduleConfig: ScheduleConfig;
  profitSharing?: ProfitSharing;
  originalPrincipal: number;
  capitalizedAmount: number;
  writtenOffPrincipal: number;
  outstandingPrincipal: number;
  status: DrawdownStatus;
  standstillUntil?: ISODate;
  schedule: ScheduleRow[];
  rateChanges: RateChange[];
  refloatCount: number;
  restructuredCount: number;
  payments: Payment[];
  events: LmsEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface ScheduleSummary {
  principal: number;
  originalAmount: number;
  capitalizedInterest: number;
  totalPrincipal: number;
  totalInterest: number;
  totalFees: number;
  totalDue: number;
  paidPrincipal: number;
  paidInterest: number;
  outstanding: number;
  periods: number;
  gracePeriods: number;
  firstDueDate?: ISODate;
  lastDueDate?: ISODate;
  effectiveRatePct: number;
  balloonAmount: number;
  nextDueDate?: ISODate;
  nextDueAmount: number;
  overdueAmount: number;
}

export interface DrawdownView extends Drawdown {
  facility?: Facility;
  summary: ScheduleSummary;
  status: DrawdownStatus;
}

export interface FacilitySummary extends Facility {
  utilized: number;
  available: number;
  outstandingPrincipal: number;
  drawdownCount: number;
  currencyLabel: "IDR";
}

export interface DB {
  meta: {
    version: number;
    createdAt: string;
    updatedAt: string;
  };
  sequences: Record<string, number>;
  facilities: Facility[];
  drawdowns: Drawdown[];
  idempotency: Array<{ key: string; kind: string; refId: string; createdAt: string }>;
}

export interface ReportBucket {
  label: string;
  from: number;
  to?: number;
  amount: number;
  drawdowns: number;
}

export interface CashflowPoint {
  month: string;
  label: string;
  principal: number;
  interest: number;
  total: number;
}

export interface LifecycleEntry {
  drawdownId: string;
  drawdownRef: string;
  facilityId: string;
  borrowerName: string;
  type: EventType;
  effectiveDate?: ISODate;
  reason?: string;
  at: string;
  payload?: Record<string, unknown>;
}
