import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { DB } from "./types";

const DEFAULT_FILE = fileURLToPath(new URL("../data/lms.json", import.meta.url));
const DATA_FILE = process.env.LMS_DATA_FILE ? path.resolve(process.env.LMS_DATA_FILE) : DEFAULT_FILE;

export function nowISO(): string {
  return new Date().toISOString();
}

export function emptyDB(): DB {
  const now = nowISO();
  return {
    meta: { version: 0, createdAt: now, updatedAt: now },
    sequences: {},
    facilities: [],
    drawdowns: [],
    idempotency: [],
  };
}

export function dataFile(): string {
  return DATA_FILE;
}

export function readDB(): DB {
  if (!fs.existsSync(DATA_FILE)) {
    const db = emptyDB();
    writeDB(db);
    return db;
  }
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  try {
    const db = JSON.parse(raw) as DB;
    db.facilities ??= [];
    db.drawdowns ??= [];
    db.idempotency ??= [];
    db.sequences ??= {};
    db.meta ??= { version: 0, createdAt: nowISO(), updatedAt: nowISO() };
    return db;
  } catch (error) {
    throw new Error(`Store LMS rusak: ${(error as Error).message}`);
  }
}

export function writeDB(db: DB): void {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DATA_FILE);
}

export function mutate<T>(fn: (db: DB) => T): T {
  const db = readDB();
  const result = fn(db);
  db.meta.version += 1;
  db.meta.updatedAt = nowISO();
  writeDB(db);
  return result;
}

export function resetDB(): void {
  const db = emptyDB();
  db.meta.version = 1;
  writeDB(db);
}

export function nextSequence(db: DB, key: string, width = 4): string {
  const current = (db.sequences[key] ?? 0) + 1;
  db.sequences[key] = current;
  return String(current).padStart(width, "0");
}

export function nextFacilityId(db: DB): string {
  return `FAC-${new Date().getUTCFullYear()}-${nextSequence(db, "facility")}`;
}

export function nextDrawdownId(db: DB): string {
  return `DD-${new Date().getUTCFullYear()}-${nextSequence(db, "drawdown")}`;
}

export function nextReference(db: DB, sequenceKey: string): string {
  return `DD-${new Date().getUTCFullYear()}-${nextSequence(db, sequenceKey)}`;
}

export function findFacility(db: DB, id: string) {
  return db.facilities.find((f) => f.id === id || f.externalRef === id);
}

export function findDrawdown(db: DB, id: string) {
  return db.drawdowns.find((d) => d.id === id || d.externalRef === id || d.reference === id);
}
