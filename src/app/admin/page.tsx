import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth";
import { ESTADO_SOLICITUD, millones, ROLES } from "@/lib/format";
import { SELECT_ACTIVIDAD, Timeline, aItems } from "@/components/Timeline";
import { ActionForm } from "@/components/ActionForm";
import { recalcularScores } from "./actions";
import type { EstadoSolicitud, FilaRanking } from "@/lib/types";

export default function AdminPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Resumen general</h1>
          <p className="text-stone-500">Toda la plataforma de un vistazo: usuarios, solicitudes y actividad.</p>
        </div>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-stone-200/60" />}>
        <Resumen />
      </Suspense>
    </div>
  );
}

async function Resumen() {
  await requireSuperadmin();
  const supabase = await createClient();
  const [{ data: usuarios }, { data: ranking }, { data: act }, { count: nEmp }, { count: nFondos }, { count: nVerif }] =
    await Promise.all([
      supabase.rpc("admin_usuarios"),
      supabase.from("ranking").select("*"),
      supabase.from("actividad").select(SELECT_ACTIVIDAD).order("created_at", { ascending: false }).limit(12),
      supabase.from("emprendedores").select("*", { count: "exact", head: true }),
      supabase.from("origen_fondos").select("*", { count: "exact", head: true }),
      supabase.from("origen_fondos").select("*", { count: "exact", head: true }).eq("estado_verificacion", "verificado"),
    ]);

  const us = (usuarios ?? []) as { rol: string; bloqueado: boolean }[];
  const filas = (ranking ?? []) as FilaRanking[];
  const porRol = (r: string) => us.filter((u) => u.rol === r).length;
  const estados: EstadoSolicitud[] = ["pendiente", "en_revision", "info_requerida", "aprobada", "rechazada"];
  const cats = ["A", "B", "C", "D"] as const;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi titulo="Usuarios" valor={String(us.length)} detalle={`${us.filter((u) => u.bloqueado).length} bloqueados`} href="/admin/usuarios" />
        <Kpi titulo="Emprendedores" valor={String(nEmp ?? 0)} detalle={`${filas.length} solicitudes`} href="/admin/emprendedores" />
        <Kpi titulo="Monto solicitado" valor={millones(filas.reduce((a, r) => a + Number(r.monto), 0))} detalle="total plataforma" />
        <Kpi titulo="Fondos verificados" valor={`${nVerif ?? 0}/${nFondos ?? 0}`} detalle="fuentes de fondos con sello" />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold text-stone-900">Usuarios por rol</h2>
          <ul className="mt-4 space-y-2">
            {(["superadmin", "banco", "emprendedor"] as const).map((r) => (
              <li key={r} className="flex items-center justify-between text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ROLES[r].className}`}>{ROLES[r].label}</span>
                <span className="tabular-nums tabular-nums">{porRol(r)}</span>
              </li>
            ))}
          </ul>
          <h2 className="mt-6 font-semibold text-stone-900">Solicitudes por estado</h2>
          <ul className="mt-3 space-y-2">
            {estados.map((e) => (
              <li key={e} className="flex items-center justify-between text-sm">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ESTADO_SOLICITUD[e].className}`}>{ESTADO_SOLICITUD[e].label}</span>
                <span className="tabular-nums tabular-nums">{filas.filter((f) => f.estado === e).length}</span>
              </li>
            ))}
          </ul>
          <h2 className="mt-6 font-semibold text-stone-900">Categorías</h2>
          <div className="mt-3 flex gap-2">
            {cats.map((c) => (
              <div key={c} className="flex-1 rounded-lg bg-stone-50 p-2 text-center">
                <p className="text-xs text-stone-500">{c}</p>
                <p className="tabular-nums font-semibold">{filas.filter((f) => f.categoria === c).length}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 border-t border-stone-100 pt-4">
            <p className="mb-2 text-xs text-stone-500">Si cambiaste datos a mano en la base, recalculá todos los scores:</p>
            <ActionForm action={recalcularScores} boton="Recalcular scores" className="flex flex-wrap items-center gap-2" />
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-stone-900">Actividad reciente</h2>
            <Link href="/banco/historial" className="text-sm text-campo-700 hover:underline">Ver todo →</Link>
          </div>
          <Timeline items={aItems(act)} />
        </section>
      </div>
    </div>
  );
}

function Kpi({ titulo, valor, detalle, href }: { titulo: string; valor: string; detalle: string; href?: string }) {
  const body = (
    <>
      <p className="text-sm text-stone-500">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{valor}</p>
      <p className="text-xs text-stone-400">{detalle}</p>
    </>
  );
  return href ? (
    <Link href={href} className="rounded-xl border border-stone-200 bg-white p-4 hover:border-campo-500">{body}</Link>
  ) : (
    <div className="rounded-xl border border-stone-200 bg-white p-4">{body}</div>
  );
}
