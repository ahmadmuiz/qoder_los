"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/lib/actions";
import type { Role } from "@/lib/types";

type NavItem = { href: string; label: string; icon: IconName; badge?: number; roles?: Role[] };
type NavGroup = { label: string; items: NavItem[] };

type IconName =
  | "grid" | "funnel" | "file" | "check" | "scale" | "layers" | "send" | "plug"
  | "chart" | "book" | "users" | "shuffle" | "table" | "shield" | "bell" | "search" | "out";

function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  const paths: Record<IconName, string> = {
    grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    funnel: "M3 5h18l-7 8v6l-4 2v-8z",
    file: "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4",
    check: "M9 11l3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11",
    scale: "M12 3v18M7 21h10M5 8h14M5 8l-2 5a3 3 0 0 0 6 0zM19 8l-2 5a3 3 0 0 0 6 0z",
    layers: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5",
    send: "M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z",
    plug: "M9 2v6M15 2v6M6 8h12v4a6 6 0 0 1-12 0zM12 18v4",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    book: "M4 4h7a3 3 0 0 1 3 3v14a3 3 0 0 0-3-3H4zM20 4h-4a3 3 0 0 0-3 3v14a3 3 0 0 1 3-3h4z",
    users: "M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
    shuffle: "M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5",
    table: "M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18",
    shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
    bell: "M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
    search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
    out: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  };
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  );
}

const NAV: NavGroup[] = [
  {
    label: "Operasional",
    items: [
      { href: "/", label: "Dashboard", icon: "grid" },
      { href: "/pipeline", label: "Pipeline", icon: "funnel" },
      { href: "/applications", label: "Pengajuan Kredit", icon: "file" },
      { href: "/tasks", label: "Tugas Saya", icon: "check" },
    ],
  },
  {
    label: "Dokumentasi & Limit",
    items: [
      { href: "/legal", label: "Legal & CP", icon: "scale" },
      { href: "/limits", label: "Limit & Fasilitas", icon: "layers" },
      { href: "/disbursements", label: "Pencairan", icon: "send" },
      { href: "/interfaces", label: "Interface LMS", icon: "plug" },
    ],
  },
  {
    label: "Insight",
    items: [
      { href: "/reports", label: "Laporan", icon: "chart" },
      { href: "/knowledge", label: "Pengetahuan", icon: "book" },
    ],
  },
  {
    label: "Administrasi",
    items: [
      { href: "/admin/users", label: "Pengguna & Peran", icon: "users", roles: ["ADMIN", "AUDITOR"] },
      { href: "/admin/delegations", label: "Delegasi Wewenang", icon: "shuffle", roles: ["ADMIN", "CREDIT_HEAD", "AUDITOR"] },
      { href: "/admin/doa", label: "Matriks DoA", icon: "table" },
      { href: "/admin/templates", label: "Master Dokumen", icon: "file", roles: ["ADMIN", "AUDITOR", "LEGAL", "ANALYST"] },
      { href: "/admin/audit", label: "Audit Trail", icon: "shield", roles: ["ADMIN", "AUDITOR", "COMPLIANCE", "CREDIT_HEAD"] },
    ],
  },
];

export function Shell({
  user,
  taskCount,
  unread,
  actingFor,
  children,
}: {
  user: { id: string; name: string; role: Role; title: string; unit: string };
  taskCount: number;
  unread: number;
  actingFor: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const groups = NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.roles || i.roles.includes(user.role)),
  })).filter((g) => g.items.length > 0);

  const initials = user.name.split(" ").slice(0, 2).map((s) => s[0]).join("");

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[252px_1fr]">
      <aside className="hidden border-r border-navy-900/60 bg-navy-950 text-navy-100 lg:flex lg:flex-col">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-[13px] font-black text-navy-950">BN</div>
          <div className="leading-tight">
            <p className="text-[13px] font-semibold text-white">Bank Nusa</p>
            <p className="text-[10px] uppercase tracking-[0.14em] text-navy-400">Loan Origination</p>
          </div>
        </div>
        <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-4">
          {groups.map((g) => (
            <div key={g.label} className="mb-4">
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-navy-500">{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map((item) => {
                  const active = isActive(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] transition ${
                          active ? "bg-navy-800 font-medium text-white shadow-inner" : "text-navy-300 hover:bg-navy-900 hover:text-white"
                        }`}
                      >
                        <Icon name={item.icon} className={`h-[15px] w-[15px] ${active ? "text-brass-400" : "text-navy-500"}`} />
                        <span className="flex-1">{item.label}</span>
                        {item.href === "/tasks" && taskCount > 0 ? (
                          <span className="rounded-full bg-brass-500 px-1.5 py-0.5 text-[10px] font-bold text-navy-950">{taskCount}</span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t border-navy-900 px-4 py-3 text-[10px] leading-relaxed text-navy-500">
          <p>NusaLOS v1.0 · Origination suite</p>
          <p>Data demonstrasi — bukan data nasabah sebenarnya.</p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="flex h-14 items-center gap-3 px-4 lg:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <div className="flex h-7 w-7 items-center justify-center rounded bg-navy-900 text-[11px] font-bold text-brass-400">BN</div>
              <span className="text-[13px] font-semibold text-navy-900">NusaLOS</span>
            </div>
            <form action="/applications" className="ml-auto hidden w-full max-w-xs items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 sm:flex">
              <Icon name="search" className="h-3.5 w-3.5 text-slate-400" />
              <input name="q" placeholder="Cari kode / nasabah…" className="w-full bg-transparent text-[13px] outline-none placeholder:text-slate-400" />
            </form>
            <Link href="/notifications" className="relative ml-auto rounded-lg p-2 text-slate-500 hover:bg-slate-100 sm:ml-0" aria-label="Notifikasi">
              <Icon name="bell" className="h-[18px] w-[18px]" />
              {unread > 0 ? (
                <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">{unread}</span>
              ) : null}
            </Link>
            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-800 text-[11px] font-bold text-white">{initials}</span>
              <div className="hidden leading-tight sm:block">
                <p className="text-[12.5px] font-semibold text-slate-800">{user.name}</p>
                <p className="text-[10.5px] text-slate-500">{user.title}</p>
              </div>
              <form action={logout}>
                <button className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Keluar">
                  <Icon name="out" className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
          {actingFor.length > 0 ? (
            <div className="border-t border-amber-100 bg-amber-50 px-4 py-1.5 text-[11.5px] text-amber-800 lg:px-8">
              Bertindak sebagai pejabat pengganti untuk <strong>{actingFor.join(", ")}</strong> berdasarkan delegasi aktif.
            </div>
          ) : null}
          <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-2 py-1.5 lg:hidden">
            {groups.flatMap((g) => g.items).slice(0, 8).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-[12px] ${isActive(item.href) ? "bg-navy-800 text-white" : "text-slate-600"}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
        <footer className="border-t border-slate-200 px-4 py-4 text-[11px] text-slate-400 lg:px-8">
          NusaLOS — Loan Origination System · Corporate, SOE &amp; Municipal Lending · Lingkungan demonstrasi
        </footer>
      </div>
    </div>
  );
}
