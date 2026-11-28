import type { DrawdownView, ScheduleRow } from "../types";
import type { FacilityView } from "../services";
import {
  cashflowReport,
  dueReport,
  lifecycleReport,
  listDrawdowns,
  listFacilities,
  maturityReport,
  portfolioReport,
} from "../services";
import { getDrawdown, getFacility } from "../services";
import { businessToday, addMonths } from "../engine/date";
import { layout, type Flash } from "./layout";
import {
  akadLabel,
  amortLabel,
  basisLabel,
  e,
  eventLabel,
  fmtDate,
  fmtDateTime,
  fmtIDR,
  fmtIDRShort,
  fmtNum,
  fmtPct,
  freqLabel,
  graceLabel,
  rowPill,
  statusPill,
  tenure,
} from "./format";

type FormState = Record<string, unknown> | undefined;

export function readFlash(search: string): Flash | undefined {
  const q = new URLSearchParams(search);
  const message = q.get("flash");
  if (!message) return undefined;
  return { kind: q.get("kind") === "err" ? "err" : "ok", message };
}

function val(form: FormState, name: string, fallback: string | number = ""): string {
  const raw = form?.[name];
  if (raw === undefined || raw === null) return String(fallback);
  return String(raw);
}

function checked(form: FormState, name: string, fallback = false): boolean {
  if (form && name in form) {
    const raw = form[name];
    return raw === "on" || raw === "true" || raw === "1";
  }
  return fallback;
}

interface FieldOpts {
  type?: string;
  required?: boolean;
  hint?: string;
  cls?: string;
  placeholder?: string;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  attrs?: string;
  value?: string | number;
}

function field(label: string, input: string, hint?: string, cls = ""): string {
  return `<div class="field ${cls}"><label>${e(label)}</label>${input}${hint ? `<span class="hint">${hint}</span>` : ""}</div>`;
}

function inputField(name: string, label: string, value: string | number = "", opts: FieldOpts = {}): string {
  const attrs = [
    `name="${e(name)}"`,
    `type="${e(opts.type ?? "text")}"`,
    opts.type === "number" ? 'inputmode="decimal"' : "",
    opts.required ? "required" : "",
    opts.min !== undefined ? `min="${e(opts.min)}"` : "",
    opts.max !== undefined ? `max="${e(opts.max)}"` : "",
    opts.step !== undefined ? `step="${e(opts.step)}"` : "",
    opts.placeholder ? `placeholder="${e(opts.placeholder)}"` : "",
    opts.attrs ?? "",
    `value="${e(value)}"`,
  ]
    .filter(Boolean)
    .join(" ");
  return field(label, `<input ${attrs} />`, opts.hint, opts.cls);
}

function moneyField(name: string, label: string, value: string | number = "", opts: FieldOpts = {}): string {
  const display = value === "" || value === undefined || value === null ? "" : Number.isFinite(Number(value)) ? fmtNum(Number(value)) : String(value);
  const attrs = [
    `name="${e(name)}"`,
    `type="text"`,
    'inputmode="numeric"',
    'data-money-input="true"',
    opts.required ? "required" : "",
    opts.placeholder ? `placeholder="${e(opts.placeholder)}"` : "",
    `autocomplete="off"`,
    `value="${e(display)}"`,
    opts.attrs ?? "",
  ]
    .filter(Boolean)
    .join(" ");
  return field(label, `<input ${attrs} />${opts.hint ? "" : '<span class="hint" data-money-hint></span>'}`, opts.hint, opts.cls);
}

function selectField(
  name: string,
  label: string,
  options: Array<[string, string]>,
  selected: string,
  opts: { cls?: string; hint?: string; attrs?: string } = {},
): string {
  const html = options
    .map(([value, text]) => `<option value="${e(value)}"${value === selected ? " selected" : ""}>${e(text)}</option>`)
    .join("");
  return field(label, `<select name="${e(name)}" ${opts.attrs ?? ""}>${html}</select>`, opts.hint, opts.cls);
}

function checkField(name: string, label: string, isChecked: boolean, cls = ""): string {
  return `<div class="field ${cls}"><label class="check"><input type="checkbox" name="${e(name)}" ${isChecked ? "checked" : ""} /> <span>${e(label)}</span></label></div>`;
}

function kpi(label: string, value: string, meta: string, tone = ""): string {
  return `<div class="kpi ${tone}"><div class="kpi-label">${e(label)}</div><div class="kpi-value">${e(value)}</div><div class="kpi-meta">${meta}</div></div>`;
}

function barRow(label: string, value: number, max: number, display: string, tone = ""): string {
  const width = max > 0 ? Math.max(1, Math.round((value / max) * 100)) : 0;
  return `<div class="bar-row"><span class="bar-label">${e(label)}</span><div class="bar-track"><div class="bar-fill ${tone}" style="width:${width}%"></div></div><span class="bar-value">${display}</span></div>`;
}

function emptyState(title: string, text: string): string {
  return `<div class="empty"><strong>${e(title)}</strong>${e(text)}</div>`;
}

function rateText(view: DrawdownView): string {
  if (view.rate.type === "FLOATING") return `${fmtPct(view.rate.baseRatePct)} + ${fmtPct(view.rate.marginPct)}`;
  return fmtPct(view.rate.fixedRatePct);
}

function rateFields(prefix: string, rateType: string, fixed: number, base: number, margin: number, current?: { type: string; fixedRatePct: number; baseRatePct: number; marginPct: number }) {
  const typeName = prefix ? `${prefix}RateType` : "rateType";
  const fixedName = prefix ? `${prefix}FixedRatePct` : "fixedRatePct";
  const baseName = prefix ? `${prefix}BaseRatePct` : "baseRatePct";
  const marginName = prefix ? `${prefix}MarginPct` : "marginPct";
  return {
    type: selectField(typeName, "Tipe rate", [["FIXED", "Fixed"], ["FLOATING", "Floating"]], rateType, { attrs: "data-rate-type" }),
    fixed: inputField(fixedName, "Rate fixed (% p.a.)", fixed || current?.fixedRatePct || 0, {
      type: "number",
      step: "0.01",
      min: 0,
      cls: rateType === "FIXED" ? "" : "hide",
      attrs: "data-when-fixed",
    }),
    base: inputField(baseName, "Base rate (% p.a.)", base || current?.baseRatePct || 0, {
      type: "number",
      step: "0.01",
      min: 0,
      cls: rateType === "FLOATING" ? "" : "hide",
      attrs: "data-when-floating",
    }),
    margin: inputField(marginName, "Margin (% p.a.)", margin || current?.marginPct || 0, {
      type: "number",
      step: "0.01",
      min: 0,
      cls: rateType === "FLOATING" ? "" : "hide",
      attrs: "data-when-floating",
    }),
  };
}

const statusClass: Record<string, string> = {
  PAID: "row-paid",
  OVERDUE: "row-overdue",
  PARTIAL: "row-partial",
  CANCELLED: "row-cancelled",
  PENDING: "",
};

function periodLabel(row: ScheduleRow): string {
  return `${fmtDate(row.startDate)} – ${fmtDate(row.dueDate)}`;
}

// ------------------------------------------------------------------ dashboard
export function dashboardPage(opts: { flash?: Flash } = {}): string {
  const facilities = listFacilities();
  const drawdowns = listDrawdowns();
  const portfolio = portfolioReport();
  const due = dueReport(30);
  const maturity = maturityReport();
  const cashflow = cashflowReport(12);
  const lifecycle = lifecycleReport();
  const totalLimit = facilities.reduce((s, f) => s + f.limitAmount, 0);
  const totalOutstanding = facilities.reduce((s, f) => s + f.outstandingPrincipal, 0);
  const util = totalLimit > 0 ? (facilities.reduce((s, f) => s + f.utilized, 0) / totalLimit) * 100 : 0;
  const dueAmount = due.reduce((s, r) => s + r.remaining, 0);
  const overdueAmount = due.filter((r) => r.status === "OVERDUE").reduce((s, r) => s + r.remaining, 0);
  const writeOff = drawdowns.reduce((s, d) => s + d.writtenOffPrincipal, 0);
  const writeOffCount = drawdowns.filter((d) => d.status === "WRITTEN_OFF").length;
  const standstillCount = drawdowns.filter((d) => d.status === "STANDSTILL").length;
  const activeCount = drawdowns.filter((d) => d.status === "ACTIVE").length;
  const closedCount = drawdowns.filter((d) => d.status === "CLOSED").length;
  const maxBucket = Math.max(...maturity.buckets.map((b) => b.amount), 1);
  const maxFlow = Math.max(...cashflow.months.map((m) => m.total), 1);
  const totalInterest = cashflow.totals.interest;

  const kpis = `<div class="kpi-grid">
    ${kpi("Plafon fasilitas", fmtIDRShort(totalLimit), `<strong>${facilities.length}</strong> fasilitas aktif · utilisasi ${fmtPct(util)}`)}
    ${kpi("Outstanding pokok", fmtIDRShort(totalOutstanding), `<strong>${drawdowns.length}</strong> tranche · ${activeCount} aktif, ${standstillCount} standstill`, "teal")}
    ${kpi("Jatuh tempo 30 hari", fmtIDRShort(dueAmount), `<strong>${due.length}</strong> tagihan · overdue ${fmtIDRShort(overdueAmount)}`, overdueAmount > 0 ? "red" : "")}
    ${kpi("Eksposur write-off", fmtIDRShort(writeOff), `<strong>${writeOffCount}</strong> tranche dihapusbukukan`, writeOff > 0 ? "red" : "")}
  </div>`;

  const maturityCard = `<div class="card">
    <div class="card-head"><div><h2 class="card-title">Profil maturity</h2><p class="card-sub">Pokok outstanding per bucket waktu sampai jatuh tempo terakhir.</p></div><span class="chip">Total <strong>${fmtIDRShort(maturity.total)}</strong></span></div>
    <div class="card-body">
      <div class="bars">
        ${maturity.buckets.map((b) => barRow(b.label, b.amount, maxBucket, `${fmtIDRShort(b.amount)} · ${b.drawdowns} trx`, b.to && b.to <= 90 ? "teal" : "")).join("")}
      </div>
    </div>
  </div>`;

  const cashflowCard = `<div class="card">
    <div class="card-head">
      <div><h2 class="card-title">Proyeksi cashflow 12 bulan</h2><p class="card-sub">Tagihan pokok dan bunga/margin yang belum dibayar.</p></div>
      <div class="legend"><span><i></i>Pokok ${fmtIDRShort(cashflow.totals.principal)}</span><span><i class="teal"></i>Bunga ${fmtIDRShort(totalInterest)}</span></div>
    </div>
    <div class="card-body">
      <div class="column-chart">
        ${cashflow.months
          .map((m) => {
            const height = m.total > 0 ? Math.max(1.5, (m.total / maxFlow) * 100) : 0;
            const p = Math.max(m.principal, 0);
            const i = Math.max(m.interest, 0);
            return `<div class="column" title="${e(`${m.label}: pokok ${fmtIDR(p)}, bunga ${fmtIDR(i)}`)}">
              <div class="col-stack" style="height:${height}%"><div class="seg interest" style="flex:${i || 0.001}"></div><div class="seg principal" style="flex:${p || 0.001}"></div></div>
              <div class="col-label">${e(m.label)}</div>
            </div>`;
          })
          .join("")}
      </div>
    </div>
    <div class="card-foot">Total proyeksi 12 bulan ${fmtIDR(cashflow.totals.total)} · bunga ${fmtIDR(totalInterest)}. Angka mengikuti schedule aktif, belum termasuk potensi refloat.</div>
  </div>`;

  const portfolioCard = `<div class="card">
    <div class="card-head"><div><h2 class="card-title">Portofolio pembiayaan</h2><p class="card-sub">Plafon, utilisasi, outstanding, dan rate efektif tertimbang per fasilitas.</p></div><a class="btn btn-secondary btn-sm" href="/reports#portfolio">Lihat laporan</a></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Fasilitas</th><th>Akad</th><th class="num">Plafon</th><th class="num">Utilisasi</th><th class="num">Outstanding</th><th class="num">Rate</th><th class="num">Tranche</th><th></th></tr></thead>
      <tbody>
        ${
          portfolio.length
            ? portfolio
                .map(
                  (r) => `<tr>
                    <td><a class="strong" href="/facilities/${e(r.facility.id)}">${e(r.borrowerName)}</a><div class="muted mono">${e(r.facility.id)} · ${e(r.facility.contractType)}</div></td>
                    <td>${e(akadLabel(r.facility.akadType))}<div class="muted">${e(r.facility.rate.type === "FLOATING" ? "Floating" : "Fixed")}</div></td>
                    <td class="num">${fmtIDRShort(r.facility.limitAmount)}</td>
                    <td class="num">${fmtPct((r.facility.utilized / Math.max(r.facility.limitAmount, 1)) * 100)}</td>
                    <td class="num strong">${fmtIDRShort(r.facility.outstandingPrincipal)}</td>
                    <td class="num">${fmtPct(r.weightedRatePct)}</td>
                    <td class="num">${r.facility.drawdownCount}</td>
                    <td class="num"><a href="/facilities/${e(r.facility.id)}" aria-label="Detail">→</a></td>
                  </tr>`,
                )
                .join("")
            : `<tr><td colspan="8">${emptyState("Belum ada fasilitas", "Fasilitas akan muncul setelah limit booking dari LOS atau input manual.")}</td></tr>`
        }
      </tbody>
    </table></div>
  </div>`;

  const dueCard = `<div class="card">
    <div class="card-head"><div><h2 class="card-title">Jatuh tempo terdekat</h2><p class="card-sub">Termasuk tagihan yang sudah overdue.</p></div><a class="btn btn-ghost btn-sm" href="/reports#due">Semua →</a></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Debitur / Tranche</th><th>Jatuh tempo</th><th class="num">Tagihan</th><th>Status</th></tr></thead>
      <tbody>
        ${
          due.length
            ? due
                .slice(0, 7)
                .map(
                  (r) => `<tr class="${r.status === "OVERDUE" ? "row-overdue" : ""}">
                    <td><a class="strong" href="/drawdowns/${e(r.drawdownId)}">${e(r.borrowerName)}</a><div class="muted mono">${e(r.drawdownRef)} · periode ${r.periodNo}</div></td>
                    <td class="nowrap">${fmtDate(r.dueDate)}<div class="muted">${r.daysToDue < 0 ? `${Math.abs(r.daysToDue)} hari lewat` : `${r.daysToDue} hari lagi`}</div></td>
                    <td class="num strong">${fmtIDR(r.remaining)}</td>
                    <td>${r.status === "OVERDUE" ? '<span class="pill bad">Overdue</span>' : '<span class="pill warn">Akan jatuh tempo</span>'}</td>
                  </tr>`,
                )
                .join("")
            : `<tr><td colspan="4">${emptyState("Tidak ada tagihan", "Tidak ada tagihan jatuh tempo dalam 30 hari ke depan.")}</td></tr>`
        }
      </tbody>
    </table></div>
  </div>`;

  const lifecycleCard = `<div class="card">
    <div class="card-head"><div><h2 class="card-title">Aktivitas lifecycle</h2><p class="card-sub">Refloat, restrukturisasi, standstill, dan write-off terakhir.</p></div><a class="btn btn-ghost btn-sm" href="/reports#lifecycle">Register →</a></div>
    <div class="card-body">
      ${
        lifecycle.length
          ? `<ul class="timeline">${lifecycle
              .slice(0, 5)
              .map(
                (x) => `<li class="timeline-item ${x.type === "WRITE_OFF" ? "bad" : x.type === "REFLOAT" ? "ok" : ""}">
                  <div class="timeline-title">${e(eventLabel(x.type))} · <a href="/drawdowns/${e(x.drawdownId)}">${e(x.drawdownRef)}</a></div>
                  <div class="timeline-meta">${e(x.borrowerName)} · efektif ${fmtDate(x.effectiveDate)}</div>
                  <div class="timeline-desc">${e(x.reason ?? "—")}</div>
                </li>`,
              )
              .join("")}</ul>`
          : `<div class="empty"><strong>Belum ada aksi lifecycle</strong>Riwayat refloat, restrukturisasi, standstill, dan write-off akan tercatat di sini.</div>`
      }
    </div>
  </div>`;

  const statusCard = `<div class="card">
    <div class="card-head"><div><h2 class="card-title">Status tranche</h2><p class="card-sub">Distribusi ${drawdowns.length} drawdown.</p></div></div>
    <div class="card-body">
      <div class="bars">
        ${barRow("Aktif", activeCount, Math.max(drawdowns.length, 1), `${activeCount} trx`)}
        ${barRow("Standstill", standstillCount, Math.max(drawdowns.length, 1), `${standstillCount} trx`, "teal")}
        ${barRow("Write-off", writeOffCount, Math.max(drawdowns.length, 1), `${writeOffCount} trx`)}
        ${barRow("Lunas", closedCount, Math.max(drawdowns.length, 1), `${closedCount} trx`, "teal")}
      </div>
      <div class="stat-strip">
        <div class="s"><div class="k">Tranche aktif</div><div class="v">${activeCount} / ${drawdowns.length}</div></div>
        <div class="s"><div class="k">Restrukturisasi</div><div class="v">${portfolio.reduce((s, r) => s + r.restructured, 0)}x</div></div>
        <div class="s"><div class="k">Refloat</div><div class="v">${drawdowns.reduce((s, d) => s + d.refloatCount, 0)}x</div></div>
      </div>
    </div>
  </div>`;

  return layout({
    title: "Dashboard pembiayaan",
    subtitle: "Satu pandangan atas fasilitas, tranche, jadwal angsuran, dan eksposur korporasi. Semua angka dihitung dari schedule engine LMS.",
    active: "/",
    flash: opts.flash,
    actions: `<a class="btn btn-secondary" href="/reports">Laporan</a><a class="btn btn-brass" href="/facilities/new">Fasilitas baru</a>`,
    body: `${kpis}
      <div class="grid-2">
        <div class="stack">${maturityCard}${cashflowCard}${portfolioCard}</div>
        <div class="stack">${dueCard}${statusCard}${lifecycleCard}</div>
      </div>`,
  });
}

// ------------------------------------------------------------------ facilities
export function facilitiesPage(opts: { flash?: Flash } = {}): string {
  const facilities = listFacilities();
  const rows = facilities
    .map(
      (f) => `<tr data-search="${e(`${f.id} ${f.borrowerName} ${f.contractType} ${f.akadType}`)}">
        <td><a class="strong" href="/facilities/${e(f.id)}">${e(f.borrowerName)}</a><div class="muted mono">${e(f.id)}</div></td>
        <td>${e(f.contractType)}<div class="muted">${e(akadLabel(f.akadType))}</div></td>
        <td class="num">${fmtIDRShort(f.limitAmount)}</td>
        <td class="num">${fmtIDRShort(f.utilized)}<div class="muted">${fmtPct((f.utilized / Math.max(f.limitAmount, 1)) * 100)}</div></td>
        <td class="num">${fmtIDRShort(f.available)}</td>
        <td class="num strong">${fmtIDRShort(f.outstandingPrincipal)}</td>
        <td class="num">${f.drawdownCount}</td>
        <td>${f.rate.type === "FLOATING" ? `Floating ${fmtPct(f.rate.baseRatePct + f.rate.marginPct)}` : `Fixed ${fmtPct(f.rate.fixedRatePct)}`}<div class="muted">${fmtDate(f.effectiveFrom)} – ${fmtDate(f.availabilityEndDate)}</div></td>
        <td class="num"><a href="/facilities/${e(f.id)}">Detail →</a></td>
      </tr>`,
    )
    .join("");
  const body = `<div class="card">
    <div class="card-head">
      <div><h2 class="card-title">Daftar fasilitas</h2><p class="card-sub">Plafon, utilisasi, dan outstanding dihitung real-time dari seluruh tranche.</p></div>
      <div class="card-actions"><input class="field" style="padding:7px 10px;border:1px solid var(--line-strong);border-radius:8px;min-width:220px" placeholder="Cari debitur / ID…" data-table-filter="#facility-table" /></div>
    </div>
    <div class="table-wrap"><table class="table" id="facility-table">
      <thead><tr><th>Debitur</th><th>Jenis / akad</th><th class="num">Plafon</th><th class="num">Utilisasi</th><th class="num">Tersedia</th><th class="num">Outstanding</th><th class="num">Tranche</th><th>Rate</th><th></th></tr></thead>
      <tbody>
        ${rows || `<tr data-filter-empty><td colspan="9">${emptyState("Belum ada fasilitas", "Buat fasilitas manual atau proses limit booking dari LOS.")}</td></tr>`}
        <tr data-filter-empty class="hide"><td colspan="9">${emptyState("Tidak ditemukan", "Coba kata kunci lain.")}</td></tr>
      </tbody>
    </table></div>
  </div>`;
  return layout({
    title: "Fasilitas",
    subtitle: "Fasilitas kredit dan plafon yang menjadi induk seluruh tranche. Data dapat berasal dari limit booking LOS atau dibuat manual di LMS.",
    active: "/facilities",
    flash: opts.flash,
    actions: `<a class="btn btn-secondary" href="/drawdowns">Semua tranche</a><a class="btn btn-brass" href="/facilities/new">Fasilitas baru</a>`,
    body,
  });
}

export function newFacilityPage(opts: { flash?: Flash; form?: FormState } = {}): string {
  const form = opts.form;
  const rateType = val(form, "rateType", "FIXED");
  const rf = rateFields("", rateType, Number(val(form, "fixedRatePct", 0)), Number(val(form, "baseRatePct", 0)), Number(val(form, "marginPct", 0)));
  const today = businessToday();
  const body = `<form method="post" action="/facilities" data-money>
    <div class="grid-2">
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Identitas fasilitas</h2><p class="card-sub">Minimal nama debitur, plafon, dan periode ketersediaan.</p></div></div>
        <div class="card-body">
          <div class="form-section">
            <div class="section-title">Debitur &amp; referensi</div>
            <div class="form-grid">
              ${inputField("borrowerName", "Nama debitur", val(form, "borrowerName"), { required: true, cls: "span-2", placeholder: "PT Contoh Infrastruktur Tbk" })}
              ${inputField("borrowerRef", "Borrower ref", val(form, "borrowerRef"), { hint: "ID nasabah pada LOS/CIF.", placeholder: "b_xxx" })}
              ${inputField("applicationCode", "Application code", val(form, "applicationCode"), { placeholder: "LA-2026-0001" })}
              ${inputField("contractType", "Jenis fasilitas", val(form, "contractType", "TERM_LOAN"), { required: true, hint: "KI, KMK, PROJECT_FINANCE, TERM_LOAN, LOC, SBLC." })}
              ${selectField("akadType", "Akad / skema", [["KONVENSIONAL", "Konvensional"], ["MURABAHAH", "Murabahah"], ["MUSYARAKAH", "Musyarakah"], ["MUDHARABAH", "Mudharabah"], ["IJARAH", "Ijarah"]], val(form, "akadType", "KONVENSIONAL"))}
            </div>
          </div>
          <div class="form-section">
            <div class="section-title">Plafon &amp; availability</div>
            <div class="form-grid">
              ${moneyField("limitAmount", "Plafon fasilitas (Rp)", val(form, "limitAmount"), { required: true, cls: "span-2", placeholder: "500.000.000.000" })}
              ${inputField("effectiveFrom", "Effective from", val(form, "effectiveFrom", today), { type: "date", required: true })}
              ${inputField("availabilityEndDate", "Availability end", val(form, "availabilityEndDate", addMonths(today, 24)), { type: "date", required: true })}
            </div>
          </div>
          <div class="form-section">
            <div class="section-title">Basis rate &amp; margin</div>
            <div class="form-grid">
              ${rf.type}
              ${rf.fixed}
              ${rf.base}
              ${rf.margin}
            </div>
            <p class="form-note">Rate floating dihitung sebagai base rate + margin. Untuk akad bagi hasil, gunakan rate ekuivalen dan isi proyeksi laba per tranche.</p>
          </div>
        </div>
      </div>
      <div class="stack">
        <div class="card">
          <div class="card-head"><div><h2 class="card-title">Default schedule</h2><p class="card-sub">Dipakai saat tranche dibuat, dapat dioverride per drawdown.</p></div></div>
          <div class="card-body">
            <div class="form-grid">
              ${selectField("dayCountBasis", "Day count basis", [["ACT_360", "ACT/360"], ["ACT_365", "ACT/365"], ["THIRTY_360", "30/360"]], val(form, "dayCountBasis", "ACT_360"))}
              ${selectField("amortization", "Metode amortisasi", [["EFFECTIVE", "Efektif / menurun"], ["ANNUITY", "Anuitas"], ["FLAT", "Flat"], ["BULLET", "Bullet"]], val(form, "amortization", "EFFECTIVE"))}
              ${selectField("interestFrequency", "Frekuensi bunga", [["MONTHLY", "Bulanan"], ["QUARTERLY", "Kuartalan"], ["SEMI_ANNUAL", "Semesteran"], ["ANNUAL", "Tahunan"]], val(form, "interestFrequency", "MONTHLY"))}
              ${selectField("principalFrequency", "Frekuensi pokok", [["MONTHLY", "Bulanan"], ["QUARTERLY", "Kuartalan"], ["SEMI_ANNUAL", "Semesteran"], ["ANNUAL", "Tahunan"], ["BULLET", "Bullet"]], val(form, "principalFrequency", "MONTHLY"))}
              ${inputField("tenorMonths", "Tenor (bulan)", val(form, "tenorMonths", 12), { type: "number", min: 1, step: 1, required: true })}
              ${inputField("graceMonths", "Grace period (bulan)", val(form, "graceMonths", 0), { type: "number", min: 0, step: 1 })}
              ${selectField("graceMode", "Mode grace", [["INTEREST_ONLY", "Interest only (pokok ditunda)"], ["FULL_MORATORIUM", "Moratorium penuh"]], val(form, "graceMode", "INTEREST_ONLY"), { cls: "span-2" })}
              ${inputField("balloonPct", "Balloon (% pokok)", val(form, "balloonPct", 0), { type: "number", min: 0, max: 100, step: "0.01", hint: "0 = tanpa balloon." })}
              ${checkField("capitalizeGraceInterest", "Kapitalisasi bunga selama grace / moratorium", checked(form, "capitalizeGraceInterest", false))}
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-body">
            <div class="note">Fasilitas dibuat dengan status <strong>ACTIVE</strong>. Tranche hanya dapat dicairkan di dalam availability period dan tidak melebihi sisa plafon.</div>
            <div class="form-actions">
              <button class="btn btn-brass" type="submit">Simpan fasilitas</button>
              <a class="btn btn-secondary" href="/facilities">Batal</a>
            </div>
          </div>
        </div>
      </div>
    </div>
  </form>`;
  return layout({
    title: "Fasilitas baru",
    subtitle: "Definisikan plafon, akad, rate, dan default jadwal. Semua parameter dapat dioverride saat penarikan tranche.",
    active: "/facilities",
    flash: opts.flash,
    actions: `<a class="btn btn-secondary" href="/facilities">Kembali</a>`,
    body,
  });
}

function facilityDrawdownForm(facility: FacilityView, form: FormState): string {
  const today = businessToday();
  const valueDate = val(form, "valueDate", today);
  const rateType = val(form, "rateType", facility.rate.type);
  const rf = rateFields("", rateType, Number(val(form, "fixedRatePct", facility.rate.fixedRatePct)), Number(val(form, "baseRatePct", facility.rate.baseRatePct)), Number(val(form, "marginPct", facility.rate.marginPct)), facility.rate);
  const cfg = facility.defaultSchedule;
  const syariah = ["MUSYARAKAH", "MUDHARABAH"].includes(facility.akadType);
  return `<form method="post" action="/facilities/${e(facility.id)}/drawdowns" data-money id="new-drawdown">
    <div class="form-section">
      <div class="section-title">Penarikan tranche</div>
      <div class="form-grid">
        ${moneyField("amount", "Nominal drawdown (Rp)", val(form, "amount"), { required: true, cls: "span-2", placeholder: `Maksimal ${fmtIDR(facility.available)}` })}
        ${inputField("valueDate", "Value date", valueDate, { type: "date", required: true, hint: `Dalam ${fmtDate(facility.effectiveFrom)} – ${fmtDate(facility.availabilityEndDate)}.` })}
        ${inputField("reference", "Reference / txn ref", val(form, "reference"), { placeholder: "TRX-006" })}
        ${inputField("tenorMonths", "Tenor (bulan)", val(form, "tenorMonths", cfg.tenorMonths), { type: "number", min: 1, step: 1, required: true })}
        ${inputField("firstDueDate", "First due date (opsional)", val(form, "firstDueDate"), { type: "date", hint: "Kosongkan untuk mengikuti frekuensi bunga." })}
      </div>
    </div>
    <div class="form-section">
      <div class="section-title">Rate tranche</div>
      <div class="form-grid">
        ${rf.type}
        ${rf.fixed}
        ${rf.base}
        ${rf.margin}
      </div>
    </div>
    <div class="form-section">
      <div class="section-title">Override schedule</div>
      <div class="form-grid">
        ${selectField("dayCountBasis", "Day count basis", [["ACT_360", "ACT/360"], ["ACT_365", "ACT/365"], ["THIRTY_360", "30/360"]], val(form, "dayCountBasis", cfg.dayCountBasis))}
        ${selectField("amortization", "Amortisasi", [["EFFECTIVE", "Efektif / menurun"], ["ANNUITY", "Anuitas"], ["FLAT", "Flat"], ["BULLET", "Bullet"]], val(form, "amortization", cfg.amortization))}
        ${selectField("interestFrequency", "Frekuensi bunga", [["MONTHLY", "Bulanan"], ["QUARTERLY", "Kuartalan"], ["SEMI_ANNUAL", "Semesteran"], ["ANNUAL", "Tahunan"]], val(form, "interestFrequency", cfg.interestFrequency))}
        ${selectField("principalFrequency", "Frekuensi pokok", [["MONTHLY", "Bulanan"], ["QUARTERLY", "Kuartalan"], ["SEMI_ANNUAL", "Semesteran"], ["ANNUAL", "Tahunan"], ["BULLET", "Bullet"]], val(form, "principalFrequency", cfg.principalFrequency))}
        ${inputField("graceMonths", "Grace (bulan)", val(form, "graceMonths", cfg.graceMonths), { type: "number", min: 0, step: 1 })}
        ${selectField("graceMode", "Mode grace", [["INTEREST_ONLY", "Interest only"], ["FULL_MORATORIUM", "Moratorium penuh"]], val(form, "graceMode", cfg.graceMode))}
        ${inputField("balloonPct", "Balloon (%)", val(form, "balloonPct", cfg.balloonPct), { type: "number", min: 0, max: 100, step: "0.01" })}
        ${checkField("capitalizeGraceInterest", "Kapitalisasi bunga moratorium", checked(form, "capitalizeGraceInterest", cfg.capitalizeGraceInterest))}
      </div>
    </div>
    ${
      syariah
        ? `<div class="form-section">
          <div class="section-title">Bagi hasil syariah</div>
          <div class="form-grid">
            ${inputField("bankRatioPct", "Rasio bank (%)", val(form, "bankRatioPct", 60), { type: "number", min: 0, max: 100, step: "0.01" })}
            ${inputField("projectedProfitPerPeriod", "Proyeksi laba per periode", val(form, "projectedProfitPerPeriod"), { hint: "Pisahkan dengan koma atau titik koma, urut periode." })}
          </div>
        </div>`
        : ""
    }
    <div class="form-section">
      <div class="section-title">Biaya</div>
      <div class="form-grid three">
        ${moneyField("provisionFee", "Provisi (Rp)", val(form, "provisionFee", 0))}
        ${moneyField("adminFee", "Biaya admin (Rp)", val(form, "adminFee", 0))}
        ${moneyField("insuranceFee", "Asuransi (Rp)", val(form, "insuranceFee", 0))}
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-brass" type="submit">Buat tranche &amp; schedule</button>
      <span class="form-note">Sisa plafon saat ini ${fmtIDR(facility.available)}.</span>
    </div>
  </form>`;
}

export function facilityDetailPage(id: string, opts: { flash?: Flash; form?: FormState } = {}): string | undefined {
  const facility = getFacility(id);
  if (!facility) return undefined;
  const utilization = facility.limitAmount > 0 ? (facility.utilized / facility.limitAmount) * 100 : 0;
  const kpis = `<div class="kpi-grid">
    ${kpi("Plafon", fmtIDRShort(facility.limitAmount), `${fmtDate(facility.effectiveFrom)} – ${fmtDate(facility.availabilityEndDate)}`)}
    ${kpi("Utilisasi", fmtPct(utilization), `${fmtIDR(facility.utilized)} ditarik`, "teal")}
    ${kpi("Outstanding pokok", fmtIDRShort(facility.outstandingPrincipal), `${facility.drawdownCount} tranche`, "teal")}
    ${kpi("Sisa plafon", fmtIDRShort(facility.available), utilization > 85 ? "Mendekati batas plafon" : "Tersedia untuk drawdown", facility.available <= 0 ? "red" : "")}
  </div>`;
  const drawdownRows = facility.drawdowns
    .map(
      (d) => `<tr>
        <td><a class="strong" href="/drawdowns/${e(d.id)}">${e(d.reference)}</a><div class="muted mono">${e(d.id)}</div></td>
        <td>${fmtDate(d.valueDate)}</td>
        <td class="num">${fmtIDRShort(d.amount)}</td>
        <td class="num strong">${fmtIDRShort(d.summary.outstanding)}</td>
        <td>${rateText(d)}<div class="muted">${e(amortLabel(d.scheduleConfig.amortization))} · ${e(tenure(d.scheduleConfig.tenorMonths))}</div></td>
        <td>${fmtDate(d.summary.nextDueDate)}<div class="muted">${fmtIDR(d.summary.nextDueAmount)}</div></td>
        <td>${statusPill(d.status)}</td>
      </tr>`,
    )
    .join("");
  const info = `<div class="summary-grid">
    <div class="summary-item"><div class="k">Borrower ref</div><div class="v">${e(facility.borrowerRef || "—")}</div></div>
    <div class="summary-item"><div class="k">Application</div><div class="v">${e(facility.applicationCode || "—")}</div></div>
    <div class="summary-item"><div class="k">External ref</div><div class="v mono">${e(facility.externalRef)}</div></div>
    <div class="summary-item"><div class="k">Jenis fasilitas</div><div class="v">${e(facility.contractType)}</div></div>
    <div class="summary-item"><div class="k">Akad</div><div class="v">${e(akadLabel(facility.akadType))}</div></div>
    <div class="summary-item"><div class="k">Rate default</div><div class="v">${facility.rate.type === "FLOATING" ? `Floating ${fmtPct(facility.rate.baseRatePct)} + ${fmtPct(facility.rate.marginPct)}` : `Fixed ${fmtPct(facility.rate.fixedRatePct)}`}</div></div>
    <div class="summary-item"><div class="k">Day basis</div><div class="v">${e(basisLabel(facility.defaultSchedule.dayCountBasis))}</div></div>
    <div class="summary-item"><div class="k">Amortisasi</div><div class="v">${e(amortLabel(facility.defaultSchedule.amortization))} · ${e(freqLabel(facility.defaultSchedule.principalFrequency))}</div></div>
    <div class="summary-item"><div class="k">Grace default</div><div class="v">${facility.defaultSchedule.graceMonths ? `${facility.defaultSchedule.graceMonths} bulan · ${e(graceLabel(facility.defaultSchedule.graceMode, facility.defaultSchedule.capitalizeGraceInterest))}` : "Tanpa grace"}</div></div>
  </div>`;
  const body = `${kpis}
    <div class="grid-2" style="margin-bottom:16px">
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Profil fasilitas</h2><p class="card-sub">Referensi limit booking dan parameter default.</p></div></div>
        <div class="card-body">${info}</div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Tranche dalam fasilitas</h2><p class="card-sub">${facility.drawdownCount} penarikan tercatat.</p></div><a class="btn btn-secondary btn-sm" href="#new-drawdown">Tambah tranche</a></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Reference</th><th>Value date</th><th class="num">Nominal</th><th class="num">Outstanding</th><th>Schedule</th><th>Next due</th><th>Status</th></tr></thead>
          <tbody>${drawdownRows || `<tr><td colspan="7">${emptyState("Belum ada tranche", "Buat penarikan pertama di formulir bawah.")}</td></tr>`}</tbody>
        </table></div>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><div><h2 class="card-title">Buat tranche baru</h2><p class="card-sub">Schedule dihitung saat drawdown dibuat dan menjadi sumber kebenaran tagihan.</p></div><span class="chip">Tersedia <strong>${fmtIDRShort(facility.available)}</strong></span></div>
      <div class="card-body">${facilityDrawdownForm(facility, opts.form)}</div>
    </div>`;
  return layout({
    title: facility.borrowerName,
    subtitle: `${e(facility.id)} · ${e(facility.contractType)} · ${e(akadLabel(facility.akadType))}`,
    active: "/facilities",
    flash: opts.flash,
    actions: `<a class="btn btn-secondary" href="/facilities">Semua fasilitas</a><a class="btn btn-brass" href="#new-drawdown">Tranche baru</a>`,
    body,
  });
}

// ------------------------------------------------------------------ drawdowns
export function drawdownsPage(opts: { flash?: Flash } = {}): string {
  const drawdowns = listDrawdowns();
  const rows = drawdowns
    .map(
      (d) => `<tr data-search="${e(`${d.id} ${d.reference} ${d.facility?.borrowerName ?? ""} ${d.status}`)}" class="${d.summary.overdueAmount > 0 ? "row-overdue" : ""}">
        <td><a class="strong" href="/drawdowns/${e(d.id)}">${e(d.reference)}</a><div class="muted mono">${e(d.id)}</div></td>
        <td><a href="/facilities/${e(d.facilityId)}">${e(d.facility?.borrowerName ?? d.facilityId)}</a><div class="muted">${e(d.facility?.contractType ?? "")} · ${e(akadLabel(d.akadType))}</div></td>
        <td>${fmtDate(d.valueDate)}</td>
        <td class="num">${fmtIDRShort(d.amount)}</td>
        <td class="num strong">${fmtIDRShort(d.summary.outstanding)}</td>
        <td>${rateText(d)}<div class="muted">${e(amortLabel(d.scheduleConfig.amortization))}</div></td>
        <td>${fmtDate(d.summary.nextDueDate)}<div class="muted">${d.summary.nextDueAmount > 0 ? fmtIDR(d.summary.nextDueAmount) : "—"}</div></td>
        <td class="num ${d.summary.overdueAmount > 0 ? "strong" : ""}">${d.summary.overdueAmount > 0 ? fmtIDRShort(d.summary.overdueAmount) : "—"}</td>
        <td>${statusPill(d.status)}</td>
      </tr>`,
    )
    .join("");
  const body = `<div class="card">
    <div class="card-head">
      <div><h2 class="card-title">Seluruh tranche</h2><p class="card-sub">Satu baris = satu penarikan fasilitas dengan schedule tersendiri.</p></div>
      <input style="padding:7px 10px;border:1px solid var(--line-strong);border-radius:8px;min-width:240px" placeholder="Cari debitur / reference…" data-table-filter="#drawdown-table" />
    </div>
    <div class="table-wrap"><table class="table" id="drawdown-table">
      <thead><tr><th>Reference</th><th>Debitur / fasilitas</th><th>Value date</th><th class="num">Nominal</th><th class="num">Outstanding</th><th>Rate</th><th>Next due</th><th class="num">Overdue</th><th>Status</th></tr></thead>
      <tbody>
        ${rows || `<tr data-filter-empty><td colspan="9">${emptyState("Belum ada tranche", "Tranche dibuat dari detail fasilitas atau melalui integrasi disbursement LOS.")}</td></tr>`}
        <tr data-filter-empty class="hide"><td colspan="9">${emptyState("Tidak ditemukan", "Coba kata kunci lain.")}</td></tr>
      </tbody>
    </table></div>
  </div>`;
  return layout({
    title: "Tranche",
    subtitle: "Seluruh penarikan fasilitas lintas debitur, lengkap dengan outstanding, rate, dan tagihan berikutnya.",
    active: "/drawdowns",
    flash: opts.flash,
    actions: `<a class="btn btn-secondary" href="/facilities">Fasilitas</a><a class="btn btn-brass" href="/facilities/new">Fasilitas baru</a>`,
    body,
  });
}

function scheduleRows(view: DrawdownView): string {
  return view.schedule
    .map(
      (r) => `<tr class="${statusClass[r.status] ?? ""}" id="period-${r.periodNo}">
        <td class="mono strong">${r.periodNo}</td>
        <td>${e(periodLabel(r))}${r.note ? `<div class="muted">${e(r.note)}</div>` : ""}</td>
        <td class="num">${r.days}</td>
        <td class="num">${fmtNum(r.openingPrincipal)}</td>
        <td class="num">${fmtNum(r.principalDue)}</td>
        <td class="num">${fmtNum(r.interestDue)}</td>
        <td class="num strong">${fmtNum(r.totalDue)}</td>
        <td class="num">${fmtNum(r.closingPrincipal)}</td>
        <td class="num">${fmtPct(r.effectiveRatePct)}</td>
        <td>${rowPill(r.status)}</td>
        <td class="num">${r.paidPrincipal + r.paidInterest > 0 ? fmtNum(r.paidPrincipal + r.paidInterest) : "—"}</td>
        <td class="num">${r.status === "PENDING" || r.status === "PARTIAL" || r.status === "OVERDUE" ? `<a href="#payment-form">Bayar</a>` : "—"}</td>
      </tr>`,
    )
    .join("");
}

function lifecycleForms(view: DrawdownView): string {
  const nextDue = view.summary.nextDueDate ?? businessToday();
  const cfg = view.scheduleConfig;
  const closed = view.status === "WRITTEN_OFF" || view.status === "CLOSED";
  if (closed) {
    return `<div class="note ${view.status === "WRITTEN_OFF" ? "red" : "teal"}">Tranche berstatus ${e(view.status === "WRITTEN_OFF" ? "write-off" : "lunas")}. Aksi lifecycle dan pembayaran tidak tersedia.</div>`;
  }
  return `<div class="action-grid">
    <details class="action-card" id="action-refloat">
      <summary>Refloating rate</summary>
      <div class="action-body">
        <form method="post" action="/drawdowns/${e(view.id)}/refloat">
          <div class="form-grid">
            ${inputField("effectiveDate", "Effective date", nextDue, { type: "date", required: true })}
            ${inputField("baseRatePct", "Base rate baru (%)", view.rate.baseRatePct, { type: "number", step: "0.01", required: true })}
            ${inputField("marginPct", "Margin baru (%)", view.rate.marginPct, { type: "number", step: "0.01", required: true })}
            ${inputField("reason", "Alasan", "", { required: true, placeholder: "Penyesuaian base rate kuartal" })}
          </div>
          <p class="form-note">Periode jatuh tempo sebelum tanggal efektif tidak berubah. Sisa schedule dibentuk ulang dari outstanding.</p>
          <div class="form-actions"><button class="btn btn-brass btn-sm" type="submit">Proses refloat</button></div>
        </form>
      </div>
    </details>
    <details class="action-card" id="action-restructure">
      <summary>Restrukturisasi</summary>
      <div class="action-body">
        <form method="post" action="/drawdowns/${e(view.id)}/restructure">
          <div class="form-grid">
            ${inputField("effectiveDate", "Effective date", nextDue, { type: "date", required: true })}
            ${inputField("newTenorMonths", "Tenor baru (bulan)", "", { type: "number", min: 1, step: 1, hint: "Kosongkan untuk memakai sisa tenor + tambahan." })}
            ${inputField("additionalTenorMonths", "Tambahan tenor (bulan)", 0, { type: "number", min: 0, step: 1 })}
            ${selectField("newRateType", "Tipe rate baru", [["FIXED", "Fixed"], ["FLOATING", "Floating"]], view.rate.type)}
            ${inputField("newFixedRatePct", "Fixed rate baru (%)", view.rate.fixedRatePct || view.rate.baseRatePct + view.rate.marginPct, { type: "number", step: "0.01" })}
            ${inputField("newBaseRatePct", "Base rate baru (%)", view.rate.baseRatePct, { type: "number", step: "0.01" })}
            ${inputField("newMarginPct", "Margin baru (%)", view.rate.marginPct, { type: "number", step: "0.01" })}
            ${inputField("graceMonths", "Grace baru (bulan)", 0, { type: "number", min: 0, step: 1 })}
            ${selectField("graceMode", "Mode grace", [["INTEREST_ONLY", "Interest only"], ["FULL_MORATORIUM", "Moratorium penuh"]], "INTEREST_ONLY")}
            ${selectField("amortization", "Amortisasi", [["EFFECTIVE", "Efektif"], ["ANNUITY", "Anuitas"], ["FLAT", "Flat"], ["BULLET", "Bullet"]], cfg.amortization)}
            ${selectField("interestFrequency", "Frekuensi bunga", [["MONTHLY", "Bulanan"], ["QUARTERLY", "Kuartalan"], ["SEMI_ANNUAL", "Semesteran"], ["ANNUAL", "Tahunan"]], cfg.interestFrequency)}
            ${selectField("principalFrequency", "Frekuensi pokok", [["MONTHLY", "Bulanan"], ["QUARTERLY", "Kuartalan"], ["SEMI_ANNUAL", "Semesteran"], ["ANNUAL", "Tahunan"], ["BULLET", "Bullet"]], cfg.principalFrequency)}
            ${inputField("reason", "Alasan", "", { required: true, placeholder: "Restrukturisasi komite kredit" })}
          </div>
          <p class="form-note">Outstanding pada tanggal efektif menjadi pokok baru. Baris future lama dibatalkan, histori tetap tersimpan.</p>
          <div class="form-actions"><button class="btn btn-brass btn-sm" type="submit">Proses restrukturisasi</button></div>
        </form>
      </div>
    </details>
    <details class="action-card" id="action-standstill">
      <summary>Standstill / moratorium</summary>
      <div class="action-body">
        <form method="post" action="/drawdowns/${e(view.id)}/standstill">
          <div class="form-grid">
            ${inputField("effectiveDate", "Mulai efektif", nextDue, { type: "date", required: true })}
            ${inputField("months", "Durasi (bulan)", 6, { type: "number", min: 1, step: 1, required: true })}
            ${checkField("capitalizeInterest", "Kapitalisasi bunga standstill", false)}
            ${inputField("reason", "Alasan", "", { required: true, placeholder: "Standstill agreement" })}
          </div>
          <p class="form-note">Tidak ada tagihan selama standstill. Maturity bergeser sebesar durasi; bunga dapat dikapitalisasi atau ditagihkan pada periode pertama setelahnya.</p>
          <div class="form-actions"><button class="btn btn-brass btn-sm" type="submit">Proses standstill</button></div>
        </form>
      </div>
    </details>
    <details class="action-card danger" id="action-writeoff">
      <summary>Write-off</summary>
      <div class="action-body">
        <form method="post" action="/drawdowns/${e(view.id)}/write-off" data-money data-confirm="Write-off bersifat final pada tranche ini. Lanjutkan?">
          <div class="form-grid">
            ${inputField("effectiveDate", "Effective date", businessToday(), { type: "date", required: true })}
            ${moneyField("amount", "Nominal (kosong = seluruh outstanding)", "", { hint: `Outstanding ${fmtIDR(view.summary.outstanding)}.` })}
            ${inputField("reason", "Alasan", "", { required: true, placeholder: "Keputusan hapus buku komite" })}
          </div>
          <p class="form-note">Write-off penuh membatalkan seluruh baris future dan mengubah status menjadi WRITTEN_OFF. Write-off parsial hanya mengurangi outstanding.</p>
          <div class="form-actions"><button class="btn btn-danger btn-sm" type="submit">Proses write-off</button></div>
        </form>
      </div>
    </details>
  </div>`;
}

export function drawdownDetailPage(id: string, opts: { flash?: Flash } = {}): string | undefined {
  const view = getDrawdown(id);
  if (!view) return undefined;
  const facility = view.facility;
  const summary = view.summary;
  const unpaid = view.schedule.filter((r) => r.status !== "PAID" && r.status !== "CANCELLED" && r.totalDue - r.paidPrincipal - r.paidInterest > 0);
  const paymentOptions = unpaid
    .map(
      (r) =>
        `<option value="${r.periodNo}">Periode ${r.periodNo} · ${fmtDate(r.dueDate)} · sisa ${fmtIDR(r.totalDue - r.paidPrincipal - r.paidInterest)}</option>`,
    )
    .join("");
  const payments = [...view.payments].reverse();
  const events = [...view.events].reverse();
  const kpis = `<div class="kpi-grid">
    ${kpi("Pokok tranche", fmtIDRShort(summary.principal), summary.capitalizedInterest > 0 ? `Termasuk kapitalisasi ${fmtIDRShort(summary.capitalizedInterest)}` : `Nominal awal ${fmtIDRShort(summary.originalAmount)}`)}
    ${kpi("Outstanding", fmtIDRShort(summary.outstanding), `${summary.periods} periode · ${fmtPct(summary.effectiveRatePct)} efektif`, "teal")}
    ${kpi("Tagihan berikutnya", summary.nextDueDate ? fmtIDRShort(summary.nextDueAmount) : "—", summary.nextDueDate ? fmtDate(summary.nextDueDate) : "Tidak ada tagihan tersisa", summary.overdueAmount > 0 ? "red" : "")}
    ${kpi(
      summary.overdueAmount > 0 ? "Tunggakan" : "Status tranche",
      summary.overdueAmount > 0 ? fmtIDRShort(summary.overdueAmount) : view.status === "ACTIVE" ? "Aktif" : view.status === "STANDSTILL" ? "Standstill" : view.status === "WRITTEN_OFF" ? "Write-off" : "Lunas",
      summary.overdueAmount > 0 ? `Overdue ${fmtIDR(summary.overdueAmount)}` : `Proyeksi bunga ${fmtIDRShort(summary.totalInterest)}`,
      summary.overdueAmount > 0 ? "red" : "blue",
    )}
  </div>`;
  const config = `<div class="summary-grid">
    <div class="summary-item"><div class="k">Reference</div><div class="v mono">${e(view.reference)}</div></div>
    <div class="summary-item"><div class="k">Drawdown ID</div><div class="v mono">${e(view.id)}</div></div>
    <div class="summary-item"><div class="k">External ref</div><div class="v mono">${e(view.externalRef)}</div></div>
    <div class="summary-item"><div class="k">Value date</div><div class="v">${fmtDate(view.valueDate)}</div></div>
    <div class="summary-item"><div class="k">Akad</div><div class="v">${e(akadLabel(view.akadType))}</div></div>
    <div class="summary-item"><div class="k">Rate</div><div class="v">${rateText(view)}</div></div>
    <div class="summary-item"><div class="k">Day basis</div><div class="v">${e(basisLabel(view.scheduleConfig.dayCountBasis))}</div></div>
    <div class="summary-item"><div class="k">Amortisasi</div><div class="v">${e(amortLabel(view.scheduleConfig.amortization))}</div></div>
    <div class="summary-item"><div class="k">Frekuensi</div><div class="v">${e(freqLabel(view.scheduleConfig.interestFrequency))} bunga · ${e(freqLabel(view.scheduleConfig.principalFrequency))} pokok</div></div>
    <div class="summary-item"><div class="k">Tenor</div><div class="v">${e(tenure(view.scheduleConfig.tenorMonths))}</div></div>
    <div class="summary-item"><div class="k">Grace</div><div class="v">${view.scheduleConfig.graceMonths ? `${view.scheduleConfig.graceMonths} bln · ${e(graceLabel(view.scheduleConfig.graceMode, view.scheduleConfig.capitalizeGraceInterest))}` : "Tanpa grace"}</div></div>
    <div class="summary-item"><div class="k">Balloon</div><div class="v">${view.scheduleConfig.balloonPct ? fmtPct(view.scheduleConfig.balloonPct) : "—"}</div></div>
    <div class="summary-item"><div class="k">Jatuh tempo pertama</div><div class="v">${fmtDate(summary.firstDueDate)}</div></div>
    <div class="summary-item"><div class="k">Jatuh tempo terakhir</div><div class="v">${fmtDate(summary.lastDueDate)}</div></div>
    <div class="summary-item"><div class="k">Biaya</div><div class="v">${fmtIDRShort(summary.totalFees)}</div></div>
    <div class="summary-item"><div class="k">Standstill s.d.</div><div class="v">${view.standstillUntil ? fmtDate(view.standstillUntil) : "—"}</div></div>
    <div class="summary-item"><div class="k">Refloat / restrukturisasi</div><div class="v">${view.refloatCount}x / ${view.restructuredCount}x</div></div>
    <div class="summary-item"><div class="k">Write-off</div><div class="v">${view.writtenOffPrincipal > 0 ? fmtIDR(view.writtenOffPrincipal) : "—"}</div></div>
  </div>`;
  const rateChanges = view.rateChanges.length
    ? `<div class="table-wrap"><table class="table">
        <thead><tr><th>Efektif</th><th class="num">Base</th><th class="num">Margin</th><th>Alasan</th></tr></thead>
        <tbody>${view.rateChanges
          .map(
            (rc) => `<tr><td>${fmtDate(rc.effectiveDate)}</td><td class="num">${fmtPct(rc.baseRatePct)}</td><td class="num">${fmtPct(rc.marginPct)}</td><td>${e(rc.reason)}</td></tr>`,
          )
          .join("")}</tbody>
      </table></div>`
    : "";
  const paymentCard = `<div class="card" id="payment-form">
    <div class="card-head"><div><h2 class="card-title">Pembayaran</h2><p class="card-sub">Alokasi otomatis: bunga tertunggak lebih dulu, lalu pokok.</p></div><span class="chip">${view.payments.length} pembayaran</span></div>
    <div class="card-body">
      ${
        unpaid.length
          ? `<form method="post" action="/drawdowns/${e(view.id)}/payments" data-money>
              <div class="form-grid four">
                <div class="field span-2"><label>Periode tagihan</label><select name="periodNo" required>${paymentOptions}</select></div>
                ${inputField("valueDate", "Tanggal bayar", businessToday(), { type: "date", required: true })}
                ${moneyField("amount", "Nominal (kosong = lunas)", "", { hint: "Melebihi sisa tagihan akan ditolak." })}
              </div>
              <div class="form-actions"><button class="btn btn-brass" type="submit">Catat pembayaran</button><span class="form-note">Pembayaran pada periode PAID/CANCELLED ditolak (409).</span></div>
            </form>`
          : `<div class="note teal">Tidak ada tagihan aktif yang dapat dibayar pada tranche ini.</div>`
      }
      <div class="table-wrap" style="margin-top:18px"><table class="table">
        <thead><tr><th>Payment ID</th><th>Periode</th><th>Tanggal</th><th class="num">Nominal</th><th class="num">Pokok</th><th class="num">Bunga</th><th>Aktor</th></tr></thead>
        <tbody>${
          payments.length
            ? payments
                .map(
                  (p) => `<tr><td class="mono">${e(p.id)}</td><td>${p.periodNo}</td><td>${fmtDate(p.valueDate)}</td><td class="num strong">${fmtIDR(p.amount)}</td><td class="num">${fmtIDR(p.principal)}</td><td class="num">${fmtIDR(p.interest)}</td><td>${e(p.actor)}</td></tr>`,
                )
                .join("")
            : `<tr><td colspan="7">${emptyState("Belum ada pembayaran", "Pembayaran yang dicatat akan muncul di sini.")}</td></tr>`
        }</tbody>
      </table></div>
    </div>
  </div>`;
  const eventCard = `<div class="card">
    <div class="card-head"><div><h2 class="card-title">Riwayat event</h2><p class="card-sub">Audit trail tranche dan aksi lifecycle.</p></div></div>
    <div class="card-body"><ul class="timeline">${events
      .map(
        (ev) => `<li class="timeline-item ${ev.type === "WRITE_OFF" ? "bad" : ev.type === "PAYMENT" ? "ok" : ""}">
          <div class="timeline-title">${e(eventLabel(ev.type))}</div>
          <div class="timeline-meta">${fmtDateTime(ev.at)} · ${e(ev.actor)}${ev.effectiveDate ? ` · efektif ${fmtDate(ev.effectiveDate)}` : ""}</div>
          ${ev.reason ? `<div class="timeline-desc">${e(ev.reason)}</div>` : ""}
        </li>`,
      )
      .join("")}</ul></div>
  </div>`;
  const body = `${kpis}
    <div class="grid-2" style="margin-bottom:16px">
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Parameter schedule</h2><p class="card-sub">Snapshot konfigurasi yang membentuk jadwal saat ini.</p></div>${view.standstillUntil ? `<span class="pill warn">Standstill s.d. ${fmtDate(view.standstillUntil)}</span>` : statusPill(view.status)}</div>
        <div class="card-body">${config}
          ${rateChanges ? `<div class="section-title" style="margin-top:20px">Perubahan rate</div>${rateChanges}` : ""}
        </div>
      </div>
      <div class="stack">${paymentCard}${eventCard}</div>
    </div>
    <div class="card">
      <div class="card-head">
        <div><h2 class="card-title">Schedule angsuran</h2><p class="card-sub">${summary.periods} periode · pokok ${fmtIDR(summary.totalPrincipal)} · bunga ${fmtIDR(summary.totalInterest)} · total ${fmtIDR(summary.totalDue)}</p></div>
        <div class="card-actions"><a class="btn btn-secondary btn-sm" href="/api/v1/drawdowns/${e(view.id)}/schedule?format=csv">Unduh CSV</a><button class="btn btn-secondary btn-sm" type="button" data-print>Cetak</button></div>
      </div>
      <div class="table-wrap"><table class="table schedule-table">
        <thead><tr><th>#</th><th>Periode</th><th class="num">Hari</th><th class="num">Pokok awal</th><th class="num">Pokok</th><th class="num">Bunga</th><th class="num">Total</th><th class="num">Sisa pokok</th><th class="num">Rate</th><th>Status</th><th class="num">Dibayar</th><th></th></tr></thead>
        <tbody>${scheduleRows(view)}</tbody>
      </table></div>
      <div class="card-foot">Baris PAID tidak berubah oleh refloat/restrukturisasi. Baris CANCELLED tetap ditampilkan untuk jejak audit.</div>
    </div>
    <div class="card" style="margin-top:16px">
      <div class="card-head"><div><h2 class="card-title">Aksi lifecycle</h2><p class="card-sub">Refloating, restrukturisasi, standstill, dan write-off.</p></div></div>
      <div class="card-body">${lifecycleForms(view)}</div>
    </div>`;
  return layout({
    title: `${view.reference} · ${facility?.borrowerName ?? view.facilityId}`,
    subtitle: `${e(view.id)} · ${e(amortLabel(view.scheduleConfig.amortization))} · ${e(basisLabel(view.scheduleConfig.dayCountBasis))} · value ${fmtDate(view.valueDate)}`,
    active: "/drawdowns",
    flash: opts.flash,
    actions: `<a class="btn btn-secondary" href="/drawdowns">Semua tranche</a><a class="btn btn-secondary" href="/facilities/${e(view.facilityId)}">Fasilitas</a><a class="btn btn-brass" href="/api/v1/drawdowns/${e(view.id)}/schedule?format=csv">CSV</a>`,
    body,
  });
}

// ------------------------------------------------------------------ reports
export function reportsPage(opts: { flash?: Flash; days?: number } = {}): string {
  const days = [30, 60, 90].includes(Number(opts.days)) ? Number(opts.days) : 30;
  const portfolio = portfolioReport();
  const maturity = maturityReport();
  const cashflow = cashflowReport(12);
  const due = dueReport(days);
  const lifecycle = lifecycleReport();
  const maxBucket = Math.max(...maturity.buckets.map((b) => b.amount), 1);
  const maxFlow = Math.max(...cashflow.months.map((m) => m.total), 1);
  const totalLimit = portfolio.reduce((s, r) => s + r.facility.limitAmount, 0);
  const totalOutstanding = portfolio.reduce((s, r) => s + r.facility.outstandingPrincipal, 0);
  const dueTotal = due.reduce((s, r) => s + r.remaining, 0);

  const kpis = `<div class="kpi-grid">
    ${kpi("Total plafon", fmtIDRShort(totalLimit), `${portfolio.length} fasilitas`)}
    ${kpi("Outstanding", fmtIDRShort(totalOutstanding), `${portfolio.reduce((s, r) => s + r.facility.drawdownCount, 0)} tranche`, "teal")}
    ${kpi(`Tagihan ${days} hari`, fmtIDRShort(dueTotal), `${due.length} baris schedule`, "blue")}
    ${kpi("Bunga proyeksi 12 bln", fmtIDRShort(cashflow.totals.interest), `Pokok ${fmtIDRShort(cashflow.totals.principal)}`)}
  </div>`;

  const PortfolioTable = `<div class="card" id="portfolio">
    <div class="card-head"><div><h2 class="card-title">Portofolio</h2><p class="card-sub">Rekap fasilitas, utilisasi, outstanding, dan kualitas lifecycle.</p></div><a class="btn btn-secondary btn-sm" href="/api/v1/reports/portfolio?format=csv">CSV</a></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Fasilitas</th><th class="num">Plafon</th><th class="num">Utilisasi</th><th class="num">Outstanding</th><th class="num">Rate</th><th class="num">Aktif</th><th class="num">Standstill</th><th class="num">Write-off</th><th class="num">Restruktur</th></tr></thead>
      <tbody>${portfolio
        .map(
          (r) => `<tr>
            <td><a class="strong" href="/facilities/${e(r.facility.id)}">${e(r.borrowerName)}</a><div class="muted mono">${e(r.facility.id)} · ${e(r.facility.contractType)}</div></td>
            <td class="num">${fmtIDR(r.facility.limitAmount)}</td>
            <td class="num">${fmtPct((r.facility.utilized / Math.max(r.facility.limitAmount, 1)) * 100)}</td>
            <td class="num strong">${fmtIDR(r.facility.outstandingPrincipal)}</td>
            <td class="num">${fmtPct(r.weightedRatePct)}</td>
            <td class="num">${r.activeDrawdowns}</td>
            <td class="num">${r.standstill}</td>
            <td class="num">${r.writtenOff > 0 ? fmtIDRShort(r.writtenOff) : "—"}</td>
            <td class="num">${r.restructured}</td>
          </tr>`,
        )
        .join("")}</tbody>
    </table></div>
  </div>`;

  const MaturityTable = `<div class="card" id="maturity">
    <div class="card-head"><div><h2 class="card-title">Maturity profile</h2><p class="card-sub">Outstanding berdasarkan sisa waktu ke jatuh tempo terakhir tranche.</p></div><a class="btn btn-secondary btn-sm" href="/api/v1/reports/maturity?format=csv">CSV</a></div>
    <div class="card-body"><div class="bars">${maturity.buckets
      .map((b) => barRow(b.label, b.amount, maxBucket, `${fmtIDRShort(b.amount)} · ${b.drawdowns} trx`, b.to && b.to <= 90 ? "teal" : ""))
      .join("")}</div>
      <div class="stat-strip"><div class="s"><div class="k">Total outstanding</div><div class="v">${fmtIDR(maturity.total)}</div></div></div>
    </div>
  </div>`;

  const CashflowTable = `<div class="card" id="cashflow">
    <div class="card-head"><div><h2 class="card-title">Cashflow 12 bulan</h2><p class="card-sub">Proyeksi tagihan pokok + bunga/margin per bulan.</p></div><a class="btn btn-secondary btn-sm" href="/api/v1/reports/cashflow?months=12&format=csv">CSV</a></div>
    <div class="card-body">
      <div class="column-chart">
        ${cashflow.months
          .map((m) => {
            const height = m.total > 0 ? Math.max(1.5, (m.total / maxFlow) * 100) : 0;
            return `<div class="column" title="${e(`${m.label}: ${fmtIDR(m.total)}`)}">
              <div class="col-stack" style="height:${height}%"><div class="seg interest" style="flex:${m.interest || 0.001}"></div><div class="seg principal" style="flex:${m.principal || 0.001}"></div></div>
              <div class="col-label">${e(m.label)}</div>
            </div>`;
          })
          .join("")}
      </div>
      <div class="legend" style="margin-top:14px"><span><i></i>Pokok</span><span><i class="teal"></i>Bunga / margin</span></div>
    </div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Bulan</th><th class="num">Pokok</th><th class="num">Bunga</th><th class="num">Total</th></tr></thead>
      <tbody>${cashflow.months
        .map((m) => `<tr><td>${e(m.label)} <span class="muted mono">${e(m.month)}</span></td><td class="num">${fmtIDR(m.principal)}</td><td class="num">${fmtIDR(m.interest)}</td><td class="num strong">${fmtIDR(m.total)}</td></tr>`)
        .join("")}</tbody>
    </table></div>
  </div>`;

  const DueTable = `<div class="card" id="due">
    <div class="card-head"><div><h2 class="card-title">Daftar jatuh tempo</h2><p class="card-sub">Tagihan belum lunas sampai ${days} hari ke depan, termasuk overdue.</p></div>
      <form method="get" action="/reports#due" class="card-actions">
        <select name="days" onchange="this.form.submit()" style="padding:7px 10px;border:1px solid var(--line-strong);border-radius:8px">
          ${[30, 60, 90].map((d) => `<option value="${d}"${d === days ? " selected" : ""}>${d} hari</option>`).join("")}
        </select>
        <a class="btn btn-secondary btn-sm" href="/api/v1/reports/due?days=${days}&format=csv">CSV</a>
      </form>
    </div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Debitur</th><th>Fasilitas</th><th>Tranche</th><th>Periode</th><th>Jatuh tempo</th><th class="num">Pokok</th><th class="num">Bunga</th><th class="num">Sisa</th><th>Status</th></tr></thead>
      <tbody>${due
        .map(
          (r) => `<tr class="${r.status === "OVERDUE" ? "row-overdue" : ""}">
            <td><strong>${e(r.borrowerName)}</strong></td>
            <td class="mono">${e(r.facilityId)}</td>
            <td><a href="/drawdowns/${e(r.drawdownId)}">${e(r.drawdownRef)}</a></td>
            <td class="num">${r.periodNo}</td>
            <td class="nowrap">${fmtDate(r.dueDate)}<div class="muted">${r.daysToDue < 0 ? `${Math.abs(r.daysToDue)} hari lewat` : `${r.daysToDue} hari lagi`}</div></td>
            <td class="num">${fmtIDR(r.principal)}</td>
            <td class="num">${fmtIDR(r.interest)}</td>
            <td class="num strong">${fmtIDR(r.remaining)}</td>
            <td>${r.status === "OVERDUE" ? '<span class="pill bad">Overdue</span>' : '<span class="pill warn">Upcoming</span>'}</td>
          </tr>`,
        )
        .join("") || `<tr><td colspan="9">${emptyState("Tidak ada tagihan", "Tidak ada tagihan dalam rentang ini.")}</td></tr>`}</tbody>
    </table></div>
  </div>`;

  const LifecycleTable = `<div class="card" id="lifecycle">
    <div class="card-head"><div><h2 class="card-title">Register lifecycle</h2><p class="card-sub">Jejak refloat, restrukturisasi, standstill, dan write-off.</p></div><a class="btn btn-secondary btn-sm" href="/api/v1/reports/lifecycle?format=csv">CSV</a></div>
    <div class="table-wrap"><table class="table">
      <thead><tr><th>Waktu</th><th>Tranche</th><th>Debitur</th><th>Aksi</th><th>Efektif</th><th>Alasan</th></tr></thead>
      <tbody>${lifecycle
        .map(
          (x) => `<tr>
            <td class="nowrap">${fmtDateTime(x.at)}</td>
            <td><a href="/drawdowns/${e(x.drawdownId)}">${e(x.drawdownRef)}</a><div class="muted mono">${e(x.facilityId)}</div></td>
            <td>${e(x.borrowerName)}</td>
            <td>${eventLabel(x.type) === "Write-off" ? '<span class="pill bad">Write-off</span>' : x.type === "STANDSTILL" ? '<span class="pill warn">Standstill</span>' : '<span class="pill blue">' + e(eventLabel(x.type)) + "</span>"}</td>
            <td>${fmtDate(x.effectiveDate)}</td>
            <td>${e(x.reason ?? "—")}</td>
          </tr>`,
        )
        .join("") || `<tr><td colspan="6">${emptyState("Belum ada aktivitas", "Aksi lifecycle akan tercatat di sini.")}</td></tr>`}</tbody>
    </table></div>
  </div>`;

  const body = `${kpis}
    <div class="toc"><a href="#portfolio">Portofolio</a><a href="#maturity">Maturity</a><a href="#cashflow">Cashflow</a><a href="#due">Jatuh tempo</a><a href="#lifecycle">Lifecycle</a></div>
    <div class="report-grid">
      <div class="span-2">${PortfolioTable}</div>
      ${MaturityTable}
      ${CashflowTable}
      <div class="span-2">${DueTable}</div>
    </div>
    <div style="margin-top:16px">${LifecycleTable}</div>`;
  return layout({
    title: "Laporan pembiayaan",
    subtitle: "Portofolio, maturity, cashflow, tagihan jatuh tempo, dan register lifecycle. Semua tabel dapat diunduh sebagai CSV.",
    active: "/reports",
    flash: opts.flash,
    actions: `<button class="btn btn-secondary" type="button" data-print>Cetak</button><a class="btn btn-brass" href="/api/v1/reports/portfolio?format=csv">Unduh portofolio</a>`,
    body,
  });
}

// ------------------------------------------------------------------ api docs
export function apiDocsPage(): string {
  const body = `<div class="grid-2">
    <div class="stack">
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Kontrak integrasi LOS ⇄ LMS</h2><p class="card-sub">Dua event outbox LOS yang harus diproses agar fasilitas dan tranche terbentuk di LMS.</p></div><span class="pill ok">v1.0</span></div>
        <div class="card-body">
          <div class="section-title">1 · Limit booking</div>
          <p class="form-note">Dikirim saat limit fasilitas di-book di LOS. LMS membuat fasilitas idempoten dengan <code class="inline">externalRef = LOS:&lt;facilityId&gt;</code>.</p>
          <pre class="code-block"><span class="c">POST</span> /api/v1/integrations/los/limit-booking
{
  "facilityId": "fac_001",
  "borrowerName": "PT Nusantara Infrastruktur Tbk",
  "contractType": "KI",
  "akadType": "KONVENSIONAL",
  "amount": 500000000000,
  "effectiveFrom": "2026-01-01",
  "availabilityEndDate": "2027-12-31",
  "tenorMonths": 24,
  "gracePeriodMonths": 3,
  "rateType": "FLOATING",
  "baseRatePct": 8.25,
  "marginPct": 2.25
}</pre>
          <p class="form-note" style="margin-top:10px">Respons: <code class="inline">data.facilityId</code>, <code class="inline">data.lmsFacilityRef</code>, <code class="inline">data.idempotent</code>.</p>
          <div class="section-title" style="margin-top:20px">2 · Disbursement</div>
          <p class="form-note">Dikirim saat pencairan disetujui. LMS membuat tranche dan schedule dari sisa plafon.</p>
          <pre class="code-block"><span class="c">POST</span> /api/v1/integrations/los/disbursement
{
  "txnRef": "DIS-2026-0001",
  "limitRef": "FAC-2026-0001",
  "amount": 120000000000,
  "valueDate": "2026-02-15",
  "beneficiary": "PT Kontraktor Mitra",
  "tenorMonths": 24
}</pre>
          <p class="form-note" style="margin-top:10px">Simpan <code class="inline">drawdownId</code> dan <code class="inline">scheduleUrl</code> pada disbursement LOS. Retry dengan <code class="inline">txnRef</code> sama tidak menggandakan tranche.</p>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Endpoint utama</h2><p class="card-sub">Semua respons memakai envelope <code class="inline">{ data, meta? }</code>.</p></div></div>
        <div class="table-wrap"><table class="table api-table">
          <thead><tr><th>Method</th><th>Path</th><th>Fungsi</th></tr></thead>
          <tbody>
            <tr><td>GET</td><td>/api/v1/health</td><td>Status service</td></tr>
            <tr><td>GET/POST</td><td>/api/v1/facilities</td><td>List / buat fasilitas</td></tr>
            <tr><td>GET</td><td>/api/v1/facilities/:id</td><td>Detail fasilitas + tranche</td></tr>
            <tr><td>POST</td><td>/api/v1/facilities/:id/drawdowns</td><td>Buat tranche + schedule</td></tr>
            <tr><td>POST</td><td>/api/v1/simulate</td><td>Simulasi schedule tanpa simpan</td></tr>
            <tr><td>GET</td><td>/api/v1/drawdowns</td><td>List seluruh tranche</td></tr>
            <tr><td>GET</td><td>/api/v1/drawdowns/:id</td><td>Detail + schedule + event</td></tr>
            <tr><td>GET</td><td>/api/v1/drawdowns/:id/schedule?format=csv</td><td>Unduh schedule</td></tr>
            <tr><td>POST</td><td>/api/v1/drawdowns/:id/payments</td><td>Catat pembayaran</td></tr>
            <tr><td>POST</td><td>/api/v1/drawdowns/:id/refloat</td><td>Refloating rate</td></tr>
            <tr><td>POST</td><td>/api/v1/drawdowns/:id/restructure</td><td>Restrukturisasi</td></tr>
            <tr><td>POST</td><td>/api/v1/drawdowns/:id/standstill</td><td>Standstill</td></tr>
            <tr><td>POST</td><td>/api/v1/drawdowns/:id/write-off</td><td>Write-off</td></tr>
            <tr><td>GET</td><td>/api/v1/reports/portfolio</td><td>Laporan portofolio</td></tr>
            <tr><td>GET</td><td>/api/v1/reports/maturity</td><td>Maturity bucket</td></tr>
            <tr><td>GET</td><td>/api/v1/reports/cashflow?months=12</td><td>Proyeksi cashflow</td></tr>
            <tr><td>GET</td><td>/api/v1/reports/due?days=30</td><td>Daftar jatuh tempo</td></tr>
            <tr><td>GET</td><td>/api/v1/reports/lifecycle</td><td>Register lifecycle</td></tr>
          </tbody>
        </table></div>
        <div class="card-foot">Report menerima <code class="inline">?format=csv</code>. Header <code class="inline">Idempotency-Key</code> opsional untuk POST.</div>
      </div>
    </div>
    <div class="stack">
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Coba cepat</h2><p class="card-sub">Jalankan dari terminal dengan server LMS aktif.</p></div><button class="btn btn-secondary btn-sm" type="button" data-copy="#curl-sample">Salin</button></div>
        <div class="card-body">
          <pre class="code-block" id="curl-sample">curl -s http://127.0.0.1:4311/api/v1/health

curl -s http://127.0.0.1:4311/api/v1/facilities

curl -s -X POST http://127.0.0.1:4311/api/v1/simulate \\
  -H 'content-type: application/json' \\
  -d '{
    "amount": 120000000000,
    "valueDate": "2026-02-15",
    "rate": { "type": "FLOATING", "baseRatePct": 8.25, "marginPct": 2.25 },
    "scheduleConfig": {
      "dayCountBasis": "ACT_360",
      "interestFrequency": "MONTHLY",
      "principalFrequency": "QUARTERLY",
      "amortization": "EFFECTIVE",
      "tenorMonths": 24,
      "graceMonths": 3
    }
  }'</pre>
          <p class="form-note" style="margin-top:10px">Bila env <code class="inline">LMS_API_KEY</code> diset, tambahkan header <code class="inline">x-api-key</code> pada setiap request API (kecuali health).</p>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Error envelope</h2><p class="card-sub">Selalu sama untuk seluruh endpoint.</p></div></div>
        <div class="card-body">
          <pre class="code-block">{
  "error": {
    "code": "UNPROCESSABLE",
    "message": "Nominal melebihi sisa plafon (Rp 20.000.000.000).",
    "details": { "available": 20000000000 }
  }
}</pre>
          <div class="table-wrap" style="margin-top:12px"><table class="table">
            <thead><tr><th>HTTP</th><th>Code</th><th>Kapan</th></tr></thead>
            <tbody>
              <tr><td>400</td><td class="mono">VALIDATION_ERROR</td><td>Field wajib / format salah</td></tr>
              <tr><td>401</td><td class="mono">UNAUTHORIZED</td><td>API key tidak cocok</td></tr>
              <tr><td>404</td><td class="mono">NOT_FOUND</td><td>Fasilitas / drawdown tidak ada</td></tr>
              <tr><td>409</td><td class="mono">CONFLICT</td><td>Periode sudah dibayar</td></tr>
              <tr><td>422</td><td class="mono">UNPROCESSABLE</td><td>Aturan bisnis dilanggar</td></tr>
            </tbody>
          </table></div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><div><h2 class="card-title">Rumus &amp; konvensi</h2><p class="card-sub">Dokumen lengkap tersedia di repository.</p></div></div>
        <div class="card-body">
          <div class="detail-list">
            <dt>Day count</dt><dd>ACT/360, ACT/365, 30/360</dd>
            <dt>Amortisasi</dt><dd>Anuitas, efektif, flat, bullet</dd>
            <dt>Grace</dt><dd>Interest only / moratorium penuh</dd>
            <dt>Rate</dt><dd>Fixed atau floating (base + margin)</dd>
            <dt>Pembulatan</dt><dd>Rupiah penuh; periode akhir menutup pokok</dd>
          </div>
          <p class="form-note" style="margin-top:14px">Lihat <code class="inline">lms/docs/03-api.md</code> dan <code class="inline">lms/docs/02-konvensi-pembiayaan.md</code> untuk formula, contoh, dan aturan state.</p>
        </div>
      </div>
    </div>
  </div>`;
  return layout({
    title: "Kontrak API",
    subtitle: "Interface yang dipakai LOS untuk limit booking, disbursement, dan pembacaan schedule. Dirancang idempoten agar retry outbox aman.",
    active: "/api-docs",
    body,
  });
}
