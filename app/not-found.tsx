import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f5f7fc] px-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#7c5cfc]">
          404
        </p>
        <h1 className="mt-2 text-xl font-extrabold text-[#0b1226]">
          Page not found
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          This route does not exist in NekoCurX Studio.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0b1226] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1677ff]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Studio
        </Link>
      </div>
    </div>
  );
}
