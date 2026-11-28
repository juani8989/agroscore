import { Suspense } from "react";
import { Check, UserRound, X } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth";
import { ACTIVIDADES, barraColor, pesos } from "@/lib/format";
import { CategoriaBadge, EstadoBadge } from "@/components/Badges";
import { ActionForm } from "@/components/ActionForm";
import { eliminarEmprendedor } from "../actions";

export default function EmprendedoresAdminPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Emprendedores y productores</h1>
        <p className="text-stone-500">Qué tiene cargado cada uno, qué le falta y a qué usuario está vinculado.</p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-stone-200/60" />}>
        <Lista />
      </Suspense>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function Lista() {
  await requireSuperadmin();
  const supabase = await createClient();
  const [{ data }, { data: usuarios }] = await Promise.all([
    supabase
      .from("emprendedores")
      .select("*, antecedentes(id), proyectos(*, origen_fondos(estado_verificacion, monto), solicitudes(id, monto, estado, plan_uso_fondos(monto), scores(total, categoria)))")
      .order("nombre"),
    supabase.rpc("admin_usuarios"),
  ]);
  const emailDe = new Map(((usuarios ?? []) as any[]).map((u) => [u.id, u.email]));

  return (
    <div className="space-y-3">
      {(data ?? []).map((e: any) => {
        const pro = e.proyectos?.[0];
        const sol = pro?.solicitudes?.[0];
        const score = Array.isArray(sol?.scores) ? sol?.scores[0] : sol?.scores;
        const fondos: any[] = pro?.origen_fondos ?? [];
        const plan = (sol?.plan_uso_fondos ?? []).reduce((a: number, p: any) => a + Number(p.monto), 0);
        const checks = [
          { ok: !!e.cuit, t: "CUIT" },
          { ok: !!e.formacion, t: "Formación" },
          { ok: (e.antecedentes ?? []).length > 0, t: "Trayectoria" },
          { ok: !!pro, t: "Proyecto" },
          { ok: (pro?.propuesta ?? "").length >= 50, t: "Propuesta detallada" },
          { ok: fondos.length > 0, t: "Origen de fondos" },
          { ok: fondos.length > 0 && fondos.every((f) => f.estado_verificacion !== "declarado"), t: "Comprobantes" },
          { ok: fondos.some((f) => f.estado_verificacion === "verificado"), t: "Algo verificado" },
          { ok: !!sol, t: "Solicitud" },
          { ok: !!sol && plan >= Number(sol.monto), t: "Plan de uso completo" },
          { ok: !!pro?.tiene_seguro, t: "Seguro" },
        ];
        const pct = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);

        return (
          <div key={e.id} className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold text-stone-900">{e.nombre}</h2>
                  {sol && <EstadoBadge estado={sol.estado} />}
                </div>
                <p className="text-sm text-stone-500">
                  {pro ? `${pro.nombre} · ${ACTIVIDADES[pro.actividad]}` : "Sin proyecto"} · {e.provincia ?? "—"}
                  {sol && <> · pide {pesos(Number(sol.monto))}</>}
                </p>
                <p className="mt-1 text-xs">
                  {e.user_id ? (
                    <span className="inline-flex items-center gap-1 text-campo-700"><UserRound className="h-3.5 w-3.5" aria-hidden /> {emailDe.get(e.user_id) ?? "usuario vinculado"}</span>
                  ) : (
                    <span className="text-stone-400">Sin usuario vinculado · dato de demo</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-xs text-stone-500">Perfil completo</p>
                  <p className="text-xl font-semibold tabular-nums">{pct}%</p>
                </div>
                {score && <span className="text-lg font-semibold tabular-nums">{score.total}</span>}
                <CategoriaBadge categoria={score?.categoria ?? null} />
              </div>
            </div>

            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100">
              <div className={`h-full rounded-full ${barraColor(pct)}`} style={{ width: `${pct}%` }} />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {checks.map((c) => (
                <span
                  key={c.t}
                  className={`rounded-full px-2 py-0.5 text-xs ${c.ok ? "bg-campo-50 text-campo-700" : "bg-stone-100 text-stone-400 line-through"}`}
                >
                  {c.ok ? <Check className="mr-0.5 inline h-3 w-3 align-[-2px]" aria-hidden /> : <X className="mr-0.5 inline h-3 w-3 align-[-2px]" aria-hidden />}{c.t}
                </span>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
              {sol && (
                <Link href={`/banco/solicitud/${sol.id}`} className="rounded-md border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:border-campo-500">
                  Ver ficha
                </Link>
              )}
              <ActionForm
                action={eliminarEmprendedor}
                boton="Eliminar"
                confirmar={`¿Eliminar a ${e.nombre} con su proyecto, fondos, solicitud y score? No se puede deshacer.`}
                botonClass="rounded-md px-3 py-1.5 text-sm text-stone-500 hover:bg-red-50 hover:text-red-700"
                className="ml-auto flex items-center gap-2"
              >
                <input type="hidden" name="id" value={e.id} />
              </ActionForm>
            </div>
          </div>
        );
      })}
    </div>
  );
}
