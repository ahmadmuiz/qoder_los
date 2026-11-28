import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { getCurrentUser, activeDelegationsFor } from "@/lib/auth";
import { readDB } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const db = readDB();

  const myPendingSteps = db.approvalSteps.filter(
    (s) => s.status === "PENDING" && db.applications.find((a) => a.id === s.applicationId)?.status === "IN_APPROVAL",
  );
  const dels = activeDelegationsFor(db, user.id);
  const delegatorRoles = new Set(dels.map((d) => db.users.find((u) => u.id === d.delegatorId)?.role));
  const taskCount =
    myPendingSteps.filter((s) => s.role === user.role || delegatorRoles.has(s.role)).length;
  const unread = db.notifications.filter((n) => n.userId === user.id && !n.read).length;
  const actingFor = dels
    .map((d) => db.users.find((u) => u.id === d.delegatorId))
    .filter((u): u is NonNullable<typeof u> => Boolean(u) && u!.role !== user.role)
    .map((u) => u.name);

  return (
    <Shell
      user={{ id: user.id, name: user.name, role: user.role, title: user.title, unit: user.unit }}
      taskCount={taskCount}
      unread={unread}
      actingFor={actingFor}
    >
      {children}
    </Shell>
  );
}
