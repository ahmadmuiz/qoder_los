import type {
  Application,
  Borrower,
  Collateral,
  DocTemplate,
  DocumentItem,
  DoaRule,
  DoaStepTemplate,
  FinancialPeriod,
  RiskRating,
  Role,
  Segment,
} from "./types";

export interface Ratios {
  leverage: number;
  interestCover: number;
  ebitdaMargin: number;
  currentRatio: number;
  dscr: number;
  netMargin: number;
  revenue: number;
  ebitda: number;
  year: number;
  audited: boolean;
}

export function latestFinancials(financials: FinancialPeriod[], borrowerId: string): FinancialPeriod | undefined {
  return financials
    .filter((f) => f.borrowerId === borrowerId)
    .sort((a, b) => b.year - a.year)[0];
}

export function computeRatios(f: FinancialPeriod): Ratios {
  return {
    leverage: f.ebitda > 0 ? f.totalDebt / f.ebitda : 99,
    interestCover: f.interestExpense > 0 ? f.ebitda / f.interestExpense : 99,
    ebitdaMargin: f.revenue > 0 ? f.ebitda / f.revenue : 0,
    currentRatio: f.currentLiabilities > 0 ? f.currentAssets / f.currentLiabilities : 0,
    dscr: f.debtService > 0 ? f.ebitda / f.debtService : 99,
    netMargin: f.revenue > 0 ? f.netIncome / f.revenue : 0,
    revenue: f.revenue,
    ebitda: f.ebitda,
    year: f.year,
    audited: f.audited,
  };
}

function band(score: number): 1 | 2 | 3 | 4 | 5 {
  if (score <= 1) return 1;
  if (score <= 2) return 2;
  if (score <= 3) return 3;
  if (score <= 4) return 4;
  return 5;
}

const SECTOR_RISK: Record<string, number> = {
  Infrastruktur: 2,
  Energi: 3,
  Konstruksi: 4,
  Properti: 4,
  Perdagangan: 3,
  Manufaktur: 3,
  Agribisnis: 3,
  Pemerintahan: 1,
  Transportasi: 3,
  Kesehatan: 2,
};

export function scoreRisk(
  borrower: Borrower,
  financials: FinancialPeriod[],
  collaterals: Collateral[],
  assessedBy: string,
): RiskRating {
  const f = latestFinancials(financials, borrower.id);
  const r = f ? computeRatios(f) : null;

  const covPct = collaterals.reduce((s, c) => s + c.coveragePct, 0);
  const factors = [
    {
      name: "Financial leverage (Debt/EBITDA)",
      weight: 0.2,
      score: r ? band(r.leverage <= 1.5 ? 1 : r.leverage <= 2.5 ? 2 : r.leverage <= 3.5 ? 3 : r.leverage <= 4.5 ? 4 : 5) : 5,
      note: r ? `${r.leverage.toFixed(2)}x` : "No financials",
    },
    {
      name: "Interest coverage (EBITDA/Interest)",
      weight: 0.15,
      score: r ? band(r.interestCover >= 6 ? 1 : r.interestCover >= 4 ? 2 : r.interestCover >= 2.5 ? 3 : r.interestCover >= 1.5 ? 4 : 5) : 5,
      note: r ? `${r.interestCover.toFixed(2)}x` : "No financials",
    },
    {
      name: "Profitability (EBITDA margin)",
      weight: 0.15,
      score: r ? band(r.ebitdaMargin >= 0.25 ? 1 : r.ebitdaMargin >= 0.18 ? 2 : r.ebitdaMargin >= 0.12 ? 3 : r.ebitdaMargin >= 0.07 ? 4 : 5) : 5,
      note: r ? `${(r.ebitdaMargin * 100).toFixed(1)}%` : "No financials",
    },
    {
      name: "Liquidity (current ratio)",
      weight: 0.1,
      score: r ? band(r.currentRatio >= 2 ? 1 : r.currentRatio >= 1.5 ? 2 : r.currentRatio >= 1.2 ? 3 : r.currentRatio >= 1 ? 4 : 5) : 5,
      note: r ? `${r.currentRatio.toFixed(2)}x` : "No financials",
    },
    {
      name: "Collateral coverage (haircut-adjusted)",
      weight: 0.2,
      score: band(covPct >= 125 ? 1 : covPct >= 110 ? 2 : covPct >= 100 ? 3 : covPct >= 90 ? 4 : 5),
      note: `${covPct}% cover`,
    },
    {
      name: "Sector / industry risk",
      weight: 0.1,
      score: band(SECTOR_RISK[borrower.sector] ?? 3),
      note: borrower.sector,
    },
    {
      name: "Management & track record",
      weight: 0.1,
      score: band(borrower.kycStatus === "VERIFIED" ? (borrower.externalRating.startsWith("A") ? 1 : 2) : 4),
      note: `${borrower.externalRating}, since ${borrower.relationshipSince}`,
    },
  ];

  const weighted = factors.reduce((s, x) => s + x.score * x.weight, 0);
  const grade = Math.min(10, Math.max(1, Math.round(1 + ((weighted - 1) / 4) * 9)));
  const bandName: RiskRating["band"] = grade <= 3 ? "STRONG" : grade <= 5 ? "SATISFACTORY" : grade <= 7 ? "WATCH" : "SUBSTANDARD";

  return {
    score: Number(weighted.toFixed(2)),
    grade,
    band: bandName,
    factors,
    assessedBy,
    assessedAt: new Date().toISOString(),
  };
}

export function documentSummary(docs: DocumentItem[]) {
  const mandatory = docs.filter((d) => d.mandatory);
  const verified = mandatory.filter((d) => d.status === "VERIFIED");
  const blocking = mandatory.filter((d) => d.status !== "VERIFIED");
  return {
    total: docs.length,
    mandatoryTotal: mandatory.length,
    mandatoryVerified: verified.length,
    pct: mandatory.length ? Math.round((verified.length / mandatory.length) * 100) : 0,
    blocking,
  };
}

export function isMunicipalPublicDocsComplete(docs: DocumentItem[]): boolean {
  const required = docs.filter((d) => d.category === "MUNICIPAL" && d.mandatory);
  return required.length > 0 && required.every((d) => d.status === "VERIFIED");
}

/** Rules are data-driven: match most specific segment rule, then amount band, then escalation on grade. */
export function resolveApprovalMatrix(
  rules: DoaRule[],
  segment: Segment,
  amount: number,
  grade: number,
): DoaStepTemplate[][] {
  const eligible = rules.filter(
    (r) => (r.segment === segment || r.segment === "ALL") && amount >= r.amountFrom && amount < r.amountTo,
  );
  const rule =
    eligible.sort((a, b) => (a.segment === "ALL" ? 1 : 0) - (b.segment === "ALL" ? 1 : 0))[0] ??
    rules[rules.length - 1];

  const steps = rule.steps.map((s) => ({ ...s }));
  if ((segment === "MUNICIPAL" || rule.requiresCompliance) && !steps.some((s) => s.role === "COMPLIANCE")) {
    steps.push({ role: "COMPLIANCE", title: "Compliance Clearance", signatures: 1, slaHours: 16 });
  }
  if (grade >= 7 && !steps.some((s) => s.role === "COMMITTEE")) {
    steps.push({ role: "COMMITTEE", title: "Risk Management Committee", signatures: 1, slaHours: 48 });
  } else if (grade >= 7) {
    const c = steps.find((s) => s.role === "COMMITTEE");
    if (c) c.signatures += 1;
  }
  return steps.map((s) => [s]);
}

export const ROLE_SLA: Record<Role, number> = {
  ADMIN: 8,
  RM: 24,
  ANALYST: 24,
  CREDIT_HEAD: 24,
  COMMITTEE: 48,
  LEGAL: 40,
  OPS: 16,
  COMPLIANCE: 16,
  AUDITOR: 0,
};

export function requiredTemplatesFor(templates: DocTemplate[], segment: Segment): DocTemplate[] {
  return templates.filter((t) => t.segment === "ALL" || t.segment === segment);
}

/** Minimum debtor profile required before a prospect may become a credit application (SLIK-ready). */
export function profileCompleteness(borrower: Borrower): { ok: boolean; missing: string[]; ownershipPct: number; hasController: boolean } {
  const missing: string[] = [];
  const required: Array<[keyof Borrower, string]> = [
    ["name", "Nama debitur"],
    ["npwp", "NPWP"],
    ["legalForm", "Bentuk badan hukum"],
    ["ownershipType", "Jenis kepemilikan"],
    ["debtorCategory", "Kategori debitur"],
    ["businessScale", "Skala usaha"],
    ["industryCode", "Kode KBLI"],
    ["industryName", "Nama industri"],
    ["address", "Alamat"],
    ["province", "Provinsi"],
  ];
  for (const [key, label] of required) {
    if (!String(borrower[key] ?? "").trim()) missing.push(label);
  }
  if (borrower.shareholders.length === 0) missing.push("Struktur pemegang saham");
  const ownershipPct = borrower.shareholders.reduce((s, x) => s + x.ownershipPct, 0);
  if (borrower.shareholders.length > 0 && (ownershipPct < 99 || ownershipPct > 101)) {
    missing.push(`Total kepemilikan saham harus 100% (saat ini ${ownershipPct.toFixed(1)}%)`);
  }
  const hasController = borrower.shareholders.some((s) => s.controller);
  if (borrower.shareholders.length > 0 && !hasController) missing.push("Pemegang saham pengendali (UBO)");
  return { ok: missing.length === 0, missing, ownershipPct, hasController };
}

export function canSubmitForApproval(app: Application, docs: DocumentItem[], blockers: string[]): { ok: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const summary = documentSummary(docs);
  if (summary.blocking.length > 0) {
    reasons.push(`${summary.blocking.length} mandatory document(s) not verified`);
  }
  if (!app.rating) reasons.push("Risk rating has not been assessed");
  if (!app.memo) reasons.push("Credit memo has not been prepared");
  if (app.segment === "MUNICIPAL" && !isMunicipalPublicDocsComplete(docs)) {
    reasons.push("Municipal public documents (APBD / DPRD / procurement) not verified");
  }
  reasons.push(...blockers);
  return { ok: reasons.length === 0, reasons };
}

export const HOLDER_ROLES: Role[] = ["CREDIT_HEAD", "COMMITTEE", "COMPLIANCE", "LEGAL", "OPS"];
