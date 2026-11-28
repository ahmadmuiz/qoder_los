# 01 — Arsitektur dan Pola Implementasi

## Ringkasan runtime

Aplikasi adalah monolit Next.js 15 (App Router, React 19, TypeScript strict). Semua halaman berada di balik autentikasi cookie, kecuali `/login`. Tidak ada API route publik; interaksi tulis memakai Server Actions yang dipanggil langsung dari `<form action={...}>`.

LMS adalah **microservice terpisah** di `lms/`: Node HTTP server tanpa framework, UI server-rendered, store JSON sendiri, dan REST API v1 pada port 4311. LOS tidak mengimpor kode LMS; komunikasi hanya melalui HTTP dari `processOutbox` saat `LMS_API_URL` diset.

```
Request
  → middleware.ts            cek cookie los_uid, redirect /login?next=
  → app/(console)/layout.tsx  getCurrentUser(), redirect bila tidak ada; hitung badge tugas/notifikasi
  → page.tsx (Server Component) readDB() + queries murni → HTML
  → form submit → Server Action (lib/actions.ts)
        requireUser() → guard(roles) → mutate(db => …)
        audit() + notify() + revalidatePath("/", "layout")
        flash(returnTo, pesan, kind)  // selalu throw redirect
```

## Lapisan kode

| Lapisan | Berkas | Tanggung jawab |
|---------|--------|----------------|
| Sesi & peran | `lib/auth.ts` | `getCurrentUser`, `requireUser`, `actingFor`, `visibleApplications` |
| Domain murni | `lib/workflow.ts` | rasio, rating, ringkasan dokumen, matriks DoA, gate submit, kelengkapan profil SLIK (`profileCompleteness`) |
| Label & format | `lib/labels.ts` | label Indonesia, uang, tanggal, SLA |
| Query baca | `lib/queries.ts` | `myTasks`, `slaState`, `portfolioSummary`, `stageAgeDays` |
| Mutasi | `lib/actions.ts` | seluruh Server Action + helper `guard`, `audit`, `notify`, `flash` |
| Persistensi | `lib/db.ts` | baca/tulis atomik, `mutate`, sequence |
| Tipe | `lib/types.ts` | agregat `DB` dan seluruh entitas |
| UI | `components/ui.tsx`, `components/shell.tsx`, `app/**` | tampilan dan form |

Aturan dependensi: `actions.ts` boleh mengimpor semua lapisan; `workflow.ts` tidak boleh mengimpor store atau React; komponen tidak boleh mengimpor `db.ts` untuk menulis.

## Pola Server Action

Setiap aksi mengikuti urutan yang sama:

```ts
export async function someAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id"));
  const returnTo = String(formData.get("returnTo") || "/fallback");
  try {
    guard(user, ["OPS", "ADMIN"]);          // otorisasi peran
    mutate((db) => {                         // read-modify-write + version++
      // validasi domain, ubah entitas, audit(), notify()
    });
  } catch (e) {
    flash(returnTo, (e as Error).message, "err");
  }
  revalidatePath("/", "layout");
  flash(returnTo, "Pesan sukses.");
}
```

`flash()` menulis `?ok=`/`?err=` lalu melempar redirect — sehingga perilaku sukses tidak pernah tercapai bila terjadi error. Tipe kembaliannya `never`, membuat TypeScript memahami alur.

## Persistensi

- `readDB()` membaca `data/los.json` dan menyusun agregat bertipe.
- `writeDB()` menulis ke berkas sementara di direktori yang sama lalu `rename` (atomik pada filesystem yang sama).
- `mutate(fn)` menjalankan read → fn → write dan menaikkan `db.meta.version`.
- Node menjalankan callback secara sinkron pada satu event loop; tidak ada dua mutasi bersamaan di proses yang sama. Ini **tidak** berlaku lintas proses/instance — lihat TRD §9 dan §13.
- `nextSequence(db, "OPP" | "APP" | "DIS", width)` menghasilkan nomor prospek, pengajuan, dan pencairan; sequence disimpan agar nomor tidak berulang setelah restart. Limit memakai id acak `lim_…`, bukan sequence.

## Pola UI

- Server Component mengambil data dan merender; komponen klien hanya untuk interaksi (sidebar mobile, menu).
- Komponen dasar di `components/ui.tsx`: `Badge`, `StatusBadge`, `Card`, `Stat`, `KeyValue`, `Tabs`, `Flash`, `Empty`, `Actor`.
- Form selalu menyertakan `returnTo` agar pengguna kembali ke konteks yang sama setelah aksi.
- Tombol aksi hanya dirender bila pengguna berwenang, tetapi server tetap memeriksa ulang. Jangan pernah mengandalkan penyembunyian tombol sebagai kontrol.

## Konfigurasi

| Berkas | Isi penting |
|--------|-------------|
| `package.json` | port dev/start 4310; seed via `tsx`; typecheck |
| `next.config.mjs` | `experimental.serverActions.bodySizeLimit: "4mb"` |
| `middleware.ts` | proteksi rute; pengecualian `/login` |
| `tsconfig.json` | strict; alias `@/*` |

## Ekstensi yang wajar

- **Fitur baru**: tambahkan tipe di `types.ts`, fungsi murni di `workflow.ts`, aksi di `actions.ts`, tampilan di rute terkait, audit + notifikasi.
- **Master nasabah**: halaman `/borrowers/[id]` memakai aksi profil yang sama dengan tab Profil Debitur; keduanya menerima `borrowerId` atau `applicationId` dan memilih otorisasi `canEditBorrower` vs `canEditProfile`.
- **Aturan DoA baru**: cukup data di `DoaRule`; mesin di `resolveApprovalMatrix` sudah generik. Uji melalui simulator `/admin/doa`.
- **Integrasi baru**: ikuti pola outbox; jangan memanggil API eksternal di dalam aksi pengguna.
- **Ganti basis data**: implementasikan ulang `db.ts` (interface `readDB/mutate/nextSequence`) tanpa mengubah aksi.

## Batasan yang disengaja

- Sesi tidak ditandatangani dan tidak memiliki kata sandi (demo).
- Lampiran dokumen hanya metadata + nama berkas, bukan penyimpanan objek.
- ACK LMS disimulasikan bila `LMS_API_URL` kosong; saat diset, LOS memanggil API LMS nyata (HTTP, idempotent, timeout 15 detik).
- Tidak ada pagination; dataset demo kecil.
