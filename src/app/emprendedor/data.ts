import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getPerfil } from "@/lib/auth";
import { esLoteVisible, sinLotesOcultos } from "@/lib/lotesVisibles";

/* eslint-disable @typescript-eslint/no-explicit-any */

// Todo lo del emprendedor/productor logueado, en una sola consulta (RLS: sólo ve lo suyo)
export async function getMiPerfil() {
  const perfil = await getPerfil();
  if (!perfil) redirect("/login/emprendedor");
  if (perfil.rol === "banco") redirect("/banco");
  const supabase = await createClient();
  const { data } = await supabase
    .from("emprendedores")
    .select(
      `*, antecedentes(*),
       proyectos(*, origen_fondos(*), lotes(*, lote_analisis(cultivo_detectado, coincide_declarado, created_at)), solicitudes(*, scores(*), decisiones(*), plan_uso_fondos(*, rendiciones(*))))`,
    )
    .eq("user_id", perfil.id)
    .maybeSingle();

  const emp: any = data;
  const pro: any = emp?.proyectos?.[0] ?? null;
  const sol: any = pro?.solicitudes?.[0] ?? null;
  const score: any = sol ? (Array.isArray(sol.scores) ? sol.scores[0] : sol.scores) ?? null : null;
  const decisiones: any[] = (sol?.decisiones ?? []).sort((a: any, b: any) => b.created_at.localeCompare(a.created_at));
  const plan: any[] = (sol?.plan_uso_fondos ?? []).sort((a: any, b: any) => a.hito_orden - b.hito_orden);
  const fondos: any[] = (pro?.origen_fondos ?? []).sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
  const antecedentes: any[] = (emp?.antecedentes ?? []).sort((a: any, b: any) => a.campania.localeCompare(b.campania));

  const todosLotes: any[] = (pro?.lotes ?? []).sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
  // Solo los lotes cotejados con catastro; los demás quedan en la base pero no se muestran
  const lotes = todosLotes.filter(esLoteVisible);
  const ocultos = todosLotes.filter((l) => !esLoteVisible(l)).map((l) => l.nombre);
  if (score?.recomendaciones) score.recomendaciones = sinLotesOcultos(score.recomendaciones, ocultos);

  return { perfil, emp, pro, sol, score, decisiones, plan, fondos, antecedentes, lotes };
}

export type MiPerfil = Awaited<ReturnType<typeof getMiPerfil>>;

// Checklist de completitud (igual criterio que ve el superadmin)
export function checklist({ emp, pro, sol, fondos, plan, antecedentes }: MiPerfil) {
  const totalPlan = plan.reduce((a, p) => a + Number(p.monto), 0);
  return [
    { ok: !!emp, t: "Tus datos", seccion: "datos" },
    { ok: !!emp?.cuit, t: "CUIT", seccion: "datos" },
    { ok: !!emp?.formacion, t: "Formación", seccion: "datos" },
    { ok: antecedentes.length > 0, t: "Trayectoria", seccion: "trayectoria" },
    { ok: !!pro, t: "Proyecto", seccion: "proyecto" },
    { ok: (pro?.propuesta ?? "").length >= 50, t: "Propuesta detallada", seccion: "proyecto" },
    { ok: fondos.length > 0, t: "Origen de fondos", seccion: "fondos" },
    { ok: fondos.length > 0 && fondos.every((f) => f.estado_verificacion !== "declarado"), t: "Comprobantes subidos", seccion: "fondos" },
    { ok: !!sol, t: "Solicitud", seccion: "solicitud" },
    { ok: !!sol && totalPlan >= Number(sol.monto), t: "Plan de uso completo", seccion: "plan" },
  ];
}
