import type { DayCountBasis, InterestFrequency, PrincipalFrequency } from "../types";

const DAY_MS = 86_400_000;

export function parseISO(date: string): Date {
  const raw = String(date || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`Tanggal tidak valid: ${date}`);
  const d = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) throw new Error(`Tanggal tidak valid: ${date}`);
  return d;
}

export function toISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return toISO(new Date(parseISO(date).getTime() + days * DAY_MS));
}

export function addMonths(date: string, months: number, anchorDay?: number): string {
  const d = parseISO(date);
  const anchor = anchorDay ?? d.getUTCDate();
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + months;
  const year = Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const dim = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return toISO(new Date(Date.UTC(year, month, Math.min(anchor, dim))));
}

export function daysBetween(start: string, end: string): number {
  return Math.round((parseISO(end).getTime() - parseISO(start).getTime()) / DAY_MS);
}

export function dayCount(start: string, end: string, basis: DayCountBasis): number {
  if (basis === "THIRTY_360") {
    const a = parseISO(start);
    const b = parseISO(end);
    let d1 = Math.min(a.getUTCDate(), 30);
    let d2 = b.getUTCDate();
    if (d2 === 31 && d1 === 30) d2 = 30;
    return 360 * (b.getUTCFullYear() - a.getUTCFullYear()) + 30 * (b.getUTCMonth() - a.getUTCMonth()) + (d2 - d1);
  }
  return daysBetween(start, end);
}

export function isBefore(a: string, b: string): boolean {
  return a < b;
}

export function isAfter(a: string, b: string): boolean {
  return a > b;
}

export function isOnOrAfter(a: string, b: string): boolean {
  return a >= b;
}

export function maxDate(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

export function frequencyMonths(freq: InterestFrequency | PrincipalFrequency): number {
  switch (freq) {
    case "MONTHLY":
      return 1;
    case "QUARTERLY":
      return 3;
    case "SEMI_ANNUAL":
      return 6;
    case "ANNUAL":
      return 12;
    case "BULLET":
      return 0;
  }
}

export function periodsPerYear(freq: InterestFrequency): number {
  return 12 / frequencyMonths(freq);
}

export function businessToday(): string {
  const override = process.env.LMS_TODAY;
  if (override) return override.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parts;
}

export function monthKey(date: string): string {
  return date.slice(0, 7);
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  const month = new Intl.DateTimeFormat("id-ID", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 1)));
  return `${month} ${y}`;
}

export function startOfMonth(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function endOfMonth(date: string): string {
  const d = parseISO(date);
  return toISO(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}
