import { writeDB, uid } from "../lib/db";
import { scoreRisk, resolveApprovalMatrix } from "../lib/workflow";
import type {
  Application,
  ApprovalDecision,
  ApprovalStep,
  AuditEntry,
  Borrower,
  Collateral,
  ConditionItem,
  DB,
  Delegation,
  Disbursement,
  DocTemplate,
  DocumentItem,
  DoaRule,
  Facility,
  FinancialPeriod,
  LegalBinding,
  LimitRecord,
  Notification,
  Opportunity,
  OutboxMessage,
  Segment,
  User,
} from "../lib/types";

const now = new Date();
const iso = (d: number, h = 0) => new Date(now.getTime() + d * 86_400_000 + h * 3_600_000).toISOString();

// ------------------------------------------------------------------ users
const users: User[] = [
  { id: "u_admin", name: "Sari Wulandari", email: "sari.wulandari@banknusa.co.id", role: "ADMIN", title: "System Administrator", unit: "Technology", segments: ["CORPORATE", "SOE", "MUNICIPAL"], active: true },
  { id: "u_rm1", name: "Budi Hartono", email: "budi.hartono@banknusa.co.id", role: "RM", title: "Senior Relationship Manager", unit: "Corporate Banking I", segments: ["CORPORATE"], active: true },
  { id: "u_rm2", name: "Rina Kusuma", email: "rina.kusuma@banknusa.co.id", role: "RM", title: "Relationship Manager", unit: "Public Sector & SOE", segments: ["MUNICIPAL", "SOE"], active: true },
  { id: "u_analyst1", name: "Aditya Pratama", email: "aditya.pratama@banknusa.co.id", role: "ANALYST", title: "Credit Analyst", unit: "Credit Risk", segments: ["CORPORATE", "SOE", "MUNICIPAL"], active: true },
  { id: "u_analyst2", name: "Maya Sari", email: "maya.sari@banknusa.co.id", role: "ANALYST", title: "Credit Analyst", unit: "Credit Risk", segments: ["CORPORATE", "SOE", "MUNICIPAL"], active: true },
  { id: "u_head", name: "Hendra Wijaya", email: "hendra.wijaya@banknusa.co.id", role: "CREDIT_HEAD", title: "Head of Credit", unit: "Credit Risk", segments: ["CORPORATE", "SOE", "MUNICIPAL"], approvalLimit: 500_000_000_000, active: true },
  { id: "u_comm1", name: "Dewi Anggraini", email: "dewi.anggraini@banknusa.co.id", role: "COMMITTEE", title: "Credit Committee Member", unit: "Credit Committee", segments: ["CORPORATE", "SOE", "MUNICIPAL"], approvalLimit: 1_000_000_000_000, active: true },
  { id: "u_comm2", name: "Rudi Santoso", email: "rudi.santoso@banknusa.co.id", role: "COMMITTEE", title: "Credit Committee Member", unit: "Credit Committee", segments: ["CORPORATE", "MUNICIPAL"], approvalLimit: 1_000_000_000_000, active: true },
  { id: "u_comm3", name: "Siti Rahmawati", email: "siti.rahmawati@banknusa.co.id", role: "COMMITTEE", title: "Credit Committee Member", unit: "Credit Committee", segments: ["CORPORATE", "SOE", "MUNICIPAL"], approvalLimit: 1_000_000_000_000, active: true },
  { id: "u_comm4", name: "Agus Salim", email: "agus.salim@banknusa.co.id", role: "COMMITTEE", title: "Credit Committee Member", unit: "Credit Committee", segments: ["CORPORATE"], approvalLimit: 1_000_000_000_000, active: true },
  { id: "u_legal", name: "Anton Nugroho", email: "anton.nugroho@banknusa.co.id", role: "LEGAL", title: "Legal Officer", unit: "Legal & Documentation", segments: ["CORPORATE", "SOE", "MUNICIPAL"], active: true },
  { id: "u_ops", name: "Fitri Handayani", email: "fitri.handayani@banknusa.co.id", role: "OPS", title: "Credit Operations Officer", unit: "Credit Operations", segments: ["CORPORATE", "SOE", "MUNICIPAL"], active: true },
  { id: "u_comp", name: "Bayu Setiawan", email: "bayu.setiawan@banknusa.co.id", role: "COMPLIANCE", title: "Compliance Officer", unit: "Compliance", segments: ["CORPORATE", "SOE", "MUNICIPAL"], active: true },
  { id: "u_audit", name: "Lestari Puspita", email: "lestari.puspita@banknusa.co.id", role: "AUDITOR", title: "Internal Auditor", unit: "Internal Audit", segments: ["CORPORATE", "SOE", "MUNICIPAL"], active: true },
];

// --------------------------------------------------------------- borrowers
const borrowers: Borrower[] = [
  {
    id: "b_nusantara", name: "PT Nusantara Infrastruktur Tbk", groupName: "Nusantara Group", groupCode: "GRP-NUS-001",
    segment: "CORPORATE", sector: "Infrastruktur", npwp: "01.234.567.8-012.000", city: "Jakarta Selatan",
    relationshipSince: "2014", externalRating: "A- (Pefindo)", kycStatus: "VERIFIED", groupExposure: 1_850_000_000_000,
    legalForm: "PT_TBK", ownershipType: "SWASTA_NASIONAL", status: "ACTIVE", debtorCategory: "KORPORASI", businessScale: "BESAR",
    goPublic: true, industryCode: "42101", industryName: "Konstruksi Jalan dan Jembatan", establishmentDate: "2001-05-14",
    nib: "8120012345678", phone: "021-52901234", email: "corporate@nusantarainfra.co.id",
    address: "Jl. Jend. Sudirman Kav. 52-53", province: "DKI Jakarta", postalCode: "12190",
    shareholders: [
      { name: "Nusantara Holding Indonesia", type: "BADAN_HUKUM", ownershipPct: 45.2, country: "ID", controller: true },
      { name: "Victoria Infrastructure Pte Ltd", type: "BADAN_HUKUM", ownershipPct: 20, country: "SG", controller: false },
      { name: "Masyarakat (saham publik)", type: "BADAN_HUKUM", ownershipPct: 30.1, country: "ID", controller: false },
      { name: "Koperasi Karyawan Nusantara", type: "BADAN_HUKUM", ownershipPct: 4.7, country: "ID", controller: false },
    ],
  },
  {
    id: "b_agro", name: "PT Agro Lestari Mandiri", groupName: "Agro Lestari Group", groupCode: "GRP-AGL-002",
    segment: "CORPORATE", sector: "Agribisnis", npwp: "02.345.678.9-013.000", city: "Surabaya",
    relationshipSince: "2017", externalRating: "BBB+ (Pefindo)", kycStatus: "VERIFIED", groupExposure: 480_000_000_000,
    legalForm: "PT", ownershipType: "SWASTA_NASIONAL", status: "ACTIVE", debtorCategory: "KORPORASI", businessScale: "BESAR",
    goPublic: false, industryCode: "01262", industryName: "Perkebunan Kelapa Sawit", establishmentDate: "2007-08-21",
    nib: "8120075678901", phone: "031-5678901", email: "finance@agrolestari.co.id",
    address: "Jl. Raya Darmo 88", province: "Jawa Timur", postalCode: "60241",
    shareholders: [
      { name: "Agro Lestari Holding", type: "BADAN_HUKUM", ownershipPct: 60, country: "ID", controller: true },
      { name: "Sumatra Agribusiness Pte Ltd", type: "BADAN_HUKUM", ownershipPct: 25, country: "SG", controller: false },
      { name: "Masyarakat (saham publik)", type: "BADAN_HUKUM", ownershipPct: 15, country: "ID", controller: false },
    ],
  },
  {
    id: "b_bumi", name: "PT Bumi Karya Konstruksi", groupName: "Bumi Karya Group", groupCode: "GRP-BKK-003",
    segment: "CORPORATE", sector: "Konstruksi", npwp: "03.456.789.0-014.000", city: "Bandung",
    relationshipSince: "2019", externalRating: "BBB (Pefindo)", kycStatus: "VERIFIED", groupExposure: 310_000_000_000,
    legalForm: "PT", ownershipType: "SWASTA_NASIONAL", status: "ACTIVE", debtorCategory: "KORPORASI", businessScale: "MENENGAH",
    goPublic: false, industryCode: "42102", industryName: "Konstruksi Bangunan Sipil", establishmentDate: "2012-03-08",
    nib: "8120123456789", phone: "022-4201234", email: "corp@bumikarya.co.id",
    address: "Jl. Soekarno-Hatta 456", province: "Jawa Barat", postalCode: "40235",
    shareholders: [
      { name: "Bumi Karya Investama", type: "BADAN_HUKUM", ownershipPct: 80, country: "ID", controller: true },
      { name: "Ir. Bambang Sutrisno", type: "INDIVIDU", ownershipPct: 20, country: "ID", controller: false },
    ],
  },
  {
    id: "b_pemkot", name: "Pemerintah Kota Surabaya", groupName: "Pemkot Surabaya", groupCode: "GRP-PMK-004",
    segment: "MUNICIPAL", sector: "Pemerintahan", npwp: "00.111.222.3-601.000", city: "Surabaya",
    relationshipSince: "2016", externalRating: "AA- (Pefindo)", kycStatus: "VERIFIED", groupExposure: 620_000_000_000,
    apbdRegion: "Kota Surabaya", legalForm: "PEMERINTAH", ownershipType: "PEMERINTAH", status: "ACTIVE",
    debtorCategory: "PEMERINTAH", businessScale: "BESAR", goPublic: false, industryCode: "84121",
    industryName: "Administrasi Pemerintahan Bidang Pekerjaan Umum", establishmentDate: "1993-10-31",
    nib: "-", phone: "031-5312148", email: "bpkad@surabaya.go.id",
    address: "Jl. Jimerto 25-27", province: "Jawa Timur", postalCode: "60272",
    shareholders: [{ name: "Pemerintah Kota Surabaya", type: "PEMERINTAH", ownershipPct: 100, country: "ID", controller: true }],
  },
  {
    id: "b_sentosa", name: "PT Sentosa Properti Utama", groupName: "Sentosa Group", groupCode: "GRP-SEN-005",
    segment: "CORPORATE", sector: "Properti", npwp: "04.567.890.1-015.000", city: "Jakarta Barat",
    relationshipSince: "2021", externalRating: "BB (Pefindo)", kycStatus: "VERIFIED", groupExposure: 1_420_000_000_000,
    legalForm: "PT", ownershipType: "SWASTA_NASIONAL", status: "ACTIVE", debtorCategory: "KORPORASI", businessScale: "BESAR",
    goPublic: false, industryCode: "68111", industryName: "Real Estat yang Dimiliki Sendiri atau Disewa", establishmentDate: "2015-11-02",
    nib: "8120159012345", phone: "021-58901234", email: "treasury@sentosaproperti.co.id",
    address: "Jl. Panjang Arteri 18", province: "DKI Jakarta", postalCode: "11530",
    shareholders: [
      { name: "Sentosa Group Holdings", type: "BADAN_HUKUM", ownershipPct: 70, country: "ID", controller: true },
      { name: "Tanoto Family Office", type: "INDIVIDU", ownershipPct: 20, country: "ID", controller: false },
      { name: "Masyarakat (saham publik)", type: "BADAN_HUKUM", ownershipPct: 10, country: "ID", controller: false },
    ],
  },
  {
    id: "b_energi", name: "PT Energi Baru Terbarukan", groupName: "EBT Holdings", groupCode: "GRP-EBT-006",
    segment: "CORPORATE", sector: "Energi", npwp: "05.678.901.2-016.000", city: "Balikpapan",
    relationshipSince: "2018", externalRating: "A (Pefindo)", kycStatus: "VERIFIED", groupExposure: 540_000_000_000,
    legalForm: "PT", ownershipType: "CAMPURAN", status: "ACTIVE", debtorCategory: "KORPORASI", businessScale: "BESAR",
    goPublic: false, industryCode: "35101", industryName: "Pembangkit Tenaga Listrik", establishmentDate: "2016-06-17",
    nib: "8120163456780", phone: "0542-7654321", email: "ir@ebt.co.id",
    address: "Jl. MT Haryono 32", province: "Kalimantan Timur", postalCode: "76114",
    shareholders: [
      { name: "EBT Holdings Nusantara", type: "BADAN_HUKUM", ownershipPct: 55, country: "ID", controller: true },
      { name: "Green Infra Fund Pte Ltd", type: "BADAN_HUKUM", ownershipPct: 30, country: "SG", controller: false },
      { name: "Koperasi Energi Bersih", type: "BADAN_HUKUM", ownershipPct: 15, country: "ID", controller: false },
    ],
  },
  {
    id: "b_sarana", name: "PT Sarana Pembangunan Daerah", groupName: "SPD Group (BUMN)", groupCode: "GRP-SPD-007",
    segment: "SOE", sector: "Infrastruktur", npwp: "06.789.012.3-017.000", city: "Jakarta Pusat",
    relationshipSince: "2012", externalRating: "A (Pefindo)", kycStatus: "PENDING", groupExposure: 1_950_000_000_000,
    legalForm: "PT", ownershipType: "BUMN", status: "ACTIVE", debtorCategory: "KORPORASI", businessScale: "BESAR",
    goPublic: false, industryCode: "36001", industryName: "Penampungan, Penjernihan, dan Penyaluran Air", establishmentDate: "1974-04-22",
    nib: "8120198765432", phone: "021-3901234", email: "corp.secretary@spd.co.id",
    address: "Jl. Abdul Muis 12", province: "DKI Jakarta", postalCode: "10160",
    shareholders: [
      { name: "Pemerintah Republik Indonesia", type: "PEMERINTAH", ownershipPct: 99, country: "ID", controller: true },
      { name: "Masyarakat (saham publik)", type: "BADAN_HUKUM", ownershipPct: 1, country: "ID", controller: false },
    ],
  },
];

// -------------------------------------------------------------- templates
const docTemplates: DocTemplate[] = [
  { id: "tpl_kyc01", code: "KYC-01", name: "Form KYC & UBO", segment: "ALL", category: "KYC", stage: "INTAKE", mandatory: true, description: "Formulir identifikasi nasabah dan beneficial owner" },
  { id: "tpl_kyc02", code: "KYC-02", name: "Akta Pendirian & Perubahan", segment: "ALL", category: "LEGAL", stage: "INTAKE", mandatory: true, description: "Akta pendirian beserta seluruh perubahan terakhir" },
  { id: "tpl_kyc03", code: "KYC-03", name: "NPWP Perusahaan", segment: "ALL", category: "KYC", stage: "INTAKE", mandatory: true, description: "Kartu NPWP dan surat keterangan terdaftar pajak" },
  { id: "tpl_fin01", code: "FIN-01", name: "Laporan Keuangan Audit 3 Tahun", segment: "ALL", category: "FINANCIAL", stage: "CREDIT", mandatory: true, description: "Laporan keuangan audited oleh KAP terdaftar" },
  { id: "tpl_fin02", code: "FIN-02", name: "Rekening Koran 6 Bulan", segment: "ALL", category: "FINANCIAL", stage: "CREDIT", mandatory: true, description: "Mutasi rekening 6 bulan terakhir seluruh bank" },
  { id: "tpl_leg01", code: "LEG-01", name: "Keputusan Direksi / Board Resolution", segment: "CORPORATE", category: "LEGAL", stage: "LEGAL", mandatory: true, description: "Persetujuan korporasi untuk penarikan fasilitas" },
  { id: "tpl_leg02", code: "LEG-02", name: "Draft Perjanjian Kredit", segment: "CORPORATE", category: "LEGAL", stage: "LEGAL", mandatory: true, description: "Draft facility agreement hasil review legal" },
  { id: "tpl_col01", code: "COL-01", name: "Sertifikat Jaminan", segment: "CORPORATE", category: "COLLATERAL", stage: "LEGAL", mandatory: true, description: "Sertifikat tanah/bangunan atas nama penjamin" },
  { id: "tpl_col02", code: "COL-02", name: "Laporan Appraisal Independen", segment: "CORPORATE", category: "COLLATERAL", stage: "CREDIT", mandatory: true, description: "Penilaian KJPP independen maksimal 12 bulan" },
  { id: "tpl_mun01", code: "MUN-01", name: "APBD / Perda Anggaran", segment: "MUNICIPAL", category: "MUNICIPAL", stage: "INTAKE", mandatory: true, description: "APBD tahun berjalan dan perda penetapan" },
  { id: "tpl_mun02", code: "MUN-02", name: "Persetujuan DPRD Pinjaman Daerah", segment: "MUNICIPAL", category: "MUNICIPAL", stage: "INTAKE", mandatory: true, description: "Persetujuan DPRD atas rencana pinjaman daerah" },
  { id: "tpl_mun03", code: "MUN-03", name: "Dokumen Pengadaan / LPSE Award", segment: "MUNICIPAL", category: "MUNICIPAL", stage: "CREDIT", mandatory: true, description: "Bukti pemenangan tender pada portal LPSE" },
  { id: "tpl_mun04", code: "MUN-04", name: "Konfirmasi Anggaran SKPD", segment: "MUNICIPAL", category: "MUNICIPAL", stage: "INTAKE", mandatory: true, description: "Konfirmasi ketersediaan anggaran dari SKPD pelaksana" },
  { id: "tpl_mun05", code: "MUN-05", name: "Penunjukan Kuasa Pengguna Anggaran", segment: "MUNICIPAL", category: "LEGAL", stage: "LEGAL", mandatory: true, description: "SK penunjukan KPA dan surat kuasa penandatanganan" },
  { id: "tpl_soe01", code: "SOE-01", name: "Persetujuan Kementerian BUMN / RUPS", segment: "SOE", category: "LEGAL", stage: "INTAKE", mandatory: true, description: "Persetujuan pemegang saham atas transaksi material" },
];

// -------------------------------------------------------------------- DoA
const doaRules: DoaRule[] = [
  { id: "doa_1", segment: "ALL", amountFrom: 0, amountTo: 25_000_000_000, steps: [{ role: "CREDIT_HEAD", title: "Head of Credit", signatures: 1, slaHours: 24 }], requiresCompliance: false, note: "Fasilitas ≤ Rp 25 miliar" },
  { id: "doa_2", segment: "ALL", amountFrom: 25_000_000_000, amountTo: 100_000_000_000, steps: [{ role: "CREDIT_HEAD", title: "Head of Credit", signatures: 1, slaHours: 24 }, { role: "COMMITTEE", title: "Credit Committee", signatures: 2, slaHours: 48 }], requiresCompliance: false, note: "Fasilitas > Rp 25 miliar s.d. Rp 100 miliar" },
  { id: "doa_3", segment: "ALL", amountFrom: 100_000_000_000, amountTo: 500_000_000_000, steps: [{ role: "CREDIT_HEAD", title: "Head of Credit", signatures: 1, slaHours: 24 }, { role: "COMMITTEE", title: "Credit Committee", signatures: 3, slaHours: 48 }], requiresCompliance: false, note: "Fasilitas > Rp 100 miliar s.d. Rp 500 miliar" },
  { id: "doa_4", segment: "ALL", amountFrom: 500_000_000_000, amountTo: 100_000_000_000_000, steps: [{ role: "CREDIT_HEAD", title: "Head of Credit", signatures: 1, slaHours: 24 }, { role: "COMMITTEE", title: "Credit Committee", signatures: 3, slaHours: 48 }, { role: "COMMITTEE", title: "Board Credit Committee", signatures: 2, slaHours: 72 }], requiresCompliance: false, note: "Fasilitas > Rp 500 miliar, wajib Board Credit Committee" },
  { id: "doa_mun", segment: "MUNICIPAL", amountFrom: 0, amountTo: 100_000_000_000, steps: [{ role: "CREDIT_HEAD", title: "Head of Credit", signatures: 1, slaHours: 24 }, { role: "COMMITTEE", title: "Credit Committee", signatures: 2, slaHours: 48 }], requiresCompliance: true, note: "Pinjaman daerah selalu memerlukan clearance Kepatuhan" },
];

const delegations: Delegation[] = [
  {
    id: "del_1", delegatorId: "u_head", delegateId: "u_comm2", scope: "ALL", maxAmount: 1_000_000_000_000,
    from: iso(-2), to: iso(5), active: true, reason: "Cuti tahunan Kepala Kredit; Rudi Santoso ditunjuk sebagai pejabat pengganti untuk keputusan kredit.", approvedBy: "u_admin",
  },
];

// --------------------------------------------------------------- financials
function fin(borrowerId: string, year: number, audited: boolean, v: [number, number, number, number, number, number, number, number, number]): FinancialPeriod {
  const [revenue, ebitda, netIncome, totalDebt, equity, currentAssets, currentLiabilities, interestExpense, debtService] = v;
  return { id: uid("fin"), borrowerId, year, audited, revenue, ebitda, netIncome, totalDebt, equity, currentAssets, currentLiabilities, interestExpense, debtService };
}

const financials: FinancialPeriod[] = [
  fin("b_nusantara", 2023, true, [3_600_000_000_000, 850_000_000_000, 210_000_000_000, 2_900_000_000_000, 4_100_000_000_000, 1_800_000_000_000, 1_150_000_000_000, 240_000_000_000, 520_000_000_000]),
  fin("b_nusantara", 2024, true, [3_950_000_000_000, 960_000_000_000, 255_000_000_000, 2_750_000_000_000, 4_350_000_000_000, 1_950_000_000_000, 1_200_000_000_000, 228_000_000_000, 515_000_000_000]),
  fin("b_nusantara", 2025, true, [4_200_000_000_000, 1_050_000_000_000, 300_000_000_000, 2_600_000_000_000, 4_650_000_000_000, 2_100_000_000_000, 1_250_000_000_000, 210_000_000_000, 505_000_000_000]),
  fin("b_agro", 2023, true, [820_000_000_000, 138_000_000_000, 48_000_000_000, 390_000_000_000, 520_000_000_000, 440_000_000_000, 280_000_000_000, 40_000_000_000, 110_000_000_000]),
  fin("b_agro", 2024, true, [900_000_000_000, 158_000_000_000, 55_000_000_000, 405_000_000_000, 565_000_000_000, 480_000_000_000, 290_000_000_000, 41_000_000_000, 114_000_000_000]),
  fin("b_agro", 2025, true, [980_000_000_000, 176_000_000_000, 62_000_000_000, 420_000_000_000, 610_000_000_000, 520_000_000_000, 300_000_000_000, 42_000_000_000, 118_000_000_000]),
  fin("b_bumi", 2023, true, [540_000_000_000, 72_000_000_000, 14_000_000_000, 210_000_000_000, 220_000_000_000, 380_000_000_000, 300_000_000_000, 20_000_000_000, 88_000_000_000]),
  fin("b_bumi", 2024, true, [590_000_000_000, 88_000_000_000, 20_000_000_000, 225_000_000_000, 232_000_000_000, 430_000_000_000, 320_000_000_000, 22_000_000_000, 91_000_000_000]),
  fin("b_bumi", 2025, true, [640_000_000_000, 102_000_000_000, 26_000_000_000, 240_000_000_000, 245_000_000_000, 476_000_000_000, 340_000_000_000, 23_000_000_000, 94_000_000_000]),
  fin("b_pemkot", 2023, true, [6_100_000_000_000, 1_250_000_000_000, 320_000_000_000, 1_850_000_000_000, 13_200_000_000_000, 3_900_000_000_000, 1_650_000_000_000, 108_000_000_000, 440_000_000_000]),
  fin("b_pemkot", 2024, true, [6_450_000_000_000, 1_330_000_000_000, 350_000_000_000, 1_980_000_000_000, 13_600_000_000_000, 4_050_000_000_000, 1_700_000_000_000, 114_000_000_000, 460_000_000_000]),
  fin("b_pemkot", 2025, true, [6_800_000_000_000, 1_400_000_000_000, 380_000_000_000, 2_100_000_000_000, 14_000_000_000_000, 4_200_000_000_000, 1_750_000_000_000, 120_000_000_000, 480_000_000_000]),
  fin("b_sentosa", 2023, true, [880_000_000_000, 92_000_000_000, 4_000_000_000, 420_000_000_000, 330_000_000_000, 340_000_000_000, 300_000_000_000, 68_000_000_000, 190_000_000_000]),
  fin("b_sentosa", 2024, true, [1_000_000_000_000, 96_000_000_000, -8_000_000_000, 455_000_000_000, 342_000_000_000, 360_000_000_000, 315_000_000_000, 72_000_000_000, 200_000_000_000]),
  fin("b_sentosa", 2025, true, [1_100_000_000_000, 99_000_000_000, -15_000_000_000, 480_000_000_000, 350_000_000_000, 380_000_000_000, 330_000_000_000, 76_000_000_000, 210_000_000_000]),
  fin("b_energi", 2023, true, [520_000_000_000, 150_000_000_000, 60_000_000_000, 320_000_000_000, 430_000_000_000, 260_000_000_000, 150_000_000_000, 30_000_000_000, 90_000_000_000]),
  fin("b_energi", 2024, true, [570_000_000_000, 165_000_000_000, 67_000_000_000, 310_000_000_000, 455_000_000_000, 280_000_000_000, 154_000_000_000, 29_000_000_000, 88_000_000_000]),
  fin("b_energi", 2025, true, [620_000_000_000, 180_000_000_000, 74_000_000_000, 300_000_000_000, 480_000_000_000, 300_000_000_000, 158_000_000_000, 28_000_000_000, 85_000_000_000]),
  fin("b_sarana", 2023, true, [1_320_000_000_000, 180_000_000_000, 44_000_000_000, 840_000_000_000, 720_000_000_000, 640_000_000_000, 580_000_000_000, 82_000_000_000, 240_000_000_000]),
  fin("b_sarana", 2024, true, [1_400_000_000_000, 195_000_000_000, 50_000_000_000, 870_000_000_000, 750_000_000_000, 670_000_000_000, 600_000_000_000, 86_000_000_000, 250_000_000_000]),
  fin("b_sarana", 2025, true, [1_500_000_000_000, 210_000_000_000, 55_000_000_000, 900_000_000_000, 780_000_000_000, 700_000_000_000, 620_000_000_000, 90_000_000_000, 260_000_000_000]),
];

// ------------------------------------------------------------- opportunities
const opportunities: Opportunity[] = [
  {
    id: "opp_1", code: "OPP-2026-0001", borrowerId: "b_nusantara", segment: "CORPORATE", product: "TERM_LOAN",
    expectedAmount: 750_000_000_000, currency: "IDR", stage: "NEGOTIATION", probability: 75, ownerId: "u_rm1",
    source: "Referral direksi", targetCloseDate: iso(30), notes: "Refinancing pinjaman sindikasi + ekspansi ruas tol segmen 2.",
    projectName: "Refinancing Sindikasi & Tol Krian–Legundi Segmen 2", projectLocation: "Jawa Timur",
    projectValue: 1_150_000_000_000, projectOwner: "PT Nusantara Infrastruktur Tbk", projectStartDate: iso(45), projectEndDate: iso(1_460),
    fundingSource: "Sindikasi bank dan ekuitas perseroan", financingCategory: "INVESTASI", contractType: "KI",
    financingScheme: "CONVENTIONAL", isTakeOver: true, isRestructuring: false,
    createdAt: iso(-45), updatedAt: iso(-3),
  },
  {
    id: "opp_2", code: "OPP-2026-0002", borrowerId: "b_pemkot", segment: "MUNICIPAL", product: "PROJECT_FINANCE",
    expectedAmount: 250_000_000_000, currency: "IDR", stage: "PROPOSAL", probability: 55, ownerId: "u_rm2",
    source: "Tender LPSE", targetCloseDate: iso(45), notes: "Pembiayaan revitalisasi pasar daerah tahap II.",
    projectName: "Revitalisasi 12 Pasar Daerah Tahap II", projectLocation: "Kota Surabaya",
    projectValue: 310_000_000_000, projectOwner: "Pemerintah Kota Surabaya", projectStartDate: iso(30), projectEndDate: iso(1_095),
    fundingSource: "APBD dan pinjaman daerah", financingCategory: "PROYEK", contractType: "PROJECT_FINANCE",
    financingScheme: "CONVENTIONAL", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-30), updatedAt: iso(-6),
  },
  {
    id: "opp_3", code: "OPP-2026-0003", borrowerId: "b_agro", segment: "CORPORATE", product: "WORKING_CAPITAL",
    expectedAmount: 120_000_000_000, currency: "IDR", stage: "WON", probability: 100, ownerId: "u_rm1",
    source: "Relationship existing", targetCloseDate: iso(-10), notes: "Modal kerja musim panen.",
    projectName: "Operasional Musim Panen 2026", projectLocation: "Jawa Timur",
    projectValue: 180_000_000_000, projectOwner: "PT Agro Lestari Mandiri", projectStartDate: iso(-20), projectEndDate: iso(160),
    fundingSource: "Kontrak offtake dan modal sendiri", financingCategory: "MODAL_KERJA", contractType: "KMK",
    financingScheme: "CONVENTIONAL", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-60), updatedAt: iso(-10),
  },
  {
    id: "opp_4", code: "OPP-2026-0004", borrowerId: "b_bumi", segment: "CORPORATE", product: "BANK_GUARANTEE",
    expectedAmount: 45_000_000_000, currency: "IDR", stage: "WON", probability: 100, ownerId: "u_rm2",
    source: "Tender proyek pemerintah", targetCloseDate: iso(-5), notes: "BG pelaksanaan proyek jembatan.",
    projectName: "Jembatan Cisomang Paket 3", projectLocation: "Jawa Barat",
    projectValue: 180_000_000_000, projectOwner: "Kementerian PUPR", projectStartDate: iso(-2), projectEndDate: iso(540),
    fundingSource: "APBN", financingCategory: "PROYEK", contractType: "BG",
    financingScheme: "CONVENTIONAL", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-40), updatedAt: iso(-5),
  },
  {
    id: "opp_5", code: "OPP-2026-0005", borrowerId: "b_sentosa", segment: "CORPORATE", product: "TERM_LOAN",
    expectedAmount: 1_200_000_000_000, currency: "IDR", stage: "PROPOSAL", probability: 40, ownerId: "u_rm1",
    source: "Investment banker", targetCloseDate: iso(60), notes: "Konstruksi mixed-use tower fase 3.",
    projectName: "Mixed-Use Tower Fase 3", projectLocation: "Jakarta Barat",
    projectValue: 1_850_000_000_000, projectOwner: "PT Sentosa Properti Utama", projectStartDate: iso(60), projectEndDate: iso(1_340),
    fundingSource: "Pra-penjualan, ekuitas, dan pinjaman", financingCategory: "PROYEK", contractType: "KI",
    financingScheme: "CONVENTIONAL", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-25), updatedAt: iso(-2),
  },
  {
    id: "opp_6", code: "OPP-2026-0006", borrowerId: "b_energi", segment: "CORPORATE", product: "TERM_LOAN",
    expectedAmount: 300_000_000_000, currency: "IDR", stage: "QUALIFIED", probability: 60, ownerId: "u_rm1",
    source: "Green financing desk", targetCloseDate: iso(50), notes: "Pembangunan PLTS 50 MW.",
    projectName: "PLTS 50 MW Kalimantan Timur", projectLocation: "Kutai Kartanegara",
    projectValue: 480_000_000_000, projectOwner: "PT Energi Baru Terbarukan", projectStartDate: iso(75), projectEndDate: iso(1_170),
    fundingSource: "Project finance dan green equity", financingCategory: "PROYEK", contractType: "KI",
    financingScheme: "SYARIAH", akadType: "MUSYARAKAH", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-20), updatedAt: iso(-7),
  },
  {
    id: "opp_7", code: "OPP-2026-0007", borrowerId: "b_sarana", segment: "SOE", product: "WORKING_CAPITAL",
    expectedAmount: 80_000_000_000, currency: "IDR", stage: "PROSPECT", probability: 30, ownerId: "u_rm2",
    source: "Kementerian BUMN", targetCloseDate: iso(70), notes: "Modal kerja proyek SPAM regional.",
    projectName: "SPAM Regional Jatiluhur Tahap 1", projectLocation: "Jawa Barat",
    projectValue: 420_000_000_000, projectOwner: "PT Sarana Pembangunan Daerah", projectStartDate: iso(90), projectEndDate: iso(1_180),
    fundingSource: "APBN dan pinjaman korporasi", financingCategory: "MODAL_KERJA", contractType: "KMK",
    financingScheme: "CONVENTIONAL", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-12), updatedAt: iso(-12),
  },
  {
    id: "opp_8", code: "OPP-2026-0008", borrowerId: "b_pemkot", segment: "MUNICIPAL", product: "TERM_LOAN",
    expectedAmount: 1_500_000_000_000, currency: "IDR", stage: "PROSPECT", probability: 20, ownerId: "u_rm2",
    source: "Rencana pinjaman daerah 2027", targetCloseDate: iso(180), notes: "Indikasi kebutuhan pendanaan infrastruktur 2027.",
    projectName: "Pinjaman Daerah Infrastruktur 2027", projectLocation: "Kota Surabaya",
    projectValue: 2_100_000_000_000, projectOwner: "Pemerintah Kota Surabaya", projectStartDate: iso(210), projectEndDate: iso(1_460),
    fundingSource: "APBD 2027 dan pinjaman daerah", financingCategory: "PROYEK", contractType: "PROJECT_FINANCE",
    financingScheme: "CONVENTIONAL", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-8), updatedAt: iso(-8),
  },
  {
    id: "opp_9", code: "OPP-2026-0009", borrowerId: "b_bumi", segment: "CORPORATE", product: "WORKING_CAPITAL",
    expectedAmount: 60_000_000_000, currency: "IDR", stage: "LOST", probability: 0, ownerId: "u_rm1",
    source: "Relationship existing", targetCloseDate: iso(-15), notes: "Kalah pricing dari bank pesaing (bunga 9,25%).",
    projectName: "Preservasi Jalan Nasional Jawa Barat", projectLocation: "Jawa Barat",
    projectValue: 90_000_000_000, projectOwner: "Kementerian PUPR", projectStartDate: iso(-30), projectEndDate: iso(330),
    fundingSource: "APBN", financingCategory: "MODAL_KERJA", contractType: "KMK",
    financingScheme: "CONVENTIONAL", isTakeOver: false, isRestructuring: false,
    createdAt: iso(-50), updatedAt: iso(-15),
  },
];

// ------------------------------------------------------------- applications
type AppSeed = Partial<Application> & Pick<Application, "id" | "code" | "borrowerId" | "segment" | "product" | "purpose" | "requestedAmount" | "tenorMonths" | "status" | "ownerId">;

const appSeeds: AppSeed[] = [
  {
    id: "app_1", code: "LA-2026-0001", opportunityId: "opp_1", borrowerId: "b_nusantara", segment: "CORPORATE", product: "TERM_LOAN",
    purpose: "Refinancing pinjaman sindikasi dan pembiayaan konstruksi ruas tol Krian–Legundi segmen 2",
    requestedAmount: 750_000_000_000, tenorMonths: 120, pricingNote: "JIBOR 3M + 215 bps, commitment fee 0,25%", status: "IN_APPROVAL",
    projectName: "Refinancing Sindikasi & Tol Krian–Legundi Segmen 2", projectLocation: "Jawa Timur",
    projectValue: 1_150_000_000_000, projectOwner: "PT Nusantara Infrastruktur Tbk", projectStartDate: iso(45), projectEndDate: iso(1_460),
    fundingSource: "Sindikasi bank dan ekuitas perseroan", financingCategory: "INVESTASI", contractType: "KI", financingScheme: "CONVENTIONAL",
    isTakeOver: true, isRestructuring: false,
    ownerId: "u_rm1", analystId: "u_analyst1", submittedAt: iso(-14), cycle: 1, createdAt: iso(-21), updatedAt: iso(-2),
  },
  {
    id: "app_2", code: "LA-2026-0002", opportunityId: "opp_2", borrowerId: "b_pemkot", segment: "MUNICIPAL", product: "PROJECT_FINANCE",
    purpose: "Pembiayaan revitalisasi 12 pasar daerah tahap II TA 2026–2028",
    requestedAmount: 250_000_000_000, tenorMonths: 84, pricingNote: "Fixed 8,75% p.a., grace period 24 bulan", status: "CREDIT_REVIEW",
    projectName: "Revitalisasi 12 Pasar Daerah Tahap II", projectLocation: "Kota Surabaya",
    projectValue: 310_000_000_000, projectOwner: "Pemerintah Kota Surabaya", projectStartDate: iso(30), projectEndDate: iso(1_095),
    fundingSource: "APBD dan pinjaman daerah", financingCategory: "PROYEK", contractType: "PROJECT_FINANCE", financingScheme: "CONVENTIONAL",
    isTakeOver: false, isRestructuring: false,
    ownerId: "u_rm2", analystId: "u_analyst1", submittedAt: iso(-9), cycle: 1, createdAt: iso(-16), updatedAt: iso(-1),
  },
  {
    id: "app_3", code: "LA-2026-0003", opportunityId: "opp_3", borrowerId: "b_agro", segment: "CORPORATE", product: "WORKING_CAPITAL",
    purpose: "Modal kerja pembelian bahan baku dan biaya panen",
    requestedAmount: 120_000_000_000, tenorMonths: 12, pricingNote: "JIBOR 3M + 175 bps, revolving", status: "LIMIT_ESTABLISHED",
    projectName: "Operasional Musim Panen 2026", projectLocation: "Jawa Timur",
    projectValue: 180_000_000_000, projectOwner: "PT Agro Lestari Mandiri", projectStartDate: iso(-20), projectEndDate: iso(160),
    fundingSource: "Kontrak offtake dan modal sendiri", financingCategory: "MODAL_KERJA", contractType: "KMK", financingScheme: "CONVENTIONAL",
    isTakeOver: false, isRestructuring: false,
    ownerId: "u_rm1", analystId: "u_analyst2", submittedAt: iso(-62), decidedAt: iso(-50), cycle: 1, createdAt: iso(-70), updatedAt: iso(-2),
  },
  {
    id: "app_4", code: "LA-2026-0004", opportunityId: "opp_4", borrowerId: "b_bumi", segment: "CORPORATE", product: "BANK_GUARANTEE",
    purpose: "Bank Garansi pelaksanaan proyek jembatan Cisomang paket 3",
    requestedAmount: 45_000_000_000, tenorMonths: 24, pricingNote: "Commission 1,25% flat, cash collateral 20%", status: "LEGAL_BINDING",
    projectName: "Jembatan Cisomang Paket 3", projectLocation: "Jawa Barat",
    projectValue: 180_000_000_000, projectOwner: "Kementerian PUPR", projectStartDate: iso(-2), projectEndDate: iso(540),
    fundingSource: "APBN", financingCategory: "PROYEK", contractType: "BG", financingScheme: "CONVENTIONAL",
    isTakeOver: false, isRestructuring: false,
    ownerId: "u_rm2", analystId: "u_analyst2", submittedAt: iso(-33), decidedAt: iso(-21), cycle: 1, createdAt: iso(-38), updatedAt: iso(-4),
  },
  {
    id: "app_5", code: "LA-2026-0005", opportunityId: "opp_5", borrowerId: "b_sentosa", segment: "CORPORATE", product: "TERM_LOAN",
    purpose: "Pembiayaan konstruksi mixed-use tower fase 3 (33 lantai)",
    requestedAmount: 1_200_000_000_000, tenorMonths: 96, pricingNote: "JIBOR 3M + 285 bps, grace period 30 bulan", status: "READY_FOR_APPROVAL",
    projectName: "Mixed-Use Tower Fase 3", projectLocation: "Jakarta Barat",
    projectValue: 1_850_000_000_000, projectOwner: "PT Sentosa Properti Utama", projectStartDate: iso(60), projectEndDate: iso(1_340),
    fundingSource: "Pra-penjualan, ekuitas, dan pinjaman", financingCategory: "PROYEK", contractType: "KI", financingScheme: "CONVENTIONAL",
    isTakeOver: false, isRestructuring: false,
    ownerId: "u_rm1", analystId: "u_analyst1", submittedAt: iso(-11), cycle: 1, createdAt: iso(-19), updatedAt: iso(-1),
  },
  {
    id: "app_6", code: "LA-2026-0006", opportunityId: "opp_6", borrowerId: "b_energi", segment: "CORPORATE", product: "TERM_LOAN",
    purpose: "Pembiayaan PLTS 50 MW di Kalimantan Timur",
    requestedAmount: 300_000_000_000, tenorMonths: 108, pricingNote: "JIBOR 3M + 195 bps, DSRA 6 bulan", status: "RETURNED",
    projectName: "PLTS 50 MW Kalimantan Timur", projectLocation: "Kutai Kartanegara",
    projectValue: 480_000_000_000, projectOwner: "PT Energi Baru Terbarukan", projectStartDate: iso(75), projectEndDate: iso(1_170),
    fundingSource: "Project finance dan green equity", financingCategory: "PROYEK", contractType: "KI", financingScheme: "SYARIAH", akadType: "MUSYARAKAH",
    isTakeOver: false, isRestructuring: false,
    ownerId: "u_rm1", analystId: "u_analyst1", submittedAt: iso(-24), cycle: 1, createdAt: iso(-28), updatedAt: iso(-3),
  },
  {
    id: "app_7", code: "LA-2026-0007", opportunityId: "opp_7", borrowerId: "b_sarana", segment: "SOE", product: "WORKING_CAPITAL",
    purpose: "Modal kerja proyek SPAM regional Jatiluhur tahap 1",
    requestedAmount: 80_000_000_000, tenorMonths: 18, pricingNote: "Fixed 8,25% p.a.", status: "DRAFT",
    projectName: "SPAM Regional Jatiluhur Tahap 1", projectLocation: "Jawa Barat",
    projectValue: 420_000_000_000, projectOwner: "PT Sarana Pembangunan Daerah", projectStartDate: iso(90), projectEndDate: iso(1_180),
    fundingSource: "APBN dan pinjaman korporasi", financingCategory: "MODAL_KERJA", contractType: "KMK", financingScheme: "CONVENTIONAL",
    isTakeOver: false, isRestructuring: false,
    ownerId: "u_rm2", cycle: 0, createdAt: iso(-4), updatedAt: iso(-1),
  },
];

function buildDocs(appId: string, segment: Segment, overrides: Record<string, Partial<DocumentItem>> = {}): DocumentItem[] {
  return docTemplates
    .filter((t) => t.segment === "ALL" || t.segment === segment)
    .map((t) => ({
      id: uid("doc"),
      applicationId: appId,
      templateCode: t.code,
      name: t.name,
      category: t.category,
      mandatory: t.mandatory,
      stage: t.stage,
      status: "MISSING" as const,
      ...overrides[t.code],
    }));
}

const verified = (by: string, at: number): Partial<DocumentItem> => ({
  status: "VERIFIED", verifiedBy: by, verifiedAt: iso(at), fileName: "scan_dokumen.pdf", uploadedAt: iso(at - 2), uploadedBy: "u_rm1",
});

const documents: DocumentItem[] = [
  ...buildDocs("app_1", "CORPORATE", Object.fromEntries(
    ["KYC-01", "KYC-02", "KYC-03", "FIN-01", "FIN-02", "LEG-01", "LEG-02", "COL-01", "COL-02"].map((c) => [c, verified("u_analyst1", -12)]),
  )),
  ...buildDocs("app_2", "MUNICIPAL", {
    "KYC-01": verified("u_analyst1", -8), "KYC-02": verified("u_analyst1", -8), "KYC-03": verified("u_analyst1", -8),
    "FIN-01": verified("u_analyst1", -7), "FIN-02": { status: "RECEIVED", fileName: "rekening_koran_2026.pdf", uploadedBy: "u_rm2", uploadedAt: iso(-5) },
    "MUN-01": verified("u_comp", -6), "MUN-02": verified("u_comp", -6),
    "MUN-03": { status: "RECEIVED", fileName: "lpse_award.pdf", uploadedBy: "u_rm2", uploadedAt: iso(-4) },
    "MUN-04": { status: "MISSING" },
    "MUN-05": { status: "REJECTED", remarks: "SK KPA belum ditandatangani pejabat berwenang.", verifiedBy: "u_legal", verifiedAt: iso(-3) },
  }),
  ...buildDocs("app_3", "CORPORATE", Object.fromEntries(
    ["KYC-01", "KYC-02", "KYC-03", "FIN-01", "FIN-02", "LEG-01", "LEG-02", "COL-01", "COL-02"].map((c) => [c, verified("u_analyst2", -58)]),
  )),
  ...buildDocs("app_4", "CORPORATE", Object.fromEntries(
    ["KYC-01", "KYC-02", "KYC-03", "FIN-01", "FIN-02", "LEG-01", "LEG-02", "COL-01", "COL-02"].map((c) => [c, verified("u_analyst2", -30)]),
  )),
  ...buildDocs("app_5", "CORPORATE", Object.fromEntries(
    ["KYC-01", "KYC-02", "KYC-03", "FIN-01", "FIN-02", "LEG-01", "LEG-02", "COL-01", "COL-02"].map((c) => [c, verified("u_analyst1", -9)]),
  )),
  ...buildDocs("app_6", "CORPORATE", Object.fromEntries(
    ["KYC-01", "KYC-02", "KYC-03", "FIN-01", "FIN-02", "LEG-01", "LEG-02", "COL-01", "COL-02"].map((c) => [c, verified("u_analyst1", -22)]),
  )),
  ...buildDocs("app_7", "SOE", {
    "KYC-01": verified("u_analyst2", -2),
    "KYC-02": { status: "RECEIVED", fileName: "akta_spd.pdf", uploadedBy: "u_rm2", uploadedAt: iso(-2) },
    "KYC-03": { status: "MISSING" },
    "SOE-01": { status: "MISSING" },
  }),
];

const facilities: Facility[] = [
  {
    id: "fac_1", applicationId: "app_1", product: "TERM_LOAN", name: "Term Loan — Tol Krian–Legundi", amount: 600_000_000_000,
    currency: "IDR", tenorMonths: 120, rateType: "FLOATING", ratePct: 0, purpose: "Refinancing & konstruksi",
    transactionNo: 1, isMain: true, contractType: "KI", financingCategory: "INVESTASI", financingScheme: "CONVENTIONAL",
    availabilityMonths: 24, gracePeriodMonths: 36, drawdownStartDate: iso(30), targetDisbursementDate: iso(60),
    insuranceRequired: true, insuranceProvider: "Asuransi Jasa Indonesia (Jasindo)", insuranceCoveragePct: 100,
  },
  {
    id: "fac_1b", applicationId: "app_1", product: "BANK_GUARANTEE", name: "Sub-limit BG — Jaminan Pelaksanaan", amount: 75_000_000_000,
    currency: "IDR", tenorMonths: 24, rateType: "FIXED", ratePct: 1.25, purpose: "Jaminan pelaksanaan dan pemeliharaan",
    transactionNo: 2, isMain: false, subLimitOf: "fac_1", contractType: "BG", financingCategory: "TRADE_FINANCE",
    financingScheme: "CONVENTIONAL", availabilityMonths: 12, gracePeriodMonths: 0, targetDisbursementDate: iso(75),
    insuranceRequired: false,
  },
  {
    id: "fac_1c", applicationId: "app_1", product: "LC", name: "Sub-limit LC — Impor Material", amount: 75_000_000_000,
    currency: "IDR", tenorMonths: 12, rateType: "FIXED", ratePct: 0.75, purpose: "Letter of credit impor material konstruksi",
    transactionNo: 3, isMain: false, subLimitOf: "fac_1", contractType: "LC", financingCategory: "TRADE_FINANCE",
    financingScheme: "CONVENTIONAL", availabilityMonths: 12, gracePeriodMonths: 0, targetDisbursementDate: iso(90),
    insuranceRequired: false,
  },
  {
    id: "fac_2", applicationId: "app_2", product: "PROJECT_FINANCE", name: "Project Finance — Revitalisasi Pasar", amount: 250_000_000_000,
    currency: "IDR", tenorMonths: 84, rateType: "FIXED", ratePct: 8.75, purpose: "Konstruksi 12 pasar daerah",
    transactionNo: 1, isMain: true, contractType: "PROJECT_FINANCE", financingCategory: "PROYEK", financingScheme: "CONVENTIONAL",
    availabilityMonths: 36, gracePeriodMonths: 24, drawdownStartDate: iso(40), targetDisbursementDate: iso(90),
    insuranceRequired: true, insuranceProvider: "Asuransi Bangun Askrida", insuranceCoveragePct: 100,
  },
  {
    id: "fac_3", applicationId: "app_3", product: "WORKING_CAPITAL", name: "KMK Revolving — Musim Panen", amount: 100_000_000_000,
    currency: "IDR", tenorMonths: 12, rateType: "FLOATING", ratePct: 0, purpose: "Bahan baku & biaya panen",
    transactionNo: 1, isMain: true, contractType: "KMK", financingCategory: "MODAL_KERJA", financingScheme: "CONVENTIONAL",
    availabilityMonths: 12, gracePeriodMonths: 0, drawdownStartDate: iso(-40), targetDisbursementDate: iso(20),
    insuranceRequired: false,
  },
  {
    id: "fac_3b", applicationId: "app_3", product: "BANK_GUARANTEE", name: "Sub-limit BG — Supplier", amount: 20_000_000_000,
    currency: "IDR", tenorMonths: 12, rateType: "FIXED", ratePct: 1.1, purpose: "Jaminan pembayaran pemasok",
    transactionNo: 2, isMain: false, subLimitOf: "fac_3", contractType: "BG", financingCategory: "TRADE_FINANCE",
    financingScheme: "CONVENTIONAL", availabilityMonths: 12, gracePeriodMonths: 0, targetDisbursementDate: iso(30),
    insuranceRequired: false,
  },
  {
    id: "fac_4", applicationId: "app_4", product: "BANK_GUARANTEE", name: "BG Pelaksanaan — Jembatan Cisomang", amount: 45_000_000_000,
    currency: "IDR", tenorMonths: 24, rateType: "FIXED", ratePct: 1.25, purpose: "Jaminan pelaksanaan proyek",
    transactionNo: 1, isMain: true, contractType: "BG", financingCategory: "PROYEK", financingScheme: "CONVENTIONAL",
    availabilityMonths: 24, gracePeriodMonths: 0, targetDisbursementDate: iso(10), insuranceRequired: false,
  },
  {
    id: "fac_5", applicationId: "app_5", product: "TERM_LOAN", name: "Term Loan — Mixed-Use Tower Fase 3", amount: 1_000_000_000_000,
    currency: "IDR", tenorMonths: 96, rateType: "FLOATING", ratePct: 0, purpose: "Konstruksi tower fase 3",
    transactionNo: 1, isMain: true, contractType: "KI", financingCategory: "PROYEK", financingScheme: "CONVENTIONAL",
    availabilityMonths: 48, gracePeriodMonths: 30, drawdownStartDate: iso(75), targetDisbursementDate: iso(120),
    insuranceRequired: true, insuranceProvider: "Asuransi Central Asia", insuranceCoveragePct: 100,
  },
  {
    id: "fac_5b", applicationId: "app_5", product: "WORKING_CAPITAL", name: "Sub-limit KMK — Operasional", amount: 200_000_000_000,
    currency: "IDR", tenorMonths: 24, rateType: "FLOATING", ratePct: 0, purpose: "Modal kerja operasional gedung",
    transactionNo: 2, isMain: false, subLimitOf: "fac_5", contractType: "KMK", financingCategory: "MODAL_KERJA",
    financingScheme: "CONVENTIONAL", availabilityMonths: 12, gracePeriodMonths: 0, targetDisbursementDate: iso(150),
    insuranceRequired: false,
  },
  {
    id: "fac_6", applicationId: "app_6", product: "TERM_LOAN", name: "Term Loan — PLTS 50 MW", amount: 300_000_000_000,
    currency: "IDR", tenorMonths: 108, rateType: "FLOATING", ratePct: 0, purpose: "EPC & konstruksi PLTS",
    transactionNo: 1, isMain: true, contractType: "KI", financingCategory: "PROYEK", financingScheme: "SYARIAH", akadType: "MUSYARAKAH",
    availabilityMonths: 24, gracePeriodMonths: 24, drawdownStartDate: iso(80), targetDisbursementDate: iso(130),
    insuranceRequired: true, insuranceProvider: "Asuransi Jasa Indonesia (Jasindo)", insuranceCoveragePct: 100,
  },
  {
    id: "fac_7", applicationId: "app_7", product: "WORKING_CAPITAL", name: "KMK — Proyek SPAM Jatiluhur", amount: 80_000_000_000,
    currency: "IDR", tenorMonths: 18, rateType: "FIXED", ratePct: 8.25, purpose: "Mobilisasi proyek",
    transactionNo: 1, isMain: true, contractType: "KMK", financingCategory: "MODAL_KERJA", financingScheme: "CONVENTIONAL",
    availabilityMonths: 18, gracePeriodMonths: 6, drawdownStartDate: iso(100), targetDisbursementDate: iso(140),
    insuranceRequired: true, insuranceProvider: "Asuransi Bangun Askrida", insuranceCoveragePct: 100,
  },
];

const collaterals: Collateral[] = [
  { id: "col_1a", applicationId: "app_1", type: "TANAH_BANGUNAN", description: "Lahan tol dan bangunan gerbang tol ruas Krian–Legundi (SHM No. 8812)", owner: "PT Nusantara Infrastruktur Tbk", appraisalValue: 900_000_000_000, appraisalDate: iso(-40), appraiser: "KJPP Mitra Penilai", coveragePct: 78 },
  { id: "col_1b", applicationId: "app_1", type: "CORPORATE_GUARANTEE", description: "Jaminan Pemerintah (APBN) atas porsi kewajiban proyek", owner: "Pemerintah RI", appraisalValue: 500_000_000_000, appraisalDate: iso(-40), appraiser: "Internal", coveragePct: 54 },
  { id: "col_2", applicationId: "app_2", type: "RECEIVABLE_APBD", description: "Cessie tagihan APBD + rekening escrow transfer DAU/DAK", owner: "Pemkot Surabaya", appraisalValue: 300_000_000_000, appraisalDate: iso(-20), appraiser: "Internal", coveragePct: 135 },
  { id: "col_3", applicationId: "app_3", type: "TANAH_BANGUNAN", description: "Perkebunan kelapa sawit 2.400 ha (SHGU No. 114)", owner: "PT Agro Lestari Mandiri", appraisalValue: 150_000_000_000, appraisalDate: iso(-55), appraiser: "KJPP Prima Appraisal", coveragePct: 125 },
  { id: "col_4", applicationId: "app_4", type: "CORPORATE_GUARANTEE", description: "Corporate guarantee Bumi Karya Group", owner: "Bumi Karya Group", appraisalValue: 50_000_000_000, appraisalDate: iso(-30), appraiser: "Internal", coveragePct: 112 },
  { id: "col_5a", applicationId: "app_5", type: "TANAH_BANGUNAN", description: "Lahan proyek mixed-use 1,8 ha (SHM No. 4421)", owner: "PT Sentosa Properti Utama", appraisalValue: 800_000_000_000, appraisalDate: iso(-18), appraiser: "KJPP Sentra Nilai", coveragePct: 60 },
  { id: "col_5b", applicationId: "app_5", type: "TANAH_BANGUNAN", description: "Gedung komersial eksisting (SHM No. 3301)", owner: "PT Sentosa Properti Utama", appraisalValue: 400_000_000_000, appraisalDate: iso(-18), appraiser: "KJPP Sentra Nilai", coveragePct: 32 },
  { id: "col_6a", applicationId: "app_6", type: "TANAH_BANGUNAN", description: "Lahan PLTS 60 ha (HGU No. 771)", owner: "PT Energi Baru Terbarukan", appraisalValue: 320_000_000_000, appraisalDate: iso(-24), appraiser: "KJPP Energi Valuasi", coveragePct: 85 },
  { id: "col_6b", applicationId: "app_6", type: "EQUIPMENT", description: "Peralatan transmisi dan gardu induk", owner: "PT Energi Baru Terbarukan", appraisalValue: 140_000_000_000, appraisalDate: iso(-24), appraiser: "KJPP Energi Valuasi", coveragePct: 45 },
  { id: "col_7", applicationId: "app_7", type: "CORPORATE_GUARANTEE", description: "Corporate guarantee SPD Group (BUMN)", owner: "PT Sarana Pembangunan Daerah", appraisalValue: 110_000_000_000, appraisalDate: iso(-5), appraiser: "Internal", coveragePct: 105 },
];

// ------------------------------------------------------------ ratings & memos
const memoByApp: Record<string, Application["memo"]> = {
  app_1: {
    summary: "PT Nusantara Infrastruktur Tbk mengajukan Term Loan Rp 750 miliar untuk refinancing pinjaman sindikasi dan pembiayaan konstruksi ruas tol Krian–Legundi segmen 2. Grup mengoperasikan 3 konsesi tol dengan trafik stabil dan telah menyelesaikan dua refinancing tepat waktu.",
    strengths: ["EBITDA margin 25,0% dan interest coverage 5,0x", "Trafik tol tumbuh 8% YoY dengan toll revenue yang terdiversifikasi", "Dukungan Jaminan Pemerintah (APBN) atas 40% porsi pembiayaan proyek"],
    weaknesses: ["Leverage 2,5x dengan puncak utang pada 2028", "Konsentrasi pendapatan pada dua ruas tol utama"],
    mitigants: ["Rekening escrow untuk seluruh pendapatan tol", "Covenant DSCR minimum 1,25x dan negative pledge atas aset konsesi"],
    recommendation: "Menyetujui Term Loan Rp 750 miliar tenor 10 tahun dengan seluruh CP terpenuhi sebelum pencairan.",
    preparedBy: "Aditya Pratama", preparedAt: iso(-12),
  },
  app_3: {
    summary: "Fasilitas modal kerja revolving Rp 120 miliar untuk pembiayaan bahan baku dan biaya panen. Siklus kas didukung kontrak offtake dengan tiga pembeli utama.",
    strengths: ["Interest coverage 4,2x", "Kontrak offtake multi-tahun", "Agunan kebun dengan cover 125%"],
    weaknesses: ["Margin rentan terhadap harga CPO", "Konsentrasi pada tiga pembeli"],
    mitigants: ["Covenant current ratio minimum 1,2x", "Monitoring harga CPO bulanan"],
    recommendation: "Disetujui dengan limit revolving 12 bulan dan review tahunan.",
    preparedBy: "Maya Sari", preparedAt: iso(-58),
  },
  app_4: {
    summary: "Bank Garansi pelaksanaan proyek jembatan senilai Rp 45 miliar dengan counter-guarantee korporasi dan cash collateral 20%.",
    strengths: ["Exposure relatif kecil terhadap kapasitas grup", "Cash collateral 20%"],
    weaknesses: ["Risiko penyelesaian proyek", "Ketergantungan pada pembayaran termin pemerintah"],
    mitigants: ["Corporate guarantee grup", "Klausul klaim bersyarat"],
    recommendation: "Disetujui dengan limit BG 24 bulan.",
    preparedBy: "Maya Sari", preparedAt: iso(-30),
  },
  app_5: {
    summary: "Term Loan Rp 1,2 triliun untuk konstruksi mixed-use tower fase 3. Leverage grup 4,8x dengan rugi bersih dua tahun terakhir akibat beban bunga konstruksi; pra-penjualan baru mencapai 38%.",
    strengths: ["Lokasi prime dengan demand sewa perkantoran pulih", "Agunan lahan dan gedung eksisting senilai Rp 1,2 triliun"],
    weaknesses: ["Leverage 4,8x dan interest coverage 1,3x", "Pra-penjualan 38% di bawah asumsi 55%", "Rugi bersih 2024–2025"],
    mitigants: ["Grace period 30 bulan", "Escrow pra-penjualan dan DSRA 6 bulan", "Covenant pra-penjualan minimum 50% sebelum drawdown tahap 2"],
    recommendation: "Disetujui secara bersyarat dengan eskalasi ke Board Credit Committee dan covenant pra-penjualan yang ketat.",
    preparedBy: "Aditya Pratama", preparedAt: iso(-9),
  },
  app_6: {
    summary: "Term Loan Rp 300 miliar untuk PLTS 50 MW. Profil keuangan kuat, namun terdapat sengketa pajak senilai Rp 18 miliar yang belum final dan PPA belum ditandatangani.",
    strengths: ["EBITDA margin 29%", "Interest coverage 6,4x", "Dukungan off-taker PLN"],
    weaknesses: ["Sengketa pajak belum final", "PPA belum efektif"],
    mitigants: ["Escrow DSRA", "Jaminan induk"],
    recommendation: "Dikembalikan untuk kelengkapan dokumen PPA dan penyelesaian sengketa pajak.",
    preparedBy: "Aditya Pratama", preparedAt: iso(-22),
  },
};

const applications: Application[] = appSeeds.map((s) => {
  const colls = collaterals.filter((c) => c.applicationId === s.id);
  const borrower = borrowers.find((b) => b.id === s.borrowerId)!;
  const hasRating = s.status !== "DRAFT" && s.id !== "app_2";
  const rating = hasRating
    ? scoreRisk(borrower, financials, colls, s.analystId ?? "u_analyst1")
    : s.id === "app_2"
      ? scoreRisk(borrower, financials, colls, "u_analyst1")
      : undefined;
  return {
    id: s.id, code: s.code, opportunityId: s.opportunityId, borrowerId: s.borrowerId, segment: s.segment, product: s.product,
    purpose: s.purpose, requestedAmount: s.requestedAmount, currency: "IDR", tenorMonths: s.tenorMonths, pricingNote: s.pricingNote ?? "",
    projectName: s.projectName!, projectLocation: s.projectLocation!, projectValue: s.projectValue!, projectOwner: s.projectOwner!,
    projectStartDate: s.projectStartDate, projectEndDate: s.projectEndDate, fundingSource: s.fundingSource!,
    financingCategory: s.financingCategory!, contractType: s.contractType!, financingScheme: s.financingScheme!, akadType: s.akadType,
    isTakeOver: s.isTakeOver ?? false, isRestructuring: s.isRestructuring ?? false,
    status: s.status, ownerId: s.ownerId, analystId: s.analystId, submittedAt: s.submittedAt, decidedAt: s.decidedAt,
    cycle: s.cycle ?? 1, rating, memo: memoByApp[s.id], createdAt: s.createdAt!, updatedAt: s.updatedAt!,
  };
});
// app_2 is still being assessed: rating exists but memo not yet written
applications.find((a) => a.id === "app_2")!.memo = undefined;

// --------------------------------------------------------------- approvals
const approvalSteps: ApprovalStep[] = [];
const approvalDecisions: ApprovalDecision[] = [];

function membersOf(role: string): string[] {
  return users.filter((u) => u.role === role && u.id !== "u_head").map((u) => u.id);
}

function instantiateSteps(app: Application, mode: "active" | "done" | "partial" | "returned") {
  if (!app.rating) return;
  const matrix = resolveApprovalMatrix(doaRules, app.segment, app.requestedAmount, app.rating.grade).flat();
  matrix.forEach((tpl, idx) => {
    const seq = idx + 1;
    const stepId = `step_${app.id}_1_${seq}`;
    const base = { id: stepId, applicationId: app.id, cycle: 1, seq, title: tpl.title, role: tpl.role, requiredSignatures: tpl.signatures, slaHours: tpl.slaHours };
    if (mode === "done") {
      approvalSteps.push({ ...base, status: "APPROVED", dueAt: iso(-60 + seq), startedAt: iso(-62 + seq), completedAt: iso(-58 + seq) });
      const pool = membersOf(tpl.role);
      for (let i = 0; i < tpl.signatures; i++) {
        approvalDecisions.push({
          id: uid("dec"), stepId, applicationId: app.id, userId: pool[i % pool.length], decision: "APPROVE",
          comment: "Disetujui sesuai rekomendasi analis.", signatureRef: `SIG-${app.code}-${seq}-${i + 1}`, at: iso(-58 + seq),
        });
      }
    } else if (mode === "partial") {
      if (seq === 1) {
        approvalSteps.push({ ...base, status: "APPROVED", dueAt: iso(-3), startedAt: iso(-4), completedAt: iso(-3) });
        approvalDecisions.push({ id: uid("dec"), stepId, applicationId: app.id, userId: "u_comm2", actingForUserId: "u_head", decision: "APPROVE", comment: "Disetujui. Perhatikan covenant DSCR 1,25x dan monitoring trafik kuartalan.", signatureRef: `SIG-${app.code}-1-1`, at: iso(-3) });
      } else if (seq === 2) {
        approvalSteps.push({ ...base, status: "PENDING", dueAt: iso(1), startedAt: iso(-2) });
        approvalDecisions.push({ id: uid("dec"), stepId, applicationId: app.id, userId: "u_comm1", decision: "APPROVE", comment: "Setuju dengan catatan stress test trafik -15%.", signatureRef: `SIG-${app.code}-2-1`, at: iso(-2) });
      } else {
        approvalSteps.push({ ...base, status: "PENDING", dueAt: iso(3) });
      }
    } else if (mode === "returned" && seq === 1) {
      approvalSteps.push({ ...base, status: "RETURNED", dueAt: iso(-3), startedAt: iso(-4), completedAt: iso(-3) });
      approvalDecisions.push({ id: uid("dec"), stepId, applicationId: app.id, userId: "u_head", decision: "RETURN", comment: "Dikembalikan: PPA belum efektif dan sengketa pajak Rp 18 miliar belum final. Lengkapi dokumen dan perbarui analisis sensitivitas.", signatureRef: `SIG-${app.code}-1-R`, at: iso(-3) });
    } else if (mode === "returned") {
      approvalSteps.push({ ...base, status: "CANCELLED", dueAt: iso(-3) });
    }
  });
}

instantiateSteps(applications.find((a) => a.id === "app_1")!, "partial");
instantiateSteps(applications.find((a) => a.id === "app_3")!, "done");
instantiateSteps(applications.find((a) => a.id === "app_4")!, "done");
instantiateSteps(applications.find((a) => a.id === "app_6")!, "returned");

// -------------------------------------------------------------- conditions
const conditions: ConditionItem[] = [
  { id: uid("cp"), applicationId: "app_1", type: "CP", text: "Perjanjian kredit ditandatangani dan diaktakan", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_1", type: "CP", text: "Rekening escrow toll revenue dibuka dan di-pledge", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_1", type: "CP", text: "Bukti pelunasan pinjaman sindikasi lama", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_1", type: "COVENANT", text: "DSCR minimum 1,25x diuji setiap kuartal", mandatory: true, status: "OPEN" },

  { id: uid("cp"), applicationId: "app_2", type: "CP", text: "Persetujuan DPRD atas pinjaman daerah diterima", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_2", type: "CP", text: "Rekening escrow transfer DAU/DAK dibuka", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_2", type: "CP", text: "Cessie tagihan APBD didaftarkan", mandatory: true, status: "OPEN" },

  { id: uid("cp"), applicationId: "app_3", type: "CP", text: "Perjanjian kredit ditandatangani", mandatory: true, status: "SATISFIED", satisfiedBy: "u_legal", satisfiedAt: iso(-48), evidence: "Akta No. 112/2026" },
  { id: uid("cp"), applicationId: "app_3", type: "CP", text: "Pengikatan hak tanggungan SHGU No. 114", mandatory: true, status: "SATISFIED", satisfiedBy: "u_legal", satisfiedAt: iso(-46), evidence: "Sertifikat HT No. 8891/2026" },
  { id: uid("cp"), applicationId: "app_3", type: "CP", text: "Bukti penutupan asuransi kebun", mandatory: true, status: "SATISFIED", satisfiedBy: "u_legal", satisfiedAt: iso(-45), evidence: "Polis No. 7712" },
  { id: uid("cp"), applicationId: "app_3", type: "COVENANT", text: "Current ratio minimum 1,2x", mandatory: true, status: "SATISFIED", satisfiedBy: "u_analyst2", satisfiedAt: iso(-40) },

  { id: uid("cp"), applicationId: "app_4", type: "CP", text: "Perjanjian BG dan counter guarantee ditandatangani", mandatory: true, status: "SATISFIED", satisfiedBy: "u_legal", satisfiedAt: iso(-18), evidence: "Akta No. 087/2026" },
  { id: uid("cp"), applicationId: "app_4", type: "CP", text: "Penempatan cash collateral 20% (Rp 9 miliar)", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_4", type: "CP", text: "Surat kuasa klaim dari grup", mandatory: true, status: "OPEN" },

  { id: uid("cp"), applicationId: "app_5", type: "CP", text: "Covenant pra-penjualan minimum 50% sebelum drawdown tahap 2", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_5", type: "CP", text: "DSRA 6 bulan dibuka", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_5", type: "CP", text: "Pengikatan hak tanggungan lahan dan gedung", mandatory: true, status: "OPEN" },

  { id: uid("cp"), applicationId: "app_6", type: "CP", text: "PPA dengan PLN efektif", mandatory: true, status: "OPEN" },
  { id: uid("cp"), applicationId: "app_6", type: "CP", text: "Bukti penyelesaian sengketa pajak", mandatory: true, status: "OPEN" },
];

// ------------------------------------------------------------------- legal
const legalBindings: LegalBinding[] = [
  { id: uid("leg"), applicationId: "app_3", agreementType: "Perjanjian Kredit Modal Kerja", docNo: "Akta No. 112/2026", notary: "Notaris Handoko, S.H., M.Kn.", stampDuty: true, signingDate: iso(-48), status: "REGISTERED", notes: "Didaftarkan ke AHU dan telah diaktakan.", updatedBy: "u_legal", updatedAt: iso(-46) },
  { id: uid("leg"), applicationId: "app_4", agreementType: "Perjanjian Bank Garansi & Counter Guarantee", docNo: "Draft Rev.2", notary: "Notaris Handoko, S.H., M.Kn.", stampDuty: false, status: "DRAFTED", notes: "Menunggu konfirmasi klausul klaim dari nasabah.", updatedBy: "u_legal", updatedAt: iso(-4) },
];

// ------------------------------------------------------------------ limits
const limits: LimitRecord[] = [
  {
    id: "lim_1", applicationId: "app_3", facilityId: "fac_3", facilityName: "KMK Revolving — Musim Panen", currency: "IDR",
    approvedAmount: 100_000_000_000, utilized: 40_000_000_000, effectiveFrom: iso(-44), expiryDate: iso(320), status: "ACTIVE",
    lmsRef: "LMS-LIM-000342", bookedBy: "u_ops", bookedAt: iso(-44),
    transactionNo: 1, isMain: true, contractType: "KMK", financingScheme: "CONVENTIONAL",
    outstandingPrincipal: 40_000_000_000, firstDrawdownDate: iso(-6), availabilityEndDate: iso(320), targetDisbursementDate: iso(20),
    gracePeriodMonths: 0, targetUtilizationPct: 90, insuranceRequired: false,
    notes: "Limit utama revolving; pencairan tunduk pada sisa plafon dan covenant current ratio.",
  },
  {
    id: "lim_2", applicationId: "app_3", facilityId: "fac_3b", facilityName: "Sub-limit BG — Supplier", currency: "IDR",
    approvedAmount: 20_000_000_000, utilized: 0, effectiveFrom: iso(-44), expiryDate: iso(320), status: "ACTIVE",
    lmsRef: "LMS-LIM-000343", bookedBy: "u_ops", bookedAt: iso(-44),
    transactionNo: 2, isMain: false, contractType: "BG", financingScheme: "CONVENTIONAL",
    outstandingPrincipal: 0, availabilityEndDate: iso(320), targetDisbursementDate: iso(30),
    gracePeriodMonths: 0, targetUtilizationPct: 50, insuranceRequired: false,
    notes: "Sub-limit bank garansi pemasok di bawah fasilitas KMK.",
  },
];

// ------------------------------------------------------------ disbursements
const disbursements: Disbursement[] = [
  { id: "dis_1", applicationId: "app_3", limitId: "lim_1", reference: "DIS-2026-0188", amount: 40_000_000_000, valueDate: iso(-6), method: "TRANSFER", beneficiaryName: "PT Agro Lestari Mandiri", beneficiaryAccount: "123-00-0456789-1", beneficiaryBank: "Bank Nusa Cab. Surabaya", status: "ACKNOWLEDGED", requestedBy: "u_rm1", checkedBy: "u_ops", approvedBy: "u_head", lmsTxnId: "LMS-TX-88213", notes: "Pencairan tahap 1 untuk pembelian bahan baku.", createdAt: iso(-8), updatedAt: iso(-6) },
  { id: "dis_2", applicationId: "app_3", limitId: "lim_1", reference: "DIS-2026-0191", amount: 25_000_000_000, valueDate: iso(2), method: "TRANSFER", beneficiaryName: "CV Mitra Tani Sejahtera", beneficiaryAccount: "987-00-0112233-4", beneficiaryBank: "Bank Nusa Cab. Sidoarjo", status: "CHECKED", requestedBy: "u_rm1", checkedBy: "u_ops", notes: "Pembayaran pemasok pupuk.", createdAt: iso(-1), updatedAt: iso(-1) },
  { id: "dis_3", applicationId: "app_3", limitId: "lim_1", reference: "DIS-2026-0190", amount: 15_000_000_000, valueDate: iso(-4), method: "RTGS", beneficiaryName: "PT Benih Unggul Nusantara", beneficiaryAccount: "555-00-9988776-6", beneficiaryBank: "Bank Mandiri Cab. Surabaya", status: "FAILED", requestedBy: "u_rm1", checkedBy: "u_ops", approvedBy: "u_head", notes: "Gagal: timeout dari LMS, perlu retry.", createdAt: iso(-5), updatedAt: iso(-4) },
  { id: "dis_4", applicationId: "app_3", limitId: "lim_1", reference: "DIS-2026-0192", amount: 10_000_000_000, valueDate: iso(3), method: "TRANSFER", beneficiaryName: "PT Agro Lestari Mandiri", beneficiaryAccount: "123-00-0456789-1", beneficiaryBank: "Bank Nusa Cab. Surabaya", status: "APPROVED", requestedBy: "u_rm1", checkedBy: "u_ops", approvedBy: "u_ops", notes: "Menunggu pengiriman instruksi ke LMS.", createdAt: iso(-1), updatedAt: iso(-1) },
];

// ------------------------------------------------------------------ outbox
const outbox: OutboxMessage[] = [
  { id: "ob_1", kind: "LIMIT_BOOKING", refId: "lim_1", applicationId: "app_3", idempotencyKey: "lim-lim_1-v1", payload: { limitRef: "LMS-LIM-000342", facility: "KMK-REV-2026-0003", amount: 120_000_000_000, currency: "IDR", effectiveFrom: iso(-44), expiry: iso(320) }, status: "ACKED", attempts: 1, createdAt: iso(-44), updatedAt: iso(-44) },
  { id: "ob_2", kind: "DISBURSEMENT", refId: "dis_1", applicationId: "app_3", idempotencyKey: "dis-dis_1", payload: { txnRef: "DIS-2026-0188", limitRef: "LMS-LIM-000342", amount: 40_000_000_000, valueDate: iso(-6), beneficiary: "PT Agro Lestari Mandiri" }, status: "ACKED", attempts: 1, createdAt: iso(-6), updatedAt: iso(-6) },
  { id: "ob_3", kind: "DISBURSEMENT", refId: "dis_3", applicationId: "app_3", idempotencyKey: "dis-dis_3", payload: { txnRef: "DIS-2026-0190", limitRef: "LMS-LIM-000342", amount: 15_000_000_000, valueDate: iso(-4) }, status: "FAILED", attempts: 3, lastError: "HTTP 504 gateway timeout from LMS (attempt 3/5)", createdAt: iso(-4), updatedAt: iso(-4) },
  { id: "ob_4", kind: "DISBURSEMENT", refId: "dis_4", applicationId: "app_3", idempotencyKey: "dis-dis_4", payload: { txnRef: "DIS-2026-0192", limitRef: "LMS-LIM-000342", amount: 10_000_000_000, valueDate: iso(3) }, status: "QUEUED", attempts: 0, createdAt: iso(-1), updatedAt: iso(-1) },
];

// ----------------------------------------------------------- notifications
const notifications: Notification[] = [
  { id: uid("ntf"), userId: "u_comm1", kind: "TASK", title: "Persetujuan menunggu: LA-2026-0001", body: "Term Loan PT Nusantara Infrastruktur Rp 750 miliar menunggu tanda tangan Komite Kredit (1 dari 3).", link: "/applications/app_1", read: false, at: iso(-2) },
  { id: uid("ntf"), userId: "u_comm2", kind: "TASK", title: "Delegasi aktif dari Hendra Wijaya", body: "Anda ditunjuk sebagai pejabat pengganti untuk persetujuan kredit hingga Rp 1 triliun s.d. 3 Des 2026.", link: "/admin/delegations", read: false, at: iso(-2) },
  { id: uid("ntf"), userId: "u_comm3", kind: "TASK", title: "Persetujuan menunggu: LA-2026-0001", body: "Term Loan PT Nusantara Infrastruktur menunggu tanda tangan Komite Kredit.", link: "/applications/app_1", read: false, at: iso(-2) },
  { id: uid("ntf"), userId: "u_analyst1", kind: "DOCUMENT", title: "Dokumen ditolak: MUN-05", body: "SK KPA pada LA-2026-0002 ditolak Legal. Mohon lengkapi dokumen pengganti.", link: "/applications/app_2", read: false, at: iso(-3) },
  { id: uid("ntf"), userId: "u_head", kind: "SLA", title: "SLA hampir jatuh tempo", body: "Board Credit Committee LA-2026-0001 jatuh tempo dalam 3 hari.", link: "/applications/app_1", read: false, at: iso(-1) },
  { id: uid("ntf"), userId: "u_ops", kind: "SYSTEM", title: "Pencairan gagal dikirim ke LMS", body: "DIS-2026-0190 gagal setelah 3 percobaan. Periksa antrian interface.", link: "/interfaces", read: false, at: iso(-4) },
  { id: uid("ntf"), userId: "u_rm1", kind: "INFO", title: "Pengajuan dikembalikan", body: "LA-2026-0006 dikembalikan oleh Kepala Kredit. Lihat catatan pada alur persetujuan.", link: "/applications/app_6", read: false, at: iso(-3) },
  { id: uid("ntf"), userId: "u_legal", kind: "TASK", title: "Draft perjanjian menunggu review", body: "Perjanjian BG PT Bumi Karya (LA-2026-0004) berstatus Draft Rev.2.", link: "/applications/app_4", read: false, at: iso(-4) },
];

// ------------------------------------------------------------------- audit
const audits: AuditEntry[] = [
  { id: uid("aud"), at: iso(-1), actorId: "u_rm1", actorName: "Budi Hartono", action: "DISBURSEMENT_REQUEST", entity: "Disbursement", entityId: "dis_2", summary: "Mengajukan pencairan DIS-2026-0191 senilai Rp 25 miliar" },
  { id: uid("aud"), at: iso(-3), actorId: "u_head", actorName: "Hendra Wijaya", action: "APPROVAL_RETURN", entity: "Application", entityId: "app_6", summary: "Mengembalikan LA-2026-0006 untuk revisi" },
  { id: uid("aud"), at: iso(-3), actorId: "u_comm2", actorName: "Rudi Santoso", action: "APPROVAL_SIGN", entity: "ApprovalStep", entityId: "step_app_1_1_1", summary: "Menandatangani atas nama Hendra Wijaya (delegasi)" },
  { id: uid("aud"), at: iso(-4), actorId: "u_legal", actorName: "Anton Nugroho", action: "LEGAL_UPDATE", entity: "LegalBinding", entityId: "leg_app_4", summary: "Memperbarui draft perjanjian BG menjadi Rev.2" },
  { id: uid("aud"), at: iso(-44), actorId: "u_ops", actorName: "Fitri Handayani", action: "LIMIT_BOOK", entity: "Limit", entityId: "lim_1", summary: "Membukukan limit Rp 120 miliar ke LMS (LMS-LIM-000342)" },
  { id: uid("aud"), at: iso(-50), actorId: "u_head", actorName: "Hendra Wijaya", action: "APPROVAL_FINAL", entity: "Application", entityId: "app_3", summary: "Menyetujui LA-2026-0003 secara final" },
];

// ----------------------------------------------------------------- metadata
const db: DB = {
  meta: { version: 1, seededAt: new Date().toISOString() },
  users, borrowers, opportunities, applications, facilities, documents, financials, collaterals,
  approvalSteps, approvalDecisions, conditions, legalBindings, limits, disbursements, outbox,
  notifications, audits, delegations, doaRules, docTemplates,
  sequences: { APP: 7, OPP: 9, LIM: 1, DIS: 192 },
};

writeDB(db);
console.log(`Seeded ${applications.length} applications, ${approvalSteps.length} approval steps, ${documents.length} documents.`);
console.log(`Approval matrix check — app_1:`, resolveApprovalMatrix(doaRules, "CORPORATE", 750_000_000_000, applications[0].rating!.grade).flat().map((s) => `${s.title}(${s.signatures})`).join(" -> "));
console.log(`Ratings:`, applications.map((a) => `${a.code}:${a.rating?.grade ?? "-"}`).join(" "));
