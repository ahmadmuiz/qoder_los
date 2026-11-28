export type Role =
  | "ADMIN"
  | "RM"
  | "ANALYST"
  | "CREDIT_HEAD"
  | "COMMITTEE"
  | "LEGAL"
  | "OPS"
  | "COMPLIANCE"
  | "AUDITOR";

export type Segment = "CORPORATE" | "SOE" | "MUNICIPAL";

export type LegalForm = "PT" | "PT_TBK" | "PERUM" | "PERUMDA" | "BUMD" | "KOPERASI" | "YAYASAN" | "PEMERINTAH";
export type OwnershipType = "BUMN" | "BUMD" | "SWASTA_NASIONAL" | "SWASTA_ASING" | "PEMERINTAH" | "CAMPURAN";
export type DebtorCategory = "KORPORASI" | "MENENGAH" | "KECIL" | "PEMERINTAH";
export type BusinessScale = "BESAR" | "MENENGAH" | "KECIL";
export type BorrowerStatus = "PROSPECT" | "ACTIVE" | "INACTIVE";
export type FinancingCategory = "MODAL_KERJA" | "INVESTASI" | "PROYEK" | "TRADE_FINANCE";
export type ContractType = "KMK" | "KI" | "PROJECT_FINANCE" | "BG" | "LC" | "OD" | "SYNDICATION";
export type FinancingScheme = "CONVENTIONAL" | "SYARIAH";
export type AkadType = "MURABAHAH" | "MUDHARABAH" | "MUSYARAKAH" | "IJARAH";
export type ShareholderType = "INDIVIDU" | "BADAN_HUKUM" | "PEMERINTAH";

export interface Shareholder {
  name: string;
  type: ShareholderType;
  ownershipPct: number;
  country: string;
  controller: boolean;
}

export type ProductCode =
  | "TERM_LOAN"
  | "WORKING_CAPITAL"
  | "PROJECT_FINANCE"
  | "BANK_GUARANTEE"
  | "LC"
  | "OD";

export type AppStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "CREDIT_REVIEW"
  | "READY_FOR_APPROVAL"
  | "IN_APPROVAL"
  | "RETURNED"
  | "REJECTED"
  | "APPROVED"
  | "LEGAL_BINDING"
  | "LIMIT_ESTABLISHED"
  | "CLOSED"
  | "CANCELLED";

export type PipelineStage = "PROSPECT" | "QUALIFIED" | "PROPOSAL" | "NEGOTIATION" | "WON" | "LOST";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  unit: string;
  segments: Segment[];
  approvalLimit?: number;
  active: boolean;
}

export interface Borrower {
  id: string;
  name: string;
  groupName: string;
  groupCode?: string;
  segment: Segment;
  sector: string;
  npwp: string;
  city: string;
  relationshipSince: string;
  externalRating: string;
  kycStatus: "VERIFIED" | "PENDING" | "EXPIRED";
  groupExposure: number;
  apbdRegion?: string;
  legalForm: LegalForm;
  ownershipType: OwnershipType;
  status: BorrowerStatus;
  debtorCategory: DebtorCategory;
  businessScale: BusinessScale;
  goPublic: boolean;
  industryCode: string;
  industryName: string;
  establishmentDate: string;
  nib: string;
  phone: string;
  email: string;
  address: string;
  province: string;
  postalCode: string;
  shareholders: Shareholder[];
}

export interface Opportunity {
  id: string;
  code: string;
  borrowerId: string;
  segment: Segment;
  product: ProductCode;
  expectedAmount: number;
  currency: "IDR";
  stage: PipelineStage;
  probability: number;
  ownerId: string;
  source: string;
  targetCloseDate: string;
  notes: string;
  projectName: string;
  projectLocation: string;
  projectValue: number;
  projectOwner: string;
  projectStartDate?: string;
  projectEndDate?: string;
  fundingSource: string;
  financingCategory: FinancingCategory;
  contractType: ContractType;
  financingScheme: FinancingScheme;
  akadType?: AkadType;
  isTakeOver: boolean;
  isRestructuring: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RatingFactor {
  name: string;
  weight: number;
  score: number; // 1 (best) .. 5 (worst)
  note: string;
}

export interface RiskRating {
  score: number;
  grade: number; // 1 best .. 10 worst
  band: "STRONG" | "SATISFACTORY" | "WATCH" | "SUBSTANDARD";
  factors: RatingFactor[];
  assessedBy: string;
  assessedAt: string;
}

export interface Facility {
  id: string;
  applicationId: string;
  product: ProductCode;
  transactionNo: number;
  isMain: boolean;
  name: string;
  amount: number;
  currency: "IDR";
  tenorMonths: number;
  rateType: "FIXED" | "FLOATING";
  ratePct: number;
  purpose: string;
  contractType: ContractType;
  financingCategory: FinancingCategory;
  financingScheme: FinancingScheme;
  akadType?: AkadType;
  availabilityMonths: number;
  gracePeriodMonths: number;
  drawdownStartDate?: string;
  targetDisbursementDate?: string;
  insuranceRequired: boolean;
  insuranceProvider?: string;
  insuranceCoveragePct?: number;
  subLimitOf?: string;
}

export interface DocumentItem {
  id: string;
  applicationId: string;
  templateCode: string;
  name: string;
  category: "KYC" | "FINANCIAL" | "LEGAL" | "COLLATERAL" | "MUNICIPAL" | "CP";
  mandatory: boolean;
  stage: "INTAKE" | "CREDIT" | "LEGAL" | "DISBURSEMENT";
  status: "MISSING" | "RECEIVED" | "VERIFIED" | "REJECTED";
  fileName?: string;
  uploadedBy?: string;
  uploadedAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  remarks?: string;
  expiresAt?: string;
}

export interface FinancialPeriod {
  id: string;
  borrowerId: string;
  year: number;
  audited: boolean;
  revenue: number;
  ebitda: number;
  netIncome: number;
  totalDebt: number;
  equity: number;
  currentAssets: number;
  currentLiabilities: number;
  interestExpense: number;
  debtService: number;
}

export interface Collateral {
  id: string;
  applicationId: string;
  type: "TANAH_BANGUNAN" | "RECEIVABLE_APBD" | "CASH" | "CORPORATE_GUARANTEE" | "EQUIPMENT";
  description: string;
  owner: string;
  appraisalValue: number;
  appraisalDate: string;
  appraiser: string;
  coveragePct: number; // haircut-adjusted cover
}

export interface ApprovalStep {
  id: string;
  applicationId: string;
  cycle: number;
  seq: number;
  title: string;
  role: Role;
  requiredSignatures: number;
  status: "PENDING" | "APPROVED" | "REJECTED" | "RETURNED" | "CANCELLED";
  slaHours: number;
  dueAt: string;
  startedAt?: string;
  completedAt?: string;
}

export interface ApprovalDecision {
  id: string;
  stepId: string;
  applicationId: string;
  userId: string;
  actingForUserId?: string;
  decision: "APPROVE" | "REJECT" | "RETURN";
  comment: string;
  signatureRef: string;
  at: string;
}

export interface ConditionItem {
  id: string;
  applicationId: string;
  type: "CP" | "COVENANT";
  text: string;
  mandatory: boolean;
  status: "OPEN" | "SATISFIED" | "WAIVED";
  satisfiedBy?: string;
  satisfiedAt?: string;
  evidence?: string;
}

export interface LegalBinding {
  id: string;
  applicationId: string;
  agreementType: string;
  docNo?: string;
  notary?: string;
  stampDuty: boolean;
  signingDate?: string;
  status: "PENDING" | "DRAFTED" | "SIGNED" | "REGISTERED";
  notes: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface LimitRecord {
  id: string;
  applicationId: string;
  facilityId: string;
  facilityName: string;
  transactionNo: number;
  isMain: boolean;
  contractType: ContractType;
  financingScheme: FinancingScheme;
  akadType?: AkadType;
  currency: "IDR";
  approvedAmount: number;
  utilized: number;
  outstandingPrincipal: number;
  effectiveFrom: string;
  firstDrawdownDate?: string;
  availabilityEndDate?: string;
  targetDisbursementDate?: string;
  gracePeriodMonths: number;
  targetUtilizationPct: number;
  expiryDate: string;
  status: "PROPOSED" | "ACTIVE" | "SUSPENDED" | "EXPIRED";
  lmsRef?: string;
  insuranceRequired: boolean;
  insuranceProvider?: string;
  insuranceCoveragePct?: number;
  notes?: string;
  bookedBy?: string;
  bookedAt?: string;
}

export interface Disbursement {
  id: string;
  applicationId: string;
  limitId: string;
  reference: string;
  amount: number;
  valueDate: string;
  method: "TRANSFER" | "RTGS" | "SKBDN";
  beneficiaryName: string;
  beneficiaryAccount: string;
  beneficiaryBank: string;
  status: "REQUESTED" | "CHECKED" | "APPROVED" | "SENT" | "ACKNOWLEDGED" | "FAILED" | "REJECTED";
  requestedBy: string;
  checkedBy?: string;
  approvedBy?: string;
  lmsTxnId?: string;
  lmsScheduleUrl?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type OutboxKind = "LIMIT_BOOKING" | "LIMIT_UPDATE" | "DISBURSEMENT";

export interface OutboxMessage {
  id: string;
  kind: OutboxKind;
  refId: string;
  applicationId: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: "QUEUED" | "SENT" | "ACKED" | "FAILED";
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  kind: "TASK" | "INFO" | "SLA" | "DOCUMENT" | "SYSTEM";
  title: string;
  body: string;
  link?: string;
  read: boolean;
  at: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  action: string;
  entity: string;
  entityId: string;
  summary: string;
  before?: string;
  after?: string;
}

export interface Delegation {
  id: string;
  delegatorId: string;
  delegateId: string;
  scope: "APPROVAL" | "LIMIT" | "DISBURSEMENT" | "ALL";
  maxAmount: number;
  from: string;
  to: string;
  reason: string;
  active: boolean;
  approvedBy?: string;
}

export interface DoaStepTemplate {
  role: Role;
  title: string;
  signatures: number;
  slaHours: number;
}

export interface DoaRule {
  id: string;
  segment: Segment | "ALL";
  amountFrom: number;
  amountTo: number;
  minGrade?: number;
  steps: DoaStepTemplate[];
  requiresCompliance: boolean;
  note: string;
}

export interface DocTemplate {
  id: string;
  code: string;
  name: string;
  segment: Segment | "ALL";
  category: DocumentItem["category"];
  stage: DocumentItem["stage"];
  mandatory: boolean;
  description: string;
}

export interface Application {
  id: string;
  code: string;
  opportunityId?: string;
  borrowerId: string;
  segment: Segment;
  product: ProductCode;
  purpose: string;
  requestedAmount: number;
  currency: "IDR";
  tenorMonths: number;
  pricingNote: string;
  projectName: string;
  projectLocation: string;
  projectValue: number;
  projectOwner: string;
  projectStartDate?: string;
  projectEndDate?: string;
  fundingSource: string;
  financingCategory: FinancingCategory;
  contractType: ContractType;
  financingScheme: FinancingScheme;
  akadType?: AkadType;
  isTakeOver: boolean;
  isRestructuring: boolean;
  status: AppStatus;
  ownerId: string;
  analystId?: string;
  submittedAt?: string;
  decidedAt?: string;
  cycle: number;
  rating?: RiskRating;
  memo?: {
    summary: string;
    strengths: string[];
    weaknesses: string[];
    mitigants: string[];
    recommendation: string;
    preparedBy: string;
    preparedAt: string;
  };
  committeeNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DB {
  meta: { version: number; seededAt: string };
  users: User[];
  borrowers: Borrower[];
  opportunities: Opportunity[];
  applications: Application[];
  facilities: Facility[];
  documents: DocumentItem[];
  financials: FinancialPeriod[];
  collaterals: Collateral[];
  approvalSteps: ApprovalStep[];
  approvalDecisions: ApprovalDecision[];
  conditions: ConditionItem[];
  legalBindings: LegalBinding[];
  limits: LimitRecord[];
  disbursements: Disbursement[];
  outbox: OutboxMessage[];
  notifications: Notification[];
  audits: AuditEntry[];
  delegations: Delegation[];
  doaRules: DoaRule[];
  docTemplates: DocTemplate[];
  sequences: Record<string, number>;
}
