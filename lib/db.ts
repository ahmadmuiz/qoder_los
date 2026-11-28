import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { DB } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "los.json");

export function nowISO(): string {
  return new Date().toISOString();
}

export function addHours(hours: number, from: Date = new Date()): string {
  return new Date(from.getTime() + hours * 3600_000).toISOString();
}

export function addDays(days: number, from: Date = new Date()): string {
  return new Date(from.getTime() + days * 86_400_000).toISOString();
}

export function uid(prefix: string): string {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

export function readDB(): DB {
  const raw = fs.readFileSync(DB_PATH, "utf8");
  return JSON.parse(raw) as DB;
}

export function writeDB(db: DB): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_PATH);
}

/** Synchronous read-modify-write. Node's single thread makes this atomic per request. */
export function mutate<T>(fn: (db: DB) => T): T {
  const db = readDB();
  const result = fn(db);
  db.meta.version += 1;
  writeDB(db);
  return result;
}

export function nextSequence(db: DB, key: string, width = 4): string {
  const current = (db.sequences[key] ?? 0) + 1;
  db.sequences[key] = current;
  return String(current).padStart(width, "0");
}

export function dbExists(): boolean {
  return fs.existsSync(DB_PATH);
}
