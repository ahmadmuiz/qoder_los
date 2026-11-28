import { activeDelegationsFor } from "./auth";
import type { Application, ApprovalStep, DB, User } from "./types";

export type TaskRow = { step: ApprovalStep; app: Application; actingFor?: User };

export function myTasks(db: DB, user: User): TaskRow[] {
  const dels = activeDelegationsFor(db, user.id);
  return db.approvalSteps
    .filter((s) => s.status === "PENDING")
    .map((s) => {
      const app = db.applications.find((a) => a.id === s.applicationId);
      if (!app || app.status !== "IN_APPROVAL") return null;
      if (user.role === s.role) return { step: s, app };
      const del = dels.find((d) => {
        const delegator = db.users.find((u) => u.id === d.delegatorId);
        return delegator?.role === s.role && app.requestedAmount <= d.maxAmount;
      });
      if (!del) return null;
      const delegator = db.users.find((u) => u.id === del.delegatorId);
      return { step: s, app, actingFor: delegator };
    })
    .filter((x): x is TaskRow => x !== null)
    .sort((a, b) => new Date(a.step.dueAt).getTime() - new Date(b.step.dueAt).getTime());
}

export function slaState(step: ApprovalStep): { label: string; tone: string; days: number } {
  if (step.status !== "PENDING") return { label: "Selesai", tone: "slate", days: 0 };
  const days = Math.ceil((new Date(step.dueAt).getTime() - Date.now()) / 86_400_000);
  if (days < 0) return { label: `Lewat SLA ${Math.abs(days)} hr`, tone: "rose", days };
  if (days <= 1) return { label: `Jatuh tempo ${days === 0 ? "hari ini" : "besok"}`, tone: "amber", days };
  return { label: `${days} hari lagi`, tone: "slate", days };
}

export function portfolioSummary(db: DB, apps: Application[]) {
  const open = db.opportunities.filter((o) => !["WON", "LOST"].includes(o.stage));
  const inApproval = apps.filter((a) => a.status === "IN_APPROVAL");
  const approvedOrBeyond = apps.filter((a) => ["APPROVED", "LEGAL_BINDING", "LIMIT_ESTABLISHED", "CLOSED"].includes(a.status));
  const disbursed = db.disbursements.filter((d) => d.status === "ACKNOWLEDGED");
  return {
    pipelineValue: open.reduce((s, o) => s + o.expectedAmount, 0),
    pipelineCount: open.length,
    inApprovalValue: inApproval.reduce((s, a) => s + a.requestedAmount, 0),
    inApprovalCount: inApproval.length,
    approvedValue: approvedOrBeyond.reduce((s, a) => s + a.requestedAmount, 0),
    approvedCount: approvedOrBeyond.length,
    disbursedValue: disbursed.reduce((s, d) => s + d.amount, 0),
    disbursedCount: disbursed.length,
  };
}

/** Deterministic pseudo-"days in stage" used for cycle-time reporting in the demo dataset. */
export function stageAgeDays(app: Application): number {
  return Math.max(0, Math.round((Date.now() - new Date(app.updatedAt).getTime()) / 86_400_000));
}
