import type {
  AkadType,
  AppStatus,
  BorrowerStatus,
  BusinessScale,
  ContractType,
  DebtorCategory,
  FinancingCategory,
  FinancingScheme,
  LegalForm,
  OwnershipType,
  PipelineStage,
  ProductCode,
  Role,
  Segment,
  ShareholderType,
} from "./types";

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrator Sistem",
  RM: "Relationship Manager",
  ANALYST: "Analis Kredit",
  CREDIT_HEAD: "Kepala Kredit",
  COMMITTEE: "Komite Kredit",
  LEGAL: "Legal & Dokumentasi",
  OPS: "Operasional Kredit",
  COMPLIANCE: "Kepatuhan",
  AUDITOR: "Audit Internal",
};

export const SEGMENT_LABEL: Record<Segment, string> = {
  CORPORATE: "Korporasi",
  SOE: "BUMN",
  MUNICIPAL: "Pemerintah Daerah",
};

export const PRODUCT_LABEL: Record<ProductCode, string> = {
  TERM_LOAN: "Term Loan (KI)",
  WORKING_CAPITAL: "Modal Kerja (KMK)",
  PROJECT_FINANCE: "Project Finance",
  BANK_GUARANTEE: "Bank Garansi",
  LC: "Letter of Credit",
  OD: "Overdraft",
};

export const STATUS_LABEL: Record<AppStatus, string> = {
  DRAFT: "Draf",
  SUBMITTED: "Diajukan",
  CREDIT_REVIEW: "Review Kredit",
  READY_FOR_APPROVAL: "Siap Persetujuan",
  IN_APPROVAL: "Dalam Persetujuan",
  RETURNED: "Dikembalikan",
  REJECTED: "Ditolak",
  APPROVED: "Disetujui",
  LEGAL_BINDING: "Pengikatan Legal",
  LIMIT_ESTABLISHED: "Limit Terbentuk",
  CLOSED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export const PIPELINE_LABEL: Record<PipelineStage, string> = {
  PROSPECT: "Prospek",
  QUALIFIED: "Terkualifikasi",
  PROPOSAL: "Proposal",
  NEGOTIATION: "Negosiasi",
  WON: "Dimenangkan",
  LOST: "Gagal",
};

export const LEGAL_FORM_LABEL: Record<LegalForm, string> = {
  PT: "Perseroan Terbatas (PT)",
  PT_TBK: "PT Terbuka (Tbk)",
  PERUM: "Perusahaan Umum (Perum)",
  PERUMDA: "Perumda",
  BUMD: "BUMD",
  KOPERASI: "Koperasi",
  YAYASAN: "Yayasan",
  PEMERINTAH: "Pemerintah Daerah",
};

export const OWNERSHIP_LABEL: Record<OwnershipType, string> = {
  BUMN: "BUMN",
  BUMD: "BUMD",
  SWASTA_NASIONAL: "Swasta nasional",
  SWASTA_ASING: "Swasta asing",
  PEMERINTAH: "Pemerintah",
  CAMPURAN: "Campuran",
};

export const DEBTOR_CATEGORY_LABEL: Record<DebtorCategory, string> = {
  KORPORASI: "Korporasi",
  MENENGAH: "Menengah",
  KECIL: "Kecil",
  PEMERINTAH: "Pemerintah daerah",
};

export const BUSINESS_SCALE_LABEL: Record<BusinessScale, string> = {
  BESAR: "Besar",
  MENENGAH: "Menengah",
  KECIL: "Kecil",
};

export const BORROWER_STATUS_LABEL: Record<BorrowerStatus, string> = {
  PROSPECT: "Calon debitur",
  ACTIVE: "Debitur aktif",
  INACTIVE: "Tidak aktif",
};

export const SHAREHOLDER_TYPE_LABEL: Record<ShareholderType, string> = {
  INDIVIDU: "Perorangan",
  BADAN_HUKUM: "Badan hukum",
  PEMERINTAH: "Pemerintah",
};

export const FINANCING_CATEGORY_LABEL: Record<FinancingCategory, string> = {
  MODAL_KERJA: "Modal kerja",
  INVESTASI: "Investasi",
  PROYEK: "Proyek",
  TRADE_FINANCE: "Trade finance",
};

export const CONTRACT_TYPE_LABEL: Record<ContractType, string> = {
  KMK: "Kredit Modal Kerja (KMK)",
  KI: "Kredit Investasi (KI)",
  PROJECT_FINANCE: "Project finance",
  BG: "Bank garansi",
  LC: "Letter of credit",
  OD: "Overdraft",
  SYNDICATION: "Sindikasi",
};

export const FINANCING_SCHEME_LABEL: Record<FinancingScheme, string> = {
  CONVENTIONAL: "Konvensional",
  SYARIAH: "Syariah",
};

export const AKAD_LABEL: Record<AkadType, string> = {
  MURABAHAH: "Murabahah",
  MUDHARABAH: "Mudharabah",
  MUSYARAKAH: "Musyarakah",
  IJARAH: "Ijarah",
};

export const APP_FLOW: AppStatus[] = [
  "DRAFT",
  "SUBMITTED",
  "CREDIT_REVIEW",
  "READY_FOR_APPROVAL",
  "IN_APPROVAL",
  "APPROVED",
  "LEGAL_BINDING",
  "LIMIT_ESTABLISHED",
  "CLOSED",
];

const ID_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

export function fmtDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${String(d.getDate()).padStart(2, "0")} ${ID_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

export function fmtDateTime(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${fmtDate(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function fmtIDR(n: number): string {
  return "Rp " + new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(n);
}

export function fmtShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e12) return `Rp ${(n / 1e12).toLocaleString("id-ID", { maximumFractionDigits: 2 })} triliun`;
  if (abs >= 1e9) return `Rp ${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 2 })} miliar`;
  if (abs >= 1e6) return `Rp ${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} juta`;
  return fmtIDR(n);
}

export function fmtPct(n: number, digits = 1): string {
  return `${(n * 100).toLocaleString("id-ID", { maximumFractionDigits: digits })}%`;
}

export function fmtNum(n: number, digits = 2): string {
  return n.toLocaleString("id-ID", { maximumFractionDigits: digits });
}

export function daysUntil(iso: string): number {
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

export function relativeTime(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (Math.abs(mins) < 1) return "baru saja";
  if (Math.abs(mins) < 60) return `${mins} mnt lalu`;
  const hrs = Math.round(mins / 60);
  if (Math.abs(hrs) < 24) return `${hrs} jam lalu`;
  return `${Math.round(hrs / 24)} hari lalu`;
}
