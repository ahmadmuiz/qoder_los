import { readDB } from "@/lib/db";
import { loginAs } from "@/lib/actions";
import { ROLE_LABEL, SEGMENT_LABEL } from "@/lib/labels";
import { Badge } from "@/components/ui";
import type { Role } from "@/lib/types";

export const dynamic = "force-dynamic";

const GROUPS: Array<{ label: string; roles: Role[] }> = [
  { label: "Relationship & Analis", roles: ["RM", "ANALYST"] },
  { label: "Persetujuan & Risiko", roles: ["CREDIT_HEAD", "COMMITTEE", "COMPLIANCE"] },
  { label: "Legal, Operasional & Kontrol", roles: ["LEGAL", "OPS", "ADMIN", "AUDITOR"] },
];

export default async function LoginPage() {
  const db = readDB();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy-950 px-12 py-10 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-navy-800/60 blur-2xl" />
        <div className="absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-brass-500/10 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brass-500 text-sm font-black text-navy-950">BN</div>
            <div>
              <p className="text-sm font-semibold">Bank Nusa</p>
              <p className="text-[10px] uppercase tracking-[0.16em] text-navy-400">Corporate Banking</p>
            </div>
          </div>
        </div>
        <div className="relative max-w-lg">
          <p className="mb-3 inline-flex rounded-full border border-navy-700 bg-navy-900/60 px-3 py-1 text-[11px] text-brass-400">
            Loan Origination System · v1.0
          </p>
          <h1 className="text-[34px] font-semibold leading-[1.15] tracking-tight">
            Dari pipeline sampai pencairan,<br /> dalam satu jejak administrasi.
          </h1>
          <p className="mt-4 text-[13.5px] leading-relaxed text-navy-300">
            NusaLOS mencatat seluruh aktivitas corporate lending — evaluasi kredit, kelengkapan dokumen,
            jalur persetujuan berjenjang, pengikatan legal, pembentukan limit, hingga instruksi pencairan
            yang dijembatani ke Loan Management System melalui API.
          </p>
          <ul className="mt-6 space-y-2.5 text-[12.5px] text-navy-200">
            {[
              "Matriks kewenangan (DoA) berjenjang dengan delegasi pejabat",
              "Checklist dokumen per segmen: korporasi, BUMN, pemerintah daerah",
              "SLA, eskalasi, notifikasi, dan audit trail yang tidak dapat diubah",
              "Limit & pencairan dengan kontrol maker–checker",
            ].map((t) => (
              <li key={t} className="flex gap-2.5">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-brass-500" />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-[10.5px] leading-relaxed text-navy-500">
          Lingkungan demonstrasi. Seluruh data nasabah bersifat fiktif dan hanya untuk keperluan presentasi.
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-lg">
          <div className="mb-6 lg:hidden">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded bg-navy-950 text-[11px] font-bold text-brass-400">BN</div>
              <span className="text-sm font-semibold text-navy-950">NusaLOS</span>
            </div>
          </div>
          <h2 className="text-lg font-semibold text-navy-950">Masuk ke konsol origination</h2>
          <p className="mt-1 text-[13px] text-slate-500">
            Lingkungan demo menggunakan <em>mock single sign-on</em>. Pilih salah satu identitas untuk melihat
            pengalaman sesuai peran.
          </p>
          <div className="mt-5 space-y-5">
            {GROUPS.map((g) => (
              <div key={g.label}>
                <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-400">{g.label}</p>
                <div className="space-y-1.5">
                  {db.users
                    .filter((u) => g.roles.includes(u.role))
                    .sort((a, b) => g.roles.indexOf(a.role) - g.roles.indexOf(b.role))
                    .map((u) => (
                      <form key={u.id} action={loginAs}>
                        <input type="hidden" name="userId" value={u.id} />
                        <button
                          type="submit"
                          className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-sm transition hover:border-navy-300 hover:shadow"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-50 text-[11px] font-bold text-navy-700">
                            {u.name.split(" ").slice(0, 2).map((s) => s[0]).join("")}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold text-slate-800">{u.name}</span>
                            <span className="block truncate text-[11.5px] text-slate-500">
                              {u.title} · {u.unit}
                            </span>
                          </span>
                          <Badge tone="navy">{ROLE_LABEL[u.role]}</Badge>
                          <span className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-navy-600">→</span>
                        </button>
                      </form>
                    ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-[11px] leading-relaxed text-slate-400">
            Segmen yang dilayani: {Object.values(SEGMENT_LABEL).join(" · ")}. Tidak ada kata sandi pada lingkungan demo.
          </p>
        </div>
      </section>
    </div>
  );
}
