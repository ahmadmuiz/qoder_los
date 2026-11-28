import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brass-600">404 · Tidak ditemukan</p>
      <h1 className="mt-2 text-xl font-semibold text-navy-950">Halaman atau data tidak tersedia</h1>
      <p className="mt-2 text-sm text-slate-500">
        Pengajuan mungkin berada di luar cakupan peran Anda, atau tautan sudah tidak berlaku.
      </p>
      <Link href="/" className="btn-primary mt-5">Kembali ke dashboard</Link>
    </div>
  );
}
