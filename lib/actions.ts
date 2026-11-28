"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { mutate, nextSequence, nowISO, addHours, readDB, uid } from "./db";
import { actingFor, activeDelegationsFor, requireUser } from "./auth";
import {
  canSubmitForApproval,
  documentSummary,
  profileCompleteness,
  requiredTemplatesFor,
  resolveApprovalMatrix,
  scoreRisk,
  documentSummary as docSummary,
} from "./workflow";
import type {
  AkadType,
  Application,
  ApprovalStep,
  Borrower,
  BusinessScale,
  ConditionItem,
  ContractType,
  DB,
  DebtorCategory,
  Disbursement,
  FinancingCategory,
  FinancingScheme,
  LegalForm,
  Notification,
  OwnershipType,
  Role,
  ShareholderType,
  User,
} from "./types";
import type { Segment } from "./types";

const YEAR = new Date().getFullYear();

function flash(returnTo: string, text: string, kind: "ok" | "err" = "ok"): never {
  const sep = returnTo.includes("?") ? "&" : "?";
  redirect(`${returnTo}${sep}${kind}=${encodeURIComponent(text)}`);
}

function guard(user: User, roles: Role[]) {
  if (!roles.includes(user.role)) throw new Error(`Aksi ini hanya untuk peran: ${roles.join(", ")}.`);
}

function optDate(v: FormDataEntryValue | null): string | undefined {
  const s = String(v || "").trim();
  if (!s) return undefined;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function enumOf<T extends string>(fd: FormData, key: string, allowed: readonly T[], fallback: T): T {
  const v = String(fd.get(key) || "");
  return allowed.includes(v as T) ? (v as T) : fallback;
}

function canEditProfile(app: Application, user: User): boolean {
  return user.role === "ADMIN" || (user.role === "RM" && app.ownerId === user.id);
}

function canEditBorrower(db: DB, borrowerId: string, user: User): boolean {
  if (user.role === "ADMIN") return true;
  if (user.role !== "RM") return false;
  return (
    db.opportunities.some((o) => o.borrowerId === borrowerId && o.ownerId === user.id) ||
    db.applications.some((a) => a.borrowerId === borrowerId && a.ownerId === user.id)
  );
}

function notify(db: DB, userIds: string[], n: Omit<Notification, "id" | "at" | "read" | "userId">) {
  for (const userId of new Set(userIds)) {
    db.notifications.unshift({ id: uid("ntf"), userId, at: nowISO(), read: false, ...n });
  }
}

function notifyRole(db: DB, role: Role, n: Omit<Notification, "id" | "at" | "read" | "userId">) {
  notify(db, db.users.filter((u) => u.role === role && u.active).map((u) => u.id), n);
}

function notifyApprovers(db: DB, step: ApprovalStep, n: Omit<Notification, "id" | "at" | "read" | "userId">) {
  const roleUsers = db.users.filter((u) => u.role === step.role && u.active).map((u) => u.id);
  const delegates = db.delegations
    .filter((d) => d.active && db.users.find((u) => u.id === d.delegatorId)?.role === step.role)
    .map((d) => d.delegateId);
  notify(db, [...roleUsers, ...delegates], n);
}

function audit(db: DB, user: User, action: string, entity: string, entityId: string, summary: string) {
  db.audits.unshift({
    id: uid("aud"), at: nowISO(), actorId: user.id, actorName: user.name, action, entity, entityId, summary,
  });
}

function findApp(db: DB, id: string): Application {
  const app = db.applications.find((a) => a.id === id);
  if (!app) throw new Error("Pengajuan tidak ditemukan.");
  return app;
}

function defaultConditions(app: Application): ConditionItem[] {
  const base: Array<[string, "CP" | "COVENANT"]> = [
    ["Perjanjian kredit ditandatangani dan diaktakan", "CP"],
    ["Agunan telah diikat sempurna (hak tanggungan / cessie)", "CP"],
    ["Asuransi agunan aktif atas nama bank", "CP"],
    ["Covenant keuangan dilaporkan setiap kuartal", "COVENANT"],
  ];
  if (app.segment === "MUNICIPAL") {
    base.unshift(["Rekening escrow transfer DAU/DAK dibuka dan di-pledge", "CP"]);
  }
  return base.map(([text, type]) => ({
    id: uid("cp"), applicationId: app.id, text, type, mandatory: true, status: "OPEN" as const,
  }));
}

// ------------------------------------------------------------------ auth
export async function loginAs(formData: FormData) {
  const id = String(formData.get("userId"));
  const store = await cookies();
  store.set("los_uid", id, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  redirect("/");
}

export async function logout() {
  const store = await cookies();
  store.delete("los_uid");
  redirect("/login");
}

// -------------------------------------------------------------- pipeline
export async function createOpportunity(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/pipeline");
  try {
    guard(user, ["RM"]);
    mutate((db) => {
      const mode = String(formData.get("debtorMode") || "existing");
      let borrower: Borrower | undefined;
      if (mode === "new") {
        const name = String(formData.get("newDebtorName") || "").trim();
        if (!name) throw new Error("Nama debitur baru wajib diisi.");
        const shareholderName = String(formData.get("shareholderName") || "").trim();
        const shareholderPct = Number(formData.get("shareholderPct") || 0);
        borrower = {
          id: uid("b"), name, groupName: String(formData.get("newGroupName") || name),
          groupCode: String(formData.get("newGroupCode") || "") || undefined,
          segment: enumOf(formData, "newSegment", ["CORPORATE", "SOE", "MUNICIPAL"] as const, "CORPORATE"),
          sector: String(formData.get("newSector") || "Lainnya"),
          npwp: String(formData.get("newNpwp") || ""), city: String(formData.get("newCity") || ""),
          relationshipSince: String(YEAR), externalRating: "Internal (belum diperingkat)",
          kycStatus: "PENDING", groupExposure: 0,
          apbdRegion: String(formData.get("newSegment")) === "MUNICIPAL" ? String(formData.get("newCity") || "") : undefined,
          legalForm: enumOf(formData, "newLegalForm", ["PT", "PT_TBK", "PERUM", "PERUMDA", "BUMD", "KOPERASI", "YAYASAN", "PEMERINTAH"] as const, "PT"),
          ownershipType: enumOf(formData, "newOwnershipType", ["BUMN", "BUMD", "SWASTA_NASIONAL", "SWASTA_ASING", "PEMERINTAH", "CAMPURAN"] as const, "SWASTA_NASIONAL"),
          status: "PROSPECT",
          debtorCategory: enumOf(formData, "newDebtorCategory", ["KORPORASI", "MENENGAH", "KECIL", "PEMERINTAH"] as const, "KORPORASI"),
          businessScale: enumOf(formData, "newBusinessScale", ["BESAR", "MENENGAH", "KECIL"] as const, "MENENGAH"),
          goPublic: formData.get("newGoPublic") === "on",
          industryCode: String(formData.get("newIndustryCode") || ""), industryName: String(formData.get("newIndustryName") || ""),
          establishmentDate: String(formData.get("newEstablishmentDate") || ""), nib: String(formData.get("newNib") || ""),
          phone: String(formData.get("newPhone") || ""), email: String(formData.get("newEmail") || ""),
          address: String(formData.get("newAddress") || ""), province: String(formData.get("newProvince") || ""),
          postalCode: String(formData.get("newPostalCode") || ""),
          shareholders: shareholderName && shareholderPct > 0 ? [{
            name: shareholderName,
            type: enumOf(formData, "shareholderType", ["INDIVIDU", "BADAN_HUKUM", "PEMERINTAH"] as const, "BADAN_HUKUM"),
            ownershipPct: shareholderPct, country: String(formData.get("shareholderCountry") || "ID"),
            controller: formData.get("shareholderController") === "on",
          }] : [],
        };
        db.borrowers.push(borrower);
      } else {
        borrower = db.borrowers.find((b) => b.id === String(formData.get("borrowerId")));
        if (!borrower) throw new Error("Nasabah tidak ditemukan.");
      }

      const amount = Number(formData.get("amount"));
      if (!Number.isFinite(amount) || amount <= 0) throw new Error("Nilai indikatif harus lebih dari nol.");
      const closeDate = optDate(formData.get("targetCloseDate"));
      if (!closeDate) throw new Error("Target closing wajib diisi.");
      const product = enumOf(formData, "product", ["TERM_LOAN", "WORKING_CAPITAL", "PROJECT_FINANCE", "BANK_GUARANTEE", "LC", "OD"] as const, "TERM_LOAN");
      const defaultCategory: FinancingCategory = product === "TERM_LOAN" ? "INVESTASI" : product === "PROJECT_FINANCE" ? "PROYEK" : product === "BANK_GUARANTEE" || product === "LC" ? "TRADE_FINANCE" : "MODAL_KERJA";
      const defaultContract: ContractType = product === "TERM_LOAN" ? "KI" : product === "PROJECT_FINANCE" ? "PROJECT_FINANCE" : product === "BANK_GUARANTEE" ? "BG" : product === "LC" ? "LC" : "KMK";
      const scheme = enumOf(formData, "financingScheme", ["CONVENTIONAL", "SYARIAH"] as const, "CONVENTIONAL");
      const code = `OPP-${YEAR}-${nextSequence(db, "OPP")}`;
      db.opportunities.unshift({
        id: uid("opp"), code, borrowerId: borrower.id, segment: borrower.segment, product,
        expectedAmount: amount, currency: "IDR", stage: "PROSPECT",
        probability: Number(formData.get("probability") || 25), ownerId: user.id,
        source: String(formData.get("source") || "Relationship existing"), targetCloseDate: closeDate,
        notes: String(formData.get("notes") || ""),
        projectName: String(formData.get("projectName") || `${borrower.name} — ${product}`),
        projectLocation: String(formData.get("projectLocation") || borrower.city),
        projectValue: Number(formData.get("projectValue") || amount),
        projectOwner: String(formData.get("projectOwner") || borrower.name),
        projectStartDate: optDate(formData.get("projectStartDate")), projectEndDate: optDate(formData.get("projectEndDate")),
        fundingSource: String(formData.get("fundingSource") || "Belum ditentukan"),
        financingCategory: enumOf(formData, "financingCategory", ["MODAL_KERJA", "INVESTASI", "PROYEK", "TRADE_FINANCE"] as const, defaultCategory),
        contractType: enumOf(formData, "contractType", ["KMK", "KI", "PROJECT_FINANCE", "BG", "LC", "OD", "SYNDICATION"] as const, defaultContract),
        financingScheme: scheme,
        akadType: scheme === "SYARIAH" ? enumOf(formData, "akadType", ["MURABAHAH", "MUDHARABAH", "MUSYARAKAH", "IJARAH"] as const, "MURABAHAH") : undefined,
        isTakeOver: formData.get("isTakeOver") === "on", isRestructuring: formData.get("isRestructuring") === "on",
        createdAt: nowISO(), updatedAt: nowISO(),
      });
      audit(db, user, "OPP_CREATE", "Opportunity", code, `Menambah prospek ${borrower.name} senilai Rp ${new Intl.NumberFormat("id-ID").format(amount)}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Prospek baru beserta profil debitur ditambahkan ke pipeline.");
}

export async function moveOpportunity(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/pipeline");
  try {
    guard(user, ["RM", "ADMIN"]);
    mutate((db) => {
      const opp = db.opportunities.find((o) => o.id === String(formData.get("id")));
      if (!opp) throw new Error("Prospek tidak ditemukan.");
      opp.stage = String(formData.get("stage")) as typeof opp.stage;
      opp.probability = Number(formData.get("probability") ?? opp.probability);
      opp.updatedAt = nowISO();
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Tahap pipeline diperbarui.");
}

export async function convertOpportunity(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/pipeline");
  let newId = "";
  try {
    guard(user, ["RM", "ADMIN"]);
    mutate((db) => {
      const opp = db.opportunities.find((o) => o.id === String(formData.get("id")));
      if (!opp) throw new Error("Prospek tidak ditemukan.");
      if (opp.stage !== "WON") throw new Error("Hanya prospek yang dimenangkan dapat dikonversi.");
      if (db.applications.some((a) => a.opportunityId === opp.id)) throw new Error("Prospek ini sudah dikonversi.");
      const borrower = db.borrowers.find((b) => b.id === opp.borrowerId)!;
      const profile = profileCompleteness(borrower);
      if (!profile.ok) {
        throw new Error(`Profil debitur belum lengkap untuk konversi: ${profile.missing.join("; ")}. Lengkapi melalui tautan Profil debitur pada kartu pipeline.`);
      }
      const code = `LA-${YEAR}-${nextSequence(db, "APP")}`;
      const appId = uid("app");
      newId = appId;
      db.applications.unshift({
        id: appId, code, opportunityId: opp.id, borrowerId: opp.borrowerId, segment: opp.segment,
        product: opp.product, purpose: opp.notes || opp.projectName, requestedAmount: opp.expectedAmount, currency: "IDR",
        tenorMonths: 12, pricingNote: "", status: "DRAFT", ownerId: user.id, cycle: 0,
        projectName: opp.projectName, projectLocation: opp.projectLocation, projectValue: opp.projectValue,
        projectOwner: opp.projectOwner, projectStartDate: opp.projectStartDate, projectEndDate: opp.projectEndDate,
        fundingSource: opp.fundingSource, financingCategory: opp.financingCategory, contractType: opp.contractType,
        financingScheme: opp.financingScheme, akadType: opp.akadType,
        isTakeOver: opp.isTakeOver, isRestructuring: opp.isRestructuring,
        createdAt: nowISO(), updatedAt: nowISO(),
      });
      db.facilities.push({
        id: uid("fac"), applicationId: appId, product: opp.product, name: `Fasilitas Utama ${code}`,
        amount: opp.expectedAmount, currency: "IDR", tenorMonths: 12, rateType: "FLOATING", ratePct: 0,
        purpose: opp.notes || opp.projectName,
        transactionNo: 1, isMain: true, contractType: opp.contractType, financingCategory: opp.financingCategory,
        financingScheme: opp.financingScheme, akadType: opp.akadType, availabilityMonths: 12, gracePeriodMonths: 0,
        targetDisbursementDate: new Date(Date.now() + 60 * 86_400_000).toISOString(), insuranceRequired: false,
      });
      borrower.status = "ACTIVE";
      for (const t of requiredTemplatesFor(db.docTemplates, borrower.segment)) {
        db.documents.push({
          id: uid("doc"), applicationId: appId, templateCode: t.code, name: t.name, category: t.category,
          mandatory: t.mandatory, stage: t.stage, status: "MISSING",
        });
      }
      audit(db, user, "APPLICATION_CREATE", "Application", appId, `Membuat pengajuan ${code} dari prospek ${opp.code} (${borrower.name})`);
      notifyRole(db, "ANALYST", { kind: "INFO", title: `Pengajuan baru ${code}`, body: `${borrower.name} — ${opp.expectedAmount.toLocaleString("id-ID")}`, link: `/applications/${appId}` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(`/applications/${newId}`, "Pengajuan berhasil dibuat dari pipeline. Lengkapi data lalu ajukan.");
}

// ------------------------------------------------------- debtor profile
export async function updateProfile(formData: FormData) {
  const user = await requireUser();
  const appId = String(formData.get("applicationId") || "");
  const borrowerId = String(formData.get("borrowerId") || "");
  const returnTo = String(formData.get("returnTo") || (appId ? `/applications/${appId}?tab=profil` : `/borrowers/${borrowerId}`));
  try {
    mutate((db) => {
      const app = appId ? findApp(db, appId) : undefined;
      if (app) {
        if (!canEditProfile(app, user)) throw new Error("Hanya RM pemilik pengajuan atau Administrator yang dapat mengubah profil.");
        if (["CLOSED", "CANCELLED"].includes(app.status)) throw new Error("Pengajuan sudah ditutup.");
      }
      const borrower = app ? db.borrowers.find((b) => b.id === app.borrowerId) : db.borrowers.find((b) => b.id === borrowerId);
      if (!borrower) throw new Error("Debitur tidak ditemukan.");
      if (!app && !canEditBorrower(db, borrower.id, user)) {
        throw new Error("Hanya RM pemilik prospek/pengajuan atau Administrator yang dapat mengubah profil.");
      }
      const name = String(formData.get("name") || "").trim();
      if (!name) throw new Error("Nama debitur wajib diisi.");
      borrower.name = name;
      borrower.groupName = String(formData.get("groupName") || "");
      borrower.groupCode = String(formData.get("groupCode") || "") || undefined;
      borrower.npwp = String(formData.get("npwp") || "");
      borrower.city = String(formData.get("city") || "");
      borrower.relationshipSince = String(formData.get("relationshipSince") || borrower.relationshipSince);
      borrower.externalRating = String(formData.get("externalRating") || borrower.externalRating);
      borrower.legalForm = enumOf(formData, "legalForm", ["PT", "PT_TBK", "PERUM", "PERUMDA", "BUMD", "KOPERASI", "YAYASAN", "PEMERINTAH"] as const, borrower.legalForm);
      borrower.ownershipType = enumOf(formData, "ownershipType", ["BUMN", "BUMD", "SWASTA_NASIONAL", "SWASTA_ASING", "PEMERINTAH", "CAMPURAN"] as const, borrower.ownershipType);
      borrower.status = enumOf(formData, "borrowerStatus", ["PROSPECT", "ACTIVE", "INACTIVE"] as const, borrower.status);
      borrower.debtorCategory = enumOf(formData, "debtorCategory", ["KORPORASI", "MENENGAH", "KECIL", "PEMERINTAH"] as const, borrower.debtorCategory);
      borrower.businessScale = enumOf(formData, "businessScale", ["BESAR", "MENENGAH", "KECIL"] as const, borrower.businessScale);
      borrower.goPublic = formData.get("goPublic") === "on";
      borrower.industryCode = String(formData.get("industryCode") || "");
      borrower.industryName = String(formData.get("industryName") || "");
      borrower.establishmentDate = String(formData.get("establishmentDate") || borrower.establishmentDate);
      borrower.nib = String(formData.get("nib") || "");
      borrower.phone = String(formData.get("phone") || "");
      borrower.email = String(formData.get("email") || "");
      borrower.address = String(formData.get("address") || "");
      borrower.province = String(formData.get("province") || "");
      borrower.postalCode = String(formData.get("postalCode") || "");
      if ((app?.segment ?? borrower.segment) === "MUNICIPAL") borrower.apbdRegion = String(formData.get("apbdRegion") || borrower.apbdRegion || "");

      if (app) {
        app.projectName = String(formData.get("projectName") || app.projectName);
        app.projectLocation = String(formData.get("projectLocation") || app.projectLocation);
        app.projectValue = Number(formData.get("projectValue") || app.projectValue);
        app.projectOwner = String(formData.get("projectOwner") || app.projectOwner);
        app.projectStartDate = optDate(formData.get("projectStartDate")) ?? app.projectStartDate;
        app.projectEndDate = optDate(formData.get("projectEndDate")) ?? app.projectEndDate;
        app.fundingSource = String(formData.get("fundingSource") || app.fundingSource);
        app.financingCategory = enumOf(formData, "financingCategory", ["MODAL_KERJA", "INVESTASI", "PROYEK", "TRADE_FINANCE"] as const, app.financingCategory);
        app.contractType = enumOf(formData, "contractType", ["KMK", "KI", "PROJECT_FINANCE", "BG", "LC", "OD", "SYNDICATION"] as const, app.contractType);
        app.financingScheme = enumOf(formData, "financingScheme", ["CONVENTIONAL", "SYARIAH"] as const, app.financingScheme);
        app.akadType = app.financingScheme === "SYARIAH"
          ? enumOf(formData, "akadType", ["MURABAHAH", "MUDHARABAH", "MUSYARAKAH", "IJARAH"] as const, app.akadType ?? "MURABAHAH")
          : undefined;
        app.isTakeOver = formData.get("isTakeOver") === "on";
        app.isRestructuring = formData.get("isRestructuring") === "on";
        app.updatedAt = nowISO();

        const main = db.facilities.find((f) => f.applicationId === app.id && f.isMain);
        if (main) {
          main.contractType = app.contractType;
          main.financingCategory = app.financingCategory;
          main.financingScheme = app.financingScheme;
          main.akadType = app.akadType;
        }
      }
      const profile = profileCompleteness(borrower);
      audit(db, user, "PROFILE_UPDATE", "Borrower", borrower.id, `Memperbarui profil SLIK ${borrower.name}${profile.ok ? "" : ` (belum lengkap: ${profile.missing.length} item)`}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Profil debitur dan klasifikasi pembiayaan disimpan.");
}

export async function addShareholder(formData: FormData) {
  const user = await requireUser();
  const appId = String(formData.get("applicationId") || "");
  const borrowerId = String(formData.get("borrowerId") || "");
  const returnTo = String(formData.get("returnTo") || (appId ? `/applications/${appId}?tab=profil` : `/borrowers/${borrowerId}`));
  try {
    mutate((db) => {
      const app = appId ? findApp(db, appId) : undefined;
      if (app && !canEditProfile(app, user)) throw new Error("Hanya RM pemilik pengajuan atau Administrator yang dapat mengubah pemegang saham.");
      const borrower = app ? db.borrowers.find((b) => b.id === app.borrowerId) : db.borrowers.find((b) => b.id === borrowerId);
      if (!borrower) throw new Error("Debitur tidak ditemukan.");
      if (!app && !canEditBorrower(db, borrower.id, user)) throw new Error("Hanya RM pemilik prospek/pengajuan atau Administrator yang dapat mengubah pemegang saham.");
      const name = String(formData.get("name") || "").trim();
      const pct = Number(formData.get("ownershipPct"));
      if (!name) throw new Error("Nama pemegang saham wajib diisi.");
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) throw new Error("Persentase kepemilikan harus 0–100%.");
      const total = borrower.shareholders.reduce((s, x) => s + x.ownershipPct, 0);
      if (total + pct > 100.5) throw new Error(`Total kepemilikan melebihi 100% (saat ini ${total.toFixed(1)}%).`);
      const controller = formData.get("controller") === "on";
      if (controller) borrower.shareholders.forEach((s) => { s.controller = false; });
      borrower.shareholders.push({
        name, ownershipPct: pct,
        type: enumOf(formData, "type", ["INDIVIDU", "BADAN_HUKUM", "PEMERINTAH"] as const, "BADAN_HUKUM"),
        country: String(formData.get("country") || "ID").toUpperCase(), controller,
      });
      audit(db, user, "SHAREHOLDER_ADD", "Borrower", borrower.id, `Menambah pemegang saham ${name} ${pct}% (${app?.code ?? "master nasabah"})`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pemegang saham ditambahkan.");
}

export async function updateShareholder(formData: FormData) {
  const user = await requireUser();
  const appId = String(formData.get("applicationId") || "");
  const borrowerId = String(formData.get("borrowerId") || "");
  const returnTo = String(formData.get("returnTo") || (appId ? `/applications/${appId}?tab=profil` : `/borrowers/${borrowerId}`));
  try {
    mutate((db) => {
      const app = appId ? findApp(db, appId) : undefined;
      if (app && !canEditProfile(app, user)) throw new Error("Hanya RM pemilik pengajuan atau Administrator yang dapat mengubah pemegang saham.");
      const borrower = app ? db.borrowers.find((b) => b.id === app.borrowerId) : db.borrowers.find((b) => b.id === borrowerId);
      if (!borrower) throw new Error("Debitur tidak ditemukan.");
      if (!app && !canEditBorrower(db, borrower.id, user)) throw new Error("Hanya RM pemilik prospek/pengajuan atau Administrator yang dapat mengubah pemegang saham.");
      const idx = Number(formData.get("index"));
      const sh = borrower.shareholders[idx];
      if (!sh) throw new Error("Pemegang saham tidak ditemukan.");
      const pct = Number(formData.get("ownershipPct"));
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) throw new Error("Persentase kepemilikan harus 0–100%.");
      const others = borrower.shareholders.reduce((s, x, i) => s + (i === idx ? 0 : x.ownershipPct), 0);
      if (others + pct > 100.5) throw new Error(`Total kepemilikan melebihi 100% (di luar baris ini ${others.toFixed(1)}%).`);
      const controller = formData.get("controller") === "on";
      if (controller) borrower.shareholders.forEach((s, i) => { if (i !== idx) s.controller = false; });
      sh.name = String(formData.get("name") || sh.name);
      sh.ownershipPct = pct;
      sh.type = enumOf(formData, "type", ["INDIVIDU", "BADAN_HUKUM", "PEMERINTAH"] as const, sh.type);
      sh.country = String(formData.get("country") || sh.country).toUpperCase();
      sh.controller = controller;
      audit(db, user, "SHAREHOLDER_UPDATE", "Borrower", borrower.id, `Memperbarui pemegang saham ${sh.name} (${app?.code ?? "master nasabah"})`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Data pemegang saham diperbarui.");
}

export async function removeShareholder(formData: FormData) {
  const user = await requireUser();
  const appId = String(formData.get("applicationId") || "");
  const borrowerId = String(formData.get("borrowerId") || "");
  const returnTo = String(formData.get("returnTo") || (appId ? `/applications/${appId}?tab=profil` : `/borrowers/${borrowerId}`));
  try {
    mutate((db) => {
      const app = appId ? findApp(db, appId) : undefined;
      if (app && !canEditProfile(app, user)) throw new Error("Hanya RM pemilik pengajuan atau Administrator yang dapat mengubah pemegang saham.");
      const borrower = app ? db.borrowers.find((b) => b.id === app.borrowerId) : db.borrowers.find((b) => b.id === borrowerId);
      if (!borrower) throw new Error("Debitur tidak ditemukan.");
      if (!app && !canEditBorrower(db, borrower.id, user)) throw new Error("Hanya RM pemilik prospek/pengajuan atau Administrator yang dapat mengubah pemegang saham.");
      const idx = Number(formData.get("index"));
      const sh = borrower.shareholders[idx];
      if (!sh) throw new Error("Pemegang saham tidak ditemukan.");
      borrower.shareholders.splice(idx, 1);
      audit(db, user, "SHAREHOLDER_REMOVE", "Borrower", borrower.id, `Menghapus pemegang saham ${sh.name} (${app?.code ?? "master nasabah"})`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pemegang saham dihapus.");
}

// ------------------------------------------------------------ application
export async function updateApplicationDraft(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}`);
  try {
    mutate((db) => {
      const app = findApp(db, id);
      if (app.ownerId !== user.id && user.role !== "ADMIN") throw new Error("Hanya pemilik pengajuan yang dapat mengubah.");
      if (!["DRAFT", "RETURNED", "CREDIT_REVIEW"].includes(app.status)) throw new Error("Pengajuan tidak dapat diubah pada status ini.");
      app.purpose = String(formData.get("purpose") ?? app.purpose);
      app.requestedAmount = Number(formData.get("requestedAmount") ?? app.requestedAmount);
      app.tenorMonths = Number(formData.get("tenorMonths") ?? app.tenorMonths);
      app.pricingNote = String(formData.get("pricingNote") ?? app.pricingNote);
      app.updatedAt = nowISO();
      const facility = db.facilities.find((f) => f.applicationId === id);
      if (facility) {
        facility.purpose = app.purpose;
        const count = db.facilities.filter((f) => f.applicationId === id).length;
        if (count === 1) {
          facility.amount = app.requestedAmount;
          facility.tenorMonths = app.tenorMonths;
        }
      }
      audit(db, user, "APPLICATION_UPDATE", "Application", id, `Memperbarui data pengajuan ${app.code}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Data pengajuan disimpan.");
}

export async function submitApplication(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}`);
  try {
    mutate((db) => {
      const app = findApp(db, id);
      if (app.ownerId !== user.id) throw new Error("Hanya pemilik pengajuan yang dapat mengajukan.");
      if (app.status !== "DRAFT") throw new Error("Hanya draf yang dapat diajukan.");
      const borrower = db.borrowers.find((b) => b.id === app.borrowerId);
      if (!borrower || borrower.kycStatus !== "VERIFIED") throw new Error("KYC nasabah belum terverifikasi.");
      const intakeDocs = db.documents.filter((d) => d.applicationId === id && d.stage === "INTAKE");
      if (intakeDocs.some((d) => d.status === "MISSING")) throw new Error("Dokumen intake wajib belum lengkap (lihat tab Dokumen).");
      app.status = "SUBMITTED";
      app.submittedAt = nowISO();
      app.cycle = 1;
      app.updatedAt = nowISO();
      audit(db, user, "APPLICATION_SUBMIT", "Application", id, `Mengajukan ${app.code} untuk review kredit`);
      notifyRole(db, "ANALYST", { kind: "TASK", title: `Review kredit: ${app.code}`, body: `${borrower.name} — ${new Intl.NumberFormat("id-ID").format(app.requestedAmount)}`, link: `/applications/${id}` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pengajuan diteruskan ke analis kredit.");
}

export async function claimForReview(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}`);
  try {
    guard(user, ["ANALYST", "ADMIN"]);
    mutate((db) => {
      const app = findApp(db, id);
      if (!["SUBMITTED", "CREDIT_REVIEW"].includes(app.status)) throw new Error("Pengajuan tidak dalam tahap review.");
      app.status = "CREDIT_REVIEW";
      app.analystId = user.id;
      app.updatedAt = nowISO();
      audit(db, user, "APPLICATION_CLAIM", "Application", id, `Mengambil alih review ${app.code}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Review kredit dimulai.");
}

export async function attachDocument(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("docId"));
  const returnTo = String(formData.get("returnTo") || "/applications");
  try {
    mutate((db) => {
      const doc = db.documents.find((d) => d.id === id);
      if (!doc) throw new Error("Dokumen tidak ditemukan.");
      const app = findApp(db, doc.applicationId);
      if (app.ownerId !== user.id && user.role !== "ADMIN") throw new Error("Hanya pemilik pengajuan yang dapat mengunggah.");
      doc.status = "RECEIVED";
      doc.fileName = String(formData.get("fileName") || `${doc.templateCode.toLowerCase()}.pdf`);
      doc.uploadedBy = user.id;
      doc.uploadedAt = nowISO();
      doc.verifiedBy = undefined;
      doc.verifiedAt = undefined;
      audit(db, user, "DOCUMENT_UPLOAD", "Document", id, `Mengunggah ${doc.name} (${doc.fileName})`);
      notifyRole(db, "ANALYST", { kind: "DOCUMENT", title: `Dokumen baru: ${doc.name}`, body: `${app.code} menunggu verifikasi dokumen.`, link: `/applications/${app.id}?tab=documents` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Dokumen tercatat dan menunggu verifikasi.");
}

export async function reviewDocument(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("docId"));
  const returnTo = String(formData.get("returnTo") || "/applications");
  const decision = String(formData.get("decision"));
  try {
    guard(user, ["ANALYST", "LEGAL", "COMPLIANCE", "ADMIN"]);
    mutate((db) => {
      const doc = db.documents.find((d) => d.id === id);
      if (!doc) throw new Error("Dokumen tidak ditemukan.");
      if (doc.status === "MISSING") throw new Error("Dokumen belum diunggah.");
      doc.status = decision === "VERIFY" ? "VERIFIED" : "REJECTED";
      doc.verifiedBy = user.id;
      doc.verifiedAt = nowISO();
      doc.remarks = String(formData.get("remarks") || doc.remarks || "");
      const app = findApp(db, doc.applicationId);
      audit(db, user, decision === "VERIFY" ? "DOCUMENT_VERIFY" : "DOCUMENT_REJECT", "Document", id, `${decision === "VERIFY" ? "Memverifikasi" : "Menolak"} ${doc.name} untuk ${app.code}`);
      notify(db, [app.ownerId], {
        kind: "DOCUMENT", title: `${decision === "VERIFY" ? "Dokumen diverifikasi" : "Dokumen ditolak"}: ${doc.name}`,
        body: doc.remarks || `${app.code} — ${doc.name}`, link: `/applications/${app.id}?tab=documents`,
      });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, decision === "VERIFY" ? "Dokumen diverifikasi." : "Dokumen ditolak, pemilik pengajuan telah dinotifikasi.");
}

export async function runRating(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}?tab=evaluation`);
  try {
    guard(user, ["ANALYST", "ADMIN"]);
    mutate((db) => {
      const app = findApp(db, id);
      const borrower = db.borrowers.find((b) => b.id === app.borrowerId)!;
      const colls = db.collaterals.filter((c) => c.applicationId === app.id);
      app.rating = scoreRisk(borrower, db.financials, colls, user.id);
      app.analystId = app.analystId ?? user.id;
      app.updatedAt = nowISO();
      audit(db, user, "RATING_ASSESS", "Application", id, `Menghitung rating ${app.code}: grade ${app.rating.grade} (${app.rating.band})`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Rating risiko dihitung ulang.");
}

export async function saveMemo(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}?tab=evaluation`);
  try {
    guard(user, ["ANALYST", "ADMIN"]);
    mutate((db) => {
      const app = findApp(db, id);
      if (!app.rating) throw new Error("Hitung rating terlebih dahulu sebelum menyusun memo.");
      const lines = (v: FormDataEntryValue | null) =>
        String(v || "").split("\n").map((s) => s.trim()).filter(Boolean);
      app.memo = {
        summary: String(formData.get("summary") || ""),
        strengths: lines(formData.get("strengths")),
        weaknesses: lines(formData.get("weaknesses")),
        mitigants: lines(formData.get("mitigants")),
        recommendation: String(formData.get("recommendation") || ""),
        preparedBy: user.name,
        preparedAt: nowISO(),
      };
      app.analystId = app.analystId ?? user.id;
      app.updatedAt = nowISO();
      audit(db, user, "MEMO_SAVE", "Application", id, `Menyusun memo kredit ${app.code}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Memo kredit disimpan.");
}

export async function markReadyForApproval(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}`);
  try {
    guard(user, ["ANALYST", "ADMIN"]);
    mutate((db) => {
      const app = findApp(db, id);
      if (!["CREDIT_REVIEW", "SUBMITTED"].includes(app.status)) throw new Error("Status pengajuan tidak valid.");
      const docs = db.documents.filter((d) => d.applicationId === id);
      const check = canSubmitForApproval(app, docs, []);
      if (!check.ok) throw new Error(`Belum siap: ${check.reasons.join("; ")}.`);
      app.status = "READY_FOR_APPROVAL";
      app.analystId = app.analystId ?? user.id;
      app.updatedAt = nowISO();
      audit(db, user, "APPLICATION_READY", "Application", id, `${app.code} siap diajukan ke jalur persetujuan`);
      notifyRole(db, "CREDIT_HEAD", { kind: "TASK", title: `Siap persetujuan: ${app.code}`, body: "Pengajuan telah selesai dianalisis dan siap diteruskan ke matriks persetujuan.", link: `/applications/${id}` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pengajuan ditandai siap persetujuan.");
}

export async function sendToApproval(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}`);
  try {
    guard(user, ["CREDIT_HEAD", "ANALYST", "ADMIN"]);
    mutate((db) => {
      const app = findApp(db, id);
      if (app.status !== "READY_FOR_APPROVAL") throw new Error("Pengajuan belum siap persetujuan.");
      if (!app.rating) throw new Error("Rating belum tersedia.");
      const cycle = Math.max(
        app.cycle,
        ...db.approvalSteps.filter((s) => s.applicationId === id).map((s) => s.cycle),
      ) + (db.approvalSteps.some((s) => s.applicationId === id) ? 1 : 0);
      const matrix = resolveApprovalMatrix(db.doaRules, app.segment, app.requestedAmount, app.rating.grade).flat();
      matrix.forEach((tpl, idx) => {
        db.approvalSteps.push({
          id: uid("step"), applicationId: id, cycle, seq: idx + 1, title: tpl.title, role: tpl.role,
          requiredSignatures: tpl.signatures, status: idx === 0 ? "PENDING" : "PENDING", slaHours: tpl.slaHours,
          dueAt: idx === 0 ? addHours(tpl.slaHours) : addHours(tpl.slaHours, new Date(Date.now() + (idx + 1) * 86_400_000)),
          startedAt: idx === 0 ? nowISO() : undefined,
        });
      });
      app.status = "IN_APPROVAL";
      app.cycle = cycle;
      app.updatedAt = nowISO();
      if (!db.conditions.some((c) => c.applicationId === id)) {
        db.conditions.push(...defaultConditions(app));
      }
      const first = db.approvalSteps.filter((s) => s.applicationId === id && s.cycle === cycle).sort((a, b) => a.seq - b.seq)[0];
      if (first) {
        audit(db, user, "APPROVAL_SEND", "Application", id, `${app.code} diteruskan ke ${matrix.length} tahap persetujuan (siklus ${cycle})`);
        notifyApprovers(db, first, {
          kind: "TASK", title: `Persetujuan menunggu: ${app.code}`,
          body: `${first.title} — ${new Intl.NumberFormat("id-ID").format(app.requestedAmount)}`, link: `/applications/${id}?tab=approval`,
        });
      }
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pengajuan masuk ke jalur persetujuan sesuai matriks DoA.");
}

export async function resubmitApplication(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}`);
  try {
    mutate((db) => {
      const app = findApp(db, id);
      if (app.status !== "RETURNED") throw new Error("Hanya pengajuan yang dikembalikan dapat direvisi.");
      if (app.ownerId !== user.id && user.role !== "ADMIN") throw new Error("Hanya pemilik pengajuan yang dapat mengirim revisi.");
      app.status = "CREDIT_REVIEW";
      app.updatedAt = nowISO();
      audit(db, user, "APPLICATION_RESUBMIT", "Application", id, `Mengirim revisi ${app.code}`);
      notifyRole(db, "ANALYST", { kind: "TASK", title: `Revisi masuk: ${app.code}`, body: "Pengajuan yang dikembalikan telah direvisi.", link: `/applications/${id}` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Revisi diteruskan kembali ke analis.");
}

// --------------------------------------------------------------- approval
export async function decideStep(formData: FormData) {
  const user = await requireUser();
  const stepId = String(formData.get("stepId"));
  const returnTo = String(formData.get("returnTo") || "/tasks");
  const decision = String(formData.get("decision")) as "APPROVE" | "REJECT" | "RETURN";
  const comment = String(formData.get("comment") || "");
  try {
    mutate((db) => {
      const step = db.approvalSteps.find((s) => s.id === stepId);
      if (!step) throw new Error("Tahap persetujuan tidak ditemukan.");
      if (step.status !== "PENDING") throw new Error("Tahap ini sudah tidak aktif.");
      const app = findApp(db, step.applicationId);
      const delegateFor = actingFor(db, user, step.role, app.requestedAmount);
      if (user.role !== step.role && !delegateFor) throw new Error(`Anda tidak berwenang menandatangani tahap ${step.title}.`);
      if (db.approvalDecisions.some((d) => d.stepId === stepId && d.userId === user.id && d.decision === "APPROVE")) {
        throw new Error("Anda sudah menandatangani tahap ini.");
      }
      if (!comment && decision !== "APPROVE") throw new Error("Catatan wajib diisi untuk penolakan/pengembalian.");

      db.approvalDecisions.push({
        id: uid("dec"), stepId, applicationId: app.id, userId: user.id,
        actingForUserId: delegateFor?.id, decision, comment,
        signatureRef: `SIG-${app.code}-${step.seq}-${db.approvalDecisions.filter((d) => d.stepId === stepId).length + 1}`,
        at: nowISO(),
      });

      if (decision === "REJECT" || decision === "RETURN") {
        step.status = decision === "REJECT" ? "REJECTED" : "RETURNED";
        step.completedAt = nowISO();
        db.approvalSteps
          .filter((s) => s.applicationId === app.id && s.cycle === step.cycle && s.id !== step.id && s.status === "PENDING")
          .forEach((s) => { s.status = "CANCELLED"; });
        app.status = decision === "REJECT" ? "REJECTED" : "RETURNED";
        app.decidedAt = nowISO();
        app.updatedAt = nowISO();
        audit(db, user, decision === "REJECT" ? "APPROVAL_REJECT" : "APPROVAL_RETURN", "Application", app.id, `${decision === "REJECT" ? "Menolak" : "Mengembalikan"} ${app.code} pada tahap ${step.title}`);
        notify(db, [app.ownerId], {
          kind: "TASK", title: `${decision === "REJECT" ? "Pengajuan ditolak" : "Pengajuan dikembalikan"}: ${app.code}`,
          body: comment, link: `/applications/${app.id}?tab=approval`,
        });
        return;
      }

      const approvals = new Set(db.approvalDecisions.filter((d) => d.stepId === stepId && d.decision === "APPROVE").map((d) => d.userId));
      audit(db, user, "APPROVAL_SIGN", "ApprovalStep", stepId, `Menandatangani ${step.title} ${app.code} (${approvals.size}/${step.requiredSignatures})${delegateFor ? ` atas nama ${delegateFor.name}` : ""}`);
      if (approvals.size < step.requiredSignatures) {
        notifyApprovers(db, step, {
          kind: "TASK", title: `Tanda tangan tambahan dibutuhkan: ${app.code}`,
          body: `${step.title}: ${approvals.size}/${step.requiredSignatures} tanda tangan.`, link: `/applications/${app.id}?tab=approval`,
        });
        return;
      }
      step.status = "APPROVED";
      step.completedAt = nowISO();

      const cycleSteps = db.approvalSteps.filter((s) => s.applicationId === app.id && s.cycle === step.cycle);
      const next = cycleSteps.filter((s) => s.status === "PENDING").sort((a, b) => a.seq - b.seq)[0];
      if (next) {
        next.startedAt = nowISO();
        next.dueAt = addHours(next.slaHours);
        notifyApprovers(db, next, {
          kind: "TASK", title: `Persetujuan menunggu: ${app.code}`,
          body: `${next.title} — ${new Intl.NumberFormat("id-ID").format(app.requestedAmount)}`, link: `/applications/${app.id}?tab=approval`,
        });
        return;
      }
      const pending = cycleSteps.filter((s) => s.status === "PENDING");
      if (pending.length === 0) {
        app.status = "APPROVED";
        app.decidedAt = nowISO();
        app.updatedAt = nowISO();
        audit(db, user, "APPROVAL_FINAL", "Application", app.id, `${app.code} disetujui secara final`);
        notifyRole(db, "LEGAL", { kind: "TASK", title: `Pengikatan legal: ${app.code}`, body: "Pengajuan disetujui. Mulai proses pengikatan dokumen kredit.", link: `/applications/${app.id}?tab=legal` });
        notify(db, [app.ownerId], { kind: "INFO", title: `Disetujui: ${app.code}`, body: "Pengajuan disetujui seluruh jalur persetujuan.", link: `/applications/${app.id}` });
      }
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Keputusan tersimpan.");
}

// ------------------------------------------------------------------ legal
export async function startLegalBinding(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || `/applications/${id}?tab=legal`);
  try {
    guard(user, ["LEGAL", "ADMIN"]);
    mutate((db) => {
      const app = findApp(db, id);
      if (app.status !== "APPROVED") throw new Error("Pengajuan belum disetujui.");
      app.status = "LEGAL_BINDING";
      app.updatedAt = nowISO();
      if (!db.legalBindings.some((l) => l.applicationId === id)) {
        db.legalBindings.push({
          id: uid("leg"), applicationId: id, agreementType: "Perjanjian Kredit", stampDuty: true,
          status: "PENDING", notes: "Menunggu penyusunan draft.", updatedBy: user.id, updatedAt: nowISO(),
        });
      }
      audit(db, user, "LEGAL_START", "Application", id, `Memulai pengikatan legal ${app.code}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Proses pengikatan legal dimulai.");
}

export async function updateLegalBinding(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || "/applications");
  try {
    guard(user, ["LEGAL", "ADMIN"]);
    mutate((db) => {
      const lb = db.legalBindings.find((l) => l.id === id);
      if (!lb) throw new Error("Dokumen legal tidak ditemukan.");
      lb.agreementType = String(formData.get("agreementType") || lb.agreementType);
      lb.docNo = String(formData.get("docNo") || "") || lb.docNo;
      lb.notary = String(formData.get("notary") || "") || lb.notary;
      lb.stampDuty = formData.get("stampDuty") === "on";
      lb.status = String(formData.get("status") || lb.status) as typeof lb.status;
      lb.signingDate = formData.get("signingDate") ? new Date(String(formData.get("signingDate"))).toISOString() : lb.signingDate;
      lb.notes = String(formData.get("notes") || lb.notes);
      lb.updatedBy = user.id;
      lb.updatedAt = nowISO();
      const app = findApp(db, lb.applicationId);
      audit(db, user, "LEGAL_UPDATE", "LegalBinding", id, `Memperbarui dokumen legal ${app.code} → ${lb.status}`);
      if (lb.status === "SIGNED") {
        notifyRole(db, "OPS", { kind: "TASK", title: `Siap pembentukan limit: ${app.code}`, body: "Perjanjian telah ditandatangani. Lengkapi CP lalu bukukan limit.", link: `/applications/${app.id}?tab=limit` });
      }
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Dokumen legal diperbarui.");
}

export async function setCondition(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("conditionId"));
  const returnTo = String(formData.get("returnTo") || "/applications");
  const status = String(formData.get("status")) as ConditionItem["status"];
  try {
    guard(user, ["LEGAL", "OPS", "COMPLIANCE", "ANALYST", "ADMIN"]);
    mutate((db) => {
      const c = db.conditions.find((x) => x.id === id);
      if (!c) throw new Error("Kondisi tidak ditemukan.");
      if (status === "SATISFIED" && !String(formData.get("evidence") || "").trim()) {
        throw new Error("Bukti pemenuhan wajib diisi.");
      }
      if (status === "WAIVED" && !String(formData.get("evidence") || "").trim()) {
        throw new Error("Alasan waiver wajib diisi.");
      }
      c.status = status;
      c.evidence = String(formData.get("evidence") || c.evidence || "");
      c.satisfiedBy = status === "SATISFIED" ? user.id : undefined;
      c.satisfiedAt = status === "SATISFIED" ? nowISO() : undefined;
      const app = findApp(db, c.applicationId);
      audit(db, user, "CONDITION_UPDATE", "Condition", id, `${c.text} → ${status} (${app.code})`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Status kondisi diperbarui.");
}

// ------------------------------------------------------------------ limit
export async function bookLimit(formData: FormData) {
  const user = await requireUser();
  const appId = String(formData.get("applicationId"));
  const returnTo = String(formData.get("returnTo") || `/applications/${appId}?tab=limit`);
  try {
    guard(user, ["OPS", "ADMIN"]);
    mutate((db) => {
      const app = findApp(db, appId);
      const facility = db.facilities.find((f) => f.id === String(formData.get("facilityId")));
      if (!facility || facility.applicationId !== appId) throw new Error("Fasilitas tidak ditemukan pada pengajuan ini.");
      if (!["LEGAL_BINDING", "LIMIT_ESTABLISHED"].includes(app.status)) throw new Error("Limit hanya dapat dibukukan setelah pengikatan legal.");
      const lb = db.legalBindings.find((l) => l.applicationId === appId);
      if (!lb || !["SIGNED", "REGISTERED"].includes(lb.status)) throw new Error("Perjanjian kredit belum ditandatangani.");
      const openCP = db.conditions.filter((c) => c.applicationId === appId && c.type === "CP" && c.mandatory && c.status === "OPEN");
      if (openCP.length > 0) throw new Error(`${openCP.length} CP wajib belum terpenuhi.`);
      if (db.limits.some((l) => l.facilityId === facility.id && l.status === "ACTIVE")) throw new Error("Limit fasilitas ini sudah aktif.");
      if (!facility.isMain && facility.subLimitOf) {
        const parent = db.limits.find((l) => l.facilityId === facility.subLimitOf && l.status === "ACTIVE");
        if (!parent) throw new Error("Plafon utama harus dibukukan terlebih dahulu sebelum sub-limit.");
      }

      const effectiveFrom = optDate(formData.get("effectiveFrom")) ?? nowISO();
      const months = facility.availabilityMonths || facility.tenorMonths;
      const availabilityEnd = new Date(new Date(effectiveFrom).getTime() + months * 30 * 86_400_000).toISOString();
      const expiry = new Date(new Date(effectiveFrom).getTime() + facility.tenorMonths * 30 * 86_400_000).toISOString();
      const targetDate = optDate(formData.get("targetDisbursementDate")) ?? facility.targetDisbursementDate ?? availabilityEnd;
      const limId = uid("lim");
      const borrower = db.borrowers.find((b) => b.id === app.borrowerId);
      db.limits.push({
        id: limId, applicationId: appId, facilityId: facility.id, facilityName: facility.name, currency: "IDR",
        approvedAmount: facility.amount, utilized: 0, outstandingPrincipal: 0,
        transactionNo: facility.transactionNo, isMain: facility.isMain, contractType: facility.contractType,
        financingScheme: facility.financingScheme, akadType: facility.akadType,
        effectiveFrom, expiryDate: expiry, availabilityEndDate: availabilityEnd, targetDisbursementDate: targetDate,
        gracePeriodMonths: facility.gracePeriodMonths,
        targetUtilizationPct: Number(formData.get("targetUtilizationPct") || 80),
        status: "ACTIVE", bookedBy: user.id, bookedAt: nowISO(),
        insuranceRequired: facility.insuranceRequired, insuranceProvider: facility.insuranceProvider,
        insuranceCoveragePct: facility.insuranceCoveragePct,
        notes: String(formData.get("notes") || ""),
      });
      db.outbox.unshift({
        id: uid("ob"), kind: "LIMIT_BOOKING", refId: limId, applicationId: appId,
        idempotencyKey: `lim-${limId}-v1`,
        payload: {
          facilityId: facility.id, facilityName: facility.name, transactionNo: facility.transactionNo,
          isMain: facility.isMain, contractType: facility.contractType, financingScheme: facility.financingScheme,
          akadType: facility.akadType, amount: facility.amount, currency: "IDR", effectiveFrom,
          expiry, availabilityEndDate: availabilityEnd, drawdownStartDate: facility.drawdownStartDate,
          targetDisbursementDate: targetDate, gracePeriodMonths: facility.gracePeriodMonths,
          borrowerName: borrower?.name ?? facility.name, borrowerRef: app.borrowerId, applicationCode: app.code,
          tenorMonths: facility.tenorMonths, rateType: facility.rateType, ratePct: facility.ratePct,
          baseRatePct: facility.rateType === "FLOATING" ? facility.ratePct : undefined,
          marginPct: facility.rateType === "FLOATING" ? 0 : undefined,
        },
        status: "QUEUED", attempts: 0, createdAt: nowISO(), updatedAt: nowISO(),
      });
      app.status = "LIMIT_ESTABLISHED";
      app.updatedAt = nowISO();
      audit(db, user, "LIMIT_BOOK", "Limit", limId, `Membukukan limit ${facility.isMain ? "utama" : "sub-limit"} ${facility.name} Rp ${new Intl.NumberFormat("id-ID").format(facility.amount)}`);
      notify(db, [app.ownerId], { kind: "INFO", title: `Limit terbentuk: ${app.code}`, body: `${facility.name} siap dilakukan pencairan.`, link: `/applications/${appId}?tab=disbursement` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Limit berhasil dibukukan dan antrian sinkronisasi LMS dibuat.");
}

// ------------------------------------------------------------ disbursement
export async function requestDisbursement(formData: FormData) {
  const user = await requireUser();
  const appId = String(formData.get("applicationId"));
  const returnTo = String(formData.get("returnTo") || `/applications/${appId}?tab=disbursement`);
  try {
    mutate((db) => {
      const app = findApp(db, appId);
      if (app.ownerId !== user.id && user.role !== "ADMIN") throw new Error("Hanya pemilik pengajuan yang dapat mengajukan pencairan.");
      if (app.status !== "LIMIT_ESTABLISHED") throw new Error("Limit belum terbentuk.");
      const limit = db.limits.find((l) => l.id === String(formData.get("limitId")));
      if (!limit || limit.status !== "ACTIVE") throw new Error("Limit tidak aktif.");
      const openCP = db.conditions.filter((c) => c.applicationId === appId && c.type === "CP" && c.mandatory && c.status === "OPEN");
      if (openCP.length > 0) throw new Error(`${openCP.length} CP wajib belum terpenuhi.`);
      const amount = Number(formData.get("amount"));
      const available = limit.approvedAmount - limit.utilized;
      const pending = db.disbursements
        .filter((d) => d.limitId === limit.id && ["REQUESTED", "CHECKED", "APPROVED", "SENT"].includes(d.status))
        .reduce((s, d) => s + d.amount, 0);
      if (amount <= 0) throw new Error("Nominal pencairan tidak valid.");
      if (amount > available - pending) throw new Error(`Nominal melebihi plafon tersedia (Rp ${new Intl.NumberFormat("id-ID").format(available - pending)}).`);
      const ref = `DIS-${new Date().getFullYear()}-${nextSequence(db, "DIS")}`;
      db.disbursements.unshift({
        id: uid("dis"), applicationId: appId, limitId: limit.id, reference: ref, amount,
        valueDate: new Date(String(formData.get("valueDate"))).toISOString(),
        method: String(formData.get("method") || "TRANSFER") as Disbursement["method"],
        beneficiaryName: String(formData.get("beneficiaryName")),
        beneficiaryAccount: String(formData.get("beneficiaryAccount")),
        beneficiaryBank: String(formData.get("beneficiaryBank")),
        status: "REQUESTED", requestedBy: user.id, notes: String(formData.get("notes") || ""),
        createdAt: nowISO(), updatedAt: nowISO(),
      });
      audit(db, user, "DISBURSEMENT_REQUEST", "Disbursement", ref, `Mengajukan pencairan ${ref} Rp ${new Intl.NumberFormat("id-ID").format(amount)}`);
      notifyRole(db, "OPS", { kind: "TASK", title: `Pencairan menunggu verifikasi: ${ref}`, body: `Rp ${new Intl.NumberFormat("id-ID").format(amount)} — ${String(formData.get("beneficiaryName"))}`, link: `/disbursements` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Permohonan pencairan diajukan ke Operasional Kredit.");
}

export async function checkDisbursement(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || "/disbursements");
  try {
    guard(user, ["OPS", "ADMIN"]);
    mutate((db) => {
      const d = db.disbursements.find((x) => x.id === id);
      if (!d) throw new Error("Pencairan tidak ditemukan.");
      if (d.requestedBy === user.id) throw new Error("Pengaju tidak dapat menjadi verifikator atau penyetuju.");
      if (d.status !== "REQUESTED") throw new Error("Status tidak valid untuk verifikasi.");
      d.status = "CHECKED";
      d.checkedBy = user.id;
      d.updatedAt = nowISO();
      audit(db, user, "DISBURSEMENT_CHECK", "Disbursement", d.reference, `Memverifikasi pencairan ${d.reference}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pencairan terverifikasi, menunggu persetujuan.");
}

export async function approveDisbursement(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || "/disbursements");
  try {
    guard(user, ["OPS", "CREDIT_HEAD", "ADMIN"]);
    mutate((db) => {
      const d = db.disbursements.find((x) => x.id === id);
      if (!d) throw new Error("Pencairan tidak ditemukan.");
      if (d.requestedBy === user.id) throw new Error("Pengaju tidak dapat menjadi penyetuju.");
      if (d.status !== "CHECKED") throw new Error("Pencairan belum diverifikasi.");
      const idempotencyKey = `dis-${d.id}`;
      if (db.outbox.some((o) => o.idempotencyKey === idempotencyKey)) throw new Error("Instruksi pencairan ini sudah ada di antrian LMS.");
      d.status = "APPROVED";
      d.approvedBy = user.id;
      d.updatedAt = nowISO();
      const lim = db.limits.find((l) => l.id === d.limitId)!;
      const facility = db.facilities.find((f) => f.id === lim.facilityId);
      db.outbox.unshift({
        id: uid("ob"), kind: "DISBURSEMENT", refId: d.id, applicationId: d.applicationId,
        idempotencyKey,
        payload: { txnRef: d.reference, limitRef: lim.lmsRef ?? lim.id, amount: d.amount, valueDate: d.valueDate, beneficiary: d.beneficiaryName, account: d.beneficiaryAccount, bank: d.beneficiaryBank, method: d.method, tenorMonths: facility?.tenorMonths },
        status: "QUEUED", attempts: 0, createdAt: nowISO(), updatedAt: nowISO(),
      });
      audit(db, user, "DISBURSEMENT_APPROVE", "Disbursement", d.reference, `Menyetujui pencairan ${d.reference}`);
      notifyRole(db, "OPS", { kind: "SYSTEM", title: `Pencairan siap dikirim ke LMS: ${d.reference}`, body: "Instruksi masuk antrian interface.", link: "/interfaces" });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pencairan disetujui dan masuk antrian LMS.");
}

export async function rejectDisbursement(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || "/disbursements");
  try {
    guard(user, ["OPS", "CREDIT_HEAD", "ADMIN"]);
    mutate((db) => {
      const d = db.disbursements.find((x) => x.id === id);
      if (!d) throw new Error("Pencairan tidak ditemukan.");
      if (!["REQUESTED", "CHECKED"].includes(d.status)) throw new Error("Pencairan tidak dapat ditolak pada status ini.");
      d.status = "REJECTED";
      d.notes = `${d.notes} | Ditolak: ${String(formData.get("reason") || "tanpa alasan")}`;
      d.updatedAt = nowISO();
      const app = findApp(db, d.applicationId);
      audit(db, user, "DISBURSEMENT_REJECT", "Disbursement", d.reference, `Menolak pencairan ${d.reference}`);
      notify(db, [app.ownerId], { kind: "INFO", title: `Pencairan ditolak: ${d.reference}`, body: String(formData.get("reason") || ""), link: `/applications/${d.applicationId}?tab=disbursement` });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pencairan ditolak.");
}

// -------------------------------------------------------------- interface
interface LmsOutboxMessage {
  kind: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

async function postLmsMessage(msg: LmsOutboxMessage, baseUrl: string): Promise<Record<string, unknown>> {
  const path =
    msg.kind === "LIMIT_BOOKING"
      ? "/api/v1/integrations/los/limit-booking"
      : msg.kind === "DISBURSEMENT"
        ? "/api/v1/integrations/los/disbursement"
        : undefined;
  if (!path) throw new Error(`Jenis pesan ${msg.kind} belum didukung LMS API v1.`);
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "idempotency-key": msg.idempotencyKey,
  };
  if (process.env.LMS_API_KEY) headers["x-api-key"] = process.env.LMS_API_KEY;

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(msg.payload),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new Error(`LMS tidak dapat dihubungi di ${baseUrl}: ${(error as Error).message}`);
  }
  const text = await res.text();
  let body: { data?: Record<string, unknown>; error?: { message?: string } } = {};
  try {
    body = JSON.parse(text) as typeof body;
  } catch {
    // Non-JSON response: surface the HTTP status below.
  }
  if (!res.ok) throw new Error(`LMS menolak pesan (HTTP ${res.status}): ${body.error?.message ?? text.slice(0, 180)}`);
  return body.data ?? {};
}

export async function processOutbox(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || "/interfaces");
  const lmsBase = process.env.LMS_API_URL?.trim().replace(/\/+$/, "") || "";
  let successMessage = "Pesan diproses dan di-acknowledge oleh LMS (simulasi).";
  try {
    guard(user, ["OPS", "ADMIN"]);
    const snapshot = readDB();
    const snapshotMsg = snapshot.outbox.find((o) => o.id === id);
    if (!snapshotMsg) throw new Error("Pesan tidak ditemukan.");
    if (!["QUEUED", "FAILED"].includes(snapshotMsg.status)) throw new Error("Pesan sudah diproses.");

    let ackRef = "";
    let scheduleUrl: string | undefined;
    if (lmsBase) {
      try {
        const data = await postLmsMessage(snapshotMsg, lmsBase);
        ackRef =
          snapshotMsg.kind === "LIMIT_BOOKING"
            ? String(data.lmsFacilityRef ?? data.facilityId ?? "")
            : String(data.drawdownId ?? "");
        if (!ackRef) throw new Error("LMS tidak mengembalikan referensi fasilitas/drawdown.");
        if (snapshotMsg.kind === "DISBURSEMENT" && typeof data.scheduleUrl === "string" && data.scheduleUrl) {
          scheduleUrl = data.scheduleUrl.startsWith("http") ? data.scheduleUrl : `${lmsBase}${data.scheduleUrl}`;
        }
      } catch (error) {
        const message = (error as Error).message;
        mutate((db) => {
          const msg = db.outbox.find((o) => o.id === id);
          if (!msg) return;
          msg.attempts += 1;
          msg.status = "FAILED";
          msg.lastError = message;
          msg.updatedAt = nowISO();
          if (msg.kind === "DISBURSEMENT") {
            const d = db.disbursements.find((x) => x.id === msg.refId);
            if (d) {
              d.status = "FAILED";
              d.notes = `${d.notes} | LMS: ${message}`;
              d.updatedAt = nowISO();
            }
          }
          audit(db, user, "LMS_NACK", "Outbox", id, `Pesan ${msg.kind} gagal dikirim ke LMS: ${message}`);
        });
        throw error;
      }
      successMessage = `LMS menerima ${snapshotMsg.kind === "LIMIT_BOOKING" ? "limit booking" : "pencairan"} (${ackRef}).`;
    } else {
      ackRef =
        snapshotMsg.kind === "LIMIT_BOOKING"
          ? `LMS-LIM-${String(Math.floor(100 + Math.random() * 899)).padStart(6, "0")}`
          : `LMS-TX-${Math.floor(10000 + Math.random() * 89999)}`;
    }

    mutate((db) => {
      const msg = db.outbox.find((o) => o.id === id);
      if (!msg) throw new Error("Pesan tidak ditemukan.");
      if (!["QUEUED", "FAILED"].includes(msg.status)) throw new Error("Pesan sudah diproses.");
      msg.attempts += 1;
      msg.status = "ACKED";
      msg.lastError = undefined;
      msg.updatedAt = nowISO();
      if (msg.kind === "LIMIT_BOOKING") {
        const lim = db.limits.find((l) => l.id === msg.refId);
        if (lim) lim.lmsRef = ackRef;
      }
      if (msg.kind === "DISBURSEMENT") {
        const d = db.disbursements.find((x) => x.id === msg.refId);
        if (d) {
          d.status = "ACKNOWLEDGED";
          d.lmsTxnId = ackRef;
          d.lmsScheduleUrl = scheduleUrl;
          d.updatedAt = nowISO();
          const lim = db.limits.find((l) => l.id === d.limitId);
          if (lim) {
            lim.utilized += d.amount;
            lim.outstandingPrincipal += d.amount;
            lim.firstDrawdownDate = lim.firstDrawdownDate ?? d.valueDate;
          }
        }
      }
      audit(db, user, "LMS_ACK", "Outbox", id, `Pesan ${msg.kind} ${msg.refId} diterima LMS (${ackRef})`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, successMessage);
}

export async function retryOutbox(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || "/interfaces");
  try {
    guard(user, ["OPS", "ADMIN"]);
    mutate((db) => {
      const msg = db.outbox.find((o) => o.id === id);
      if (!msg) throw new Error("Pesan tidak ditemukan.");
      if (msg.status !== "FAILED") throw new Error("Hanya pesan gagal yang dapat di-retry.");
      msg.status = "QUEUED";
      msg.attempts += 1;
      msg.updatedAt = nowISO();
      audit(db, user, "LMS_RETRY", "Outbox", id, `Retry pesan ${msg.kind} (percobaan ${msg.attempts})`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pesan dimasukkan kembali ke antrian.");
}

// ------------------------------------------------------------------ admin
export async function toggleUser(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/admin/users");
  try {
    guard(user, ["ADMIN"]);
    mutate((db) => {
      const u = db.users.find((x) => x.id === String(formData.get("id")));
      if (!u) throw new Error("Pengguna tidak ditemukan.");
      if (u.id === user.id) throw new Error("Tidak dapat menonaktifkan akun sendiri.");
      u.active = !u.active;
      audit(db, user, "USER_TOGGLE", "User", u.id, `${u.active ? "Mengaktifkan" : "Menonaktifkan"} ${u.name}`);
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Status pengguna diperbarui.");
}

export async function createDelegation(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/admin/delegations");
  try {
    guard(user, ["ADMIN", "CREDIT_HEAD"]);
    mutate((db) => {
      const delegatorId = String(formData.get("delegatorId"));
      const delegateId = String(formData.get("delegateId"));
      if (delegatorId === delegateId) throw new Error("Delegator dan penerima delegasi tidak boleh sama.");
      if (!db.users.some((u) => u.id === delegatorId) || !db.users.some((u) => u.id === delegateId)) throw new Error("Pengguna tidak ditemukan.");
      db.delegations.unshift({
        id: uid("del"), delegatorId, delegateId,
        scope: String(formData.get("scope") || "ALL") as "ALL",
        maxAmount: Number(formData.get("maxAmount") || 0),
        from: new Date(String(formData.get("from"))).toISOString(),
        to: new Date(String(formData.get("to"))).toISOString(),
        reason: String(formData.get("reason") || ""),
        active: true, approvedBy: user.id,
      });
      const dName = db.users.find((u) => u.id === delegateId)!.name;
      const gName = db.users.find((u) => u.id === delegatorId)!.name;
      audit(db, user, "DELEGATION_CREATE", "Delegation", delegateId, `Delegasi ${gName} → ${dName}`);
      notifyApprovers(db, { role: "CREDIT_HEAD" } as ApprovalStep, {
        kind: "INFO", title: `Delegasi aktif: ${gName} → ${dName}`, body: String(formData.get("reason") || ""), link: "/admin/delegations",
      });
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Delegasi dibuat dan berlaku pada rentang tanggal yang ditentukan.");
}

export async function revokeDelegation(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/admin/delegations");
  try {
    guard(user, ["ADMIN", "CREDIT_HEAD"]);
    mutate((db) => {
      const d = db.delegations.find((x) => x.id === String(formData.get("id")));
      if (!d) throw new Error("Delegasi tidak ditemukan.");
      d.active = false;
      audit(db, user, "DELEGATION_REVOKE", "Delegation", d.id, "Mencabut delegasi");
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Delegasi dicabut.");
}

export async function markNotification(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/notifications");
  try {
    mutate((db) => {
      const n = db.notifications.find((x) => x.id === String(formData.get("id")) && x.userId === user.id);
      if (n) n.read = true;
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  redirect(returnTo);
}

export async function markAllNotifications(formData: FormData) {
  const user = await requireUser();
  const returnTo = String(formData.get("returnTo") || "/notifications");
  mutate((db) => {
    db.notifications.filter((n) => n.userId === user.id).forEach((n) => { n.read = true; });
  });
  revalidatePath("/", "layout");
  redirect(returnTo);
}

// ---------------------------------------------------------------- helpers
export async function previewMatrix(formData: FormData) {
  const returnTo = String(formData.get("returnTo") || "/admin/doa");
  const amount = Number(formData.get("amount") || 0);
  const segment = String(formData.get("segment") || "CORPORATE");
  const grade = Number(formData.get("grade") || 3);
  const q = new URLSearchParams({ amount: String(amount), segment, grade: String(grade) });
  redirect(`${returnTo}?${q.toString()}`);
}
