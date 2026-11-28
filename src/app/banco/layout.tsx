import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { getPerfil } from "@/lib/auth";
import { cerrarSesion } from "./actions";

export default function BancoLayout({ children }: LayoutProps<"/banco">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-4">
            <Logo href="/banco" />
            <span className="rounded-md bg-campo-50 px-2 py-0.5 text-xs font-medium text-campo-700">
              Panel banco
            </span>
          </div>
          <Suspense fallback={<span className="h-5 w-32 animate-pulse rounded bg-stone-100" />}>
            <Usuario />
          </Suspense>
        </div>
      </header>
      <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</div>
    </div>
  );
}

async function Usuario() {
  const perfil = await getPerfil();
  if (!perfil) return null;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="text-stone-600">
        {perfil.nombre ?? "Analista"}
        {perfil.entidad && <span className="text-stone-400"> · {perfil.entidad}</span>}
      </span>
      <form action={cerrarSesion}>
        <button className="rounded-md border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-50">
          Salir
        </button>
      </form>
    </div>
  );
}
