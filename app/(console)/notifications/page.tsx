import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { readDB } from "@/lib/db";
import { markAllNotifications, markNotification } from "@/lib/actions";
import { relativeTime } from "@/lib/labels";
import { Badge, Card, CardHeader, Empty, PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = (await getCurrentUser())!;
  const db = readDB();
  const list = db.notifications.filter((n) => n.userId === user.id).sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const unread = list.filter((n) => !n.read).length;

  return (
    <>
      <PageHeader title="Notifikasi" subtitle={`${unread} belum dibaca dari ${list.length} notifikasi`}>
        <form action={markAllNotifications}>
          <input type="hidden" name="returnTo" value="/notifications" />
          <button className="btn-secondary">Tandai semua dibaca</button>
        </form>
      </PageHeader>

      <Card>
        <CardHeader title="Kotak masuk" subtitle="Tugas, dokumen, SLA, dan pesan sistem" />
        {list.length === 0 ? <Empty title="Tidak ada notifikasi" /> : (
          <ul className="divide-y divide-slate-100">
            {list.map((n) => (
              <li key={n.id} className={`px-5 py-4 ${n.read ? "" : "bg-navy-50/40"}`}>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={n.kind === "SLA" ? "rose" : n.kind === "TASK" ? "violet" : n.kind === "DOCUMENT" ? "amber" : "navy"}>{n.kind}</Badge>
                  <p className="text-[13px] font-semibold text-navy-900">{n.title}</p>
                  {!n.read ? <span className="h-1.5 w-1.5 rounded-full bg-navy-600" /> : null}
                  <span className="ml-auto text-[11px] text-slate-400">{relativeTime(n.at)}</span>
                </div>
                <p className="mt-1 text-[12px] text-slate-600">{n.body}</p>
                <div className="mt-2 flex items-center gap-2">
                  {n.link ? <Link href={n.link} className="btn-secondary btn-sm">Buka</Link> : null}
                  {!n.read ? (
                    <form action={markNotification}>
                      <input type="hidden" name="id" value={n.id} />
                      <input type="hidden" name="returnTo" value="/notifications" />
                      <button className="btn-ghost btn-sm">Tandai dibaca</button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
