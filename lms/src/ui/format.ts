import type { DrawdownStatus, ScheduleRowStatus } from "../types";

export function e(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function fmtIDR(value: number): string {
  return `Rp ${Math.round(value || 0).toLocaleString("id-ID")}`;
}

export function fmtIDRShort(value: number): string {
  const n = Math.abs(value || 0);
  if (n >= 1_000_000_000_000) return `Rp ${(value / 1_000_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 2 })} triliun`;
  if (n >= 1_000_000_000) return `Rp ${(value / 1_000_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} miliar`;
  if (n >= 1_000_000) return `Rp ${(value / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} juta`;
  return fmtIDR(value);
}

export function fmtNum(value: number): string {
  return Math.round(value || 0).toLocaleString("id-ID");
}

export function fmtPct(value: number): string {
  return `${(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}

export function fmtDate(value?: string): string {
  if (!value) return "—";
  const d = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return e(value);
  return new Intl.DateTimeFormat("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(d);
}

export function fmtDateTime(value?: string): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return e(value);
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(d);
}

export function statusPill(status: DrawdownStatus | string): string {
  const map: Record<string, { label: string; cls: string }> = {
    ACTIVE: { label: "Aktif", cls: "ok" },
    STANDSTILL: { label: "Standstill", cls: "warn" },
    WRITTEN_OFF: { label: "Write-off", cls: "bad" },
    CLOSED: { label: "Lunas", cls: "neutral" },
  };
  const item = map[status] ?? { label: status, cls: "neutral" };
  return `<span class="pill ${item.cls}">${e(item.label)}</span>`;
}

export function rowPill(status: ScheduleRowStatus | string): string {
  const map: Record<string, { label: string; cls: string }> = {
    PENDING: { label: "Terjadwal", cls: "neutral" },
    PARTIAL: { label: "Sebagian", cls: "warn" },
    PAID: { label: "Lunas", cls: "ok" },
    OVERDUE: { label: "Overdue", cls: "bad" },
    CANCELLED: { label: "Dibatalkan", cls: "muted" },
  };
  const item = map[status] ?? { label: status, cls: "neutral" };
  return `<span class="pill ${item.cls}">${e(item.label)}</span>`;
}

export function freqLabel(value: string): string {
  const map: Record<string, string> = {
    MONTHLY: "Bulanan",
    QUARTERLY: "Kuartalan",
    SEMI_ANNUAL: "Semesteran",
    ANNUAL: "Tahunan",
    BULLET: "Bullet",
  };
  return map[value] ?? value;
}

export function amortLabel(value: string): string {
  const map: Record<string, string> = {
    ANNUITY: "Anuitas",
    EFFECTIVE: "Efektif / menurun",
    FLAT: "Flat",
    BULLET: "Bullet",
  };
  return map[value] ?? value;
}

export function akadLabel(value: string): string {
  const map: Record<string, string> = {
    KONVENSIONAL: "Konvensional",
    MURABAHAH: "Murabahah",
    MUSYARAKAH: "Musyarakah",
    MUDHARABAH: "Mudharabah",
    IJARAH: "Ijarah",
  };
  return map[value] ?? value;
}

export function basisLabel(value: string): string {
  const map: Record<string, string> = { ACT_360: "ACT/360", ACT_365: "ACT/365", THIRTY_360: "30/360" };
  return map[value] ?? value;
}

export function graceLabel(mode: string, capitalize: boolean): string {
  if (mode === "FULL_MORATORIUM") return capitalize ? "Moratorium penuh + kapitalisasi" : "Moratorium penuh";
  return "Grace pokok (bunga tetap)";
}

export function eventLabel(value: string): string {
  const map: Record<string, string> = {
    REFLOAT: "Refloating",
    RESTRUCTURE: "Restrukturisasi",
    STANDSTILL: "Standstill",
    WRITE_OFF: "Write-off",
    PAYMENT: "Pembayaran",
    DRAWDOWN_CREATED: "Drawdown dibuat",
    FACILITY_CREATED: "Fasilitas dibuat",
    INTEGRATION_LIMIT: "Limit dari LOS",
    INTEGRATION_DISBURSEMENT: "Pencairan dari LOS",
  };
  return map[value] ?? value;
}

export function tenure(months: number): string {
  if (months % 12 === 0) return `${months / 12} tahun`;
  return `${months} bulan`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((x) => x[0]?.toUpperCase() ?? "")
    .join("");
}
