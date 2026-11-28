import { businessToday } from "../engine/date";
import { e, fmtDate } from "./format";

export interface Flash {
  kind: "ok" | "err";
  message: string;
}

const LOS_URL = process.env.LOS_PUBLIC_URL || "http://127.0.0.1:4310";

function icon(name: string): string {
  const paths: Record<string, string> = {
    dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    building: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16"/><path d="M16 9h2a2 2 0 0 1 2 2v10"/><path d="M8 7h4M8 11h4M8 15h4M8 19h4"/><path d="M2 21h20"/>',
    layers: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
    chart: '<path d="M3 3v18h18"/><path d="m7 16 4-6 4 3 5-8"/>',
    code: '<path d="m8 9-4 3 4 3M16 9l4 3-4 3M14 5l-4 14"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>',
  };
  return `<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.dashboard}</svg>`;
}

interface LayoutOptions {
  title: string;
  subtitle?: string;
  active: string;
  body: string;
  actions?: string;
  flash?: Flash;
}

function isActive(active: string, href: string): boolean {
  if (href === "/") return active === "/";
  return active === href || active.startsWith(`${href}/`);
}

export function layout(opts: LayoutOptions): string {
  const nav = [
    {
      group: "Workspace",
      items: [
        { href: "/", label: "Dashboard", icon: "dashboard" },
        { href: "/facilities", label: "Fasilitas", icon: "building" },
        { href: "/drawdowns", label: "Tranche", icon: "layers" },
        { href: "/reports#due", label: "Jatuh tempo", icon: "calendar" },
      ],
    },
    {
      group: "Analytics",
      items: [
        { href: "/reports", label: "Laporan", icon: "chart" },
        { href: "/api-docs", label: "Kontrak API", icon: "code" },
      ],
    },
  ];
  const navHtml = nav
    .map(
      (section) => `<div class="nav-group">
        <div class="nav-label">${e(section.group)}</div>
        ${section.items
          .map(
            (item) => `<a class="nav-link ${isActive(opts.active, item.href.split("#")[0]) ? "active" : ""}" href="${e(item.href)}">
              ${icon(item.icon)}<span>${e(item.label)}</span>
            </a>`,
          )
          .join("")}
      </div>`,
    )
    .join("");
  const flash = opts.flash
    ? `<div class="flash ${opts.flash.kind}" role="status"><span class="flash-dot"></span>${e(opts.flash.message)}<a class="flash-close" href="${e(opts.active)}" aria-label="Tutup">×</a></div>`
    : "";
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${e(opts.title)} · LMS Nusantara</title>
  <meta name="description" content="LMS Nusantara — corporate lending schedule, tranche, lifecycle, and portfolio reporting." />
  <link rel="stylesheet" href="/assets/app.css" />
</head>
<body>
  <div class="app-shell">
    <aside class="sidebar">
      <a class="brand" href="/">
        <span class="brand-mark">LN</span>
        <span class="brand-copy"><strong>LMS Nusantara</strong><small>Corporate Lending Engine</small></span>
      </a>
      <nav class="nav" aria-label="Navigasi utama">${navHtml}</nav>
      <div class="sidebar-foot">
        <div class="status-line"><span class="status-dot"></span><span>Service online</span></div>
        <div class="sidebar-meta">v1.0 · data demo · Asia/Jakarta</div>
      </div>
    </aside>
    <div class="main-shell">
      <header class="topbar">
        <div class="crumb"><span>Nusantara Finance</span><span class="crumb-sep">/</span><strong>${e(opts.title)}</strong></div>
        <div class="topbar-right">
          <span class="env-pill">DEMO</span>
          <span class="today">${e(fmtDate(businessToday()))}</span>
          <a class="ghost-link" href="${e(LOS_URL)}" target="_blank" rel="noreferrer">Buka LOS</a>
          <a class="ghost-link" href="/api/v1/health" target="_blank" rel="noreferrer">API v1</a>
        </div>
      </header>
      <main class="content">
        <div class="page-head">
          <div>
            <div class="eyebrow">Corporate lending workspace</div>
            <h1>${e(opts.title)}</h1>
            ${opts.subtitle ? `<p class="subtitle">${opts.subtitle}</p>` : ""}
          </div>
          ${opts.actions ? `<div class="page-actions">${opts.actions}</div>` : ""}
        </div>
        ${flash}
        ${opts.body}
        <footer class="foot">
          <span>LMS Nusantara · sumber kebenaran schedule dan outstanding</span>
          <span>Schedule engine v1.0 · tidak untuk produksi tanpa kontrol akses</span>
        </footer>
      </main>
    </div>
  </div>
  <script src="/assets/app.js" defer></script>
</body>
</html>`;
}
