import { cookies } from "next/headers";
import { readDB } from "./db";
import type { Application, DB, Delegation, Role, User } from "./types";

export const SESSION_COOKIE = "los_uid";

export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const id = store.get(SESSION_COOKIE)?.value;
  if (!id) return null;
  const db = readDB();
  return db.users.find((u) => u.id === id && u.active) ?? null;
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not authenticated");
  return user;
}

export function activeDelegationsFor(db: DB, delegateId: string): Delegation[] {
  const now = Date.now();
  return db.delegations.filter(
    (d) => d.delegateId === delegateId && d.active && new Date(d.from).getTime() <= now && new Date(d.to).getTime() >= now,
  );
}

/** The delegator a user is currently acting for, if any, for a given role and amount. */
export function actingFor(db: DB, user: User, role: Role, amount: number): User | undefined {
  if (user.role === role) return undefined;
  const dels = activeDelegationsFor(db, user.id).filter(
    (d) => (d.scope === "ALL" || d.scope === "APPROVAL" || d.scope === "LIMIT") && amount <= d.maxAmount,
  );
  for (const d of dels) {
    const delegator = db.users.find((u) => u.id === d.delegatorId);
    if (delegator && delegator.role === role) return delegator;
  }
  return undefined;
}

export function canSeeApplication(db: DB, user: User, app: Application): boolean {
  if (["ADMIN", "AUDITOR", "CREDIT_HEAD", "COMMITTEE", "ANALYST", "LEGAL", "OPS", "COMPLIANCE"].includes(user.role)) return true;
  return app.ownerId === user.id;
}

export function visibleApplications(db: DB, user: User): Application[] {
  return db.applications.filter((a) => canSeeApplication(db, user, a));
}

export const ADMIN_ROLES: Role[] = ["ADMIN"];
