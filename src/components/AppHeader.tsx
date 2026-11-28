import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { NavTabs } from "@/components/NavTabs";
import { getPerfil } from "@/lib/auth";
import { ROLES } from "@/lib/format";
import { cerrarSesion } from "@/app/banco/actions";
import { LogOut, ShieldCheck } from "lucide-react";

const TONOS = {
  verde: "bg-campo-50 text-campo-700",
  azul: "bg-sky-50 text-sky-800",
  violeta: "bg-violet-50 text-violet-800",
} as const;

export function AppHeader({
  inicio,
  etiqueta,
  tabs,
  tono = "verde",
}: {
  inicio: string;
  etiqueta: string;
  tono?: keyof typeof TONOS;
  tabs: { href: string; label: string; exacto?: boolean }[];
}) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex items-center gap-4">
          <Logo href={inicio} />
          <span className={`whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold ${TONOS[tono]}`}>{etiqueta}</span>
          <Suspense
            fallback={
              <nav className="flex gap-1">
                {tabs.map((t) => (
                  <Link key={t.href} href={t.href} className="rounded-md px-3 py-1.5 text-sm font-medium text-stone-600">
                    {t.label}
                  </Link>
                ))}
              </nav>
            }
          >
            <NavTabs tabs={tabs} />
          </Suspense>
        </div>
        <Suspense fallback={<span className="h-5 w-32 animate-pulse rounded bg-stone-100" />}>
          <Usuario />
        </Suspense>
      </div>
    </header>
  );
}

async function Usuario() {
  const perfil = await getPerfil();
  if (!perfil) return null;
  const rol = ROLES[perfil.rol];
  return (
    <div className="flex items-center gap-3 text-sm">
      {perfil.rol === "superadmin" && (
        <div className="flex rounded-lg bg-stone-100 p-0.5 text-xs font-medium">
          <Link href="/admin" className="flex items-center gap-1 rounded-md px-2.5 py-1 text-violet-800 hover:bg-white">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Admin
          </Link>
          <Link href="/banco" className="rounded-md px-2.5 py-1 text-sky-800 hover:bg-white">Vista inversor</Link>
        </div>
      )}
      <span className="text-stone-600">
        {perfil.nombre ?? "Usuario"}
        {perfil.entidad && <span className="text-stone-400"> · {perfil.entidad}</span>}
      </span>
      {perfil.rol !== "superadmin" && (
        <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${rol.className}`}>{rol.label}</span>
      )}
      <form action={cerrarSesion}>
        <button className="flex items-center gap-1.5 rounded-md border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-50">
          <LogOut className="h-4 w-4" aria-hidden /> Salir
        </button>
      </form>
    </div>
  );
}
