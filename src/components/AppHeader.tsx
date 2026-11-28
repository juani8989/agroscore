import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { NavTabs } from "@/components/NavTabs";
import { getPerfil } from "@/lib/auth";
import { ROLES } from "@/lib/format";
import { cerrarSesion } from "@/app/banco/actions";

export function AppHeader({
  inicio,
  etiqueta,
  tabs,
}: {
  inicio: string;
  etiqueta: string;
  tabs: { href: string; label: string; exacto?: boolean }[];
}) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-3">
        <div className="flex items-center gap-4">
          <Logo href={inicio} />
          <span className="rounded-md bg-campo-50 px-2 py-0.5 text-xs font-medium text-campo-700">{etiqueta}</span>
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
        <div className="flex gap-1">
          <Link href="/admin" className="rounded-md px-2 py-1 text-violet-700 hover:bg-violet-50">Admin</Link>
          <Link href="/banco" className="rounded-md px-2 py-1 text-sky-700 hover:bg-sky-50">Vista banco</Link>
        </div>
      )}
      <span className="text-stone-600">
        {perfil.nombre ?? "Usuario"}
        {perfil.entidad && <span className="text-stone-400"> · {perfil.entidad}</span>}
      </span>
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${rol.className}`}>{rol.label}</span>
      <form action={cerrarSesion}>
        <button className="rounded-md border border-stone-300 px-3 py-1.5 text-stone-700 hover:bg-stone-50">Salir</button>
      </form>
    </div>
  );
}
