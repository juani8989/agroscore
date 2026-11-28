import { Suspense } from "react";
import { Target } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACTIVIDADES, millones, pesos } from "@/lib/format";
import { ABIERTAS, TAMANIOS, TIPOS_INVERSOR, evaluar, type PerfilInversor } from "@/lib/inversor";
import { ActionForm } from "@/components/ActionForm";
import { CategoriaBadge, ScoreBar } from "@/components/Badges";
import { guardarPerfilInversor } from "../actions";
import type { FilaRanking } from "@/lib/types";

const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-600 focus:ring-2 focus:ring-sky-100";

export default function PerfilInversorPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Mi perfil de inversor</h1>
        <p className="text-stone-500">Contanos qué buscás financiar y te mostramos las oportunidades que coinciden.</p>
      </div>
      <Suspense fallback={<div className="h-[600px] animate-pulse rounded-2xl bg-stone-200/60" />}>
        <Perfil />
      </Suspense>
    </div>
  );
}

async function Perfil() {
  const yo = await requireBanco();
  const supabase = await createClient();
  const [{ data: pi }, { data: filas }, { data: decs }] = await Promise.all([
    supabase.from("perfil_inversor").select("*").eq("id", yo.id).maybeSingle(),
    supabase.from("ranking").select("*").order("score", { ascending: false }),
    supabase.from("decisiones").select("resultado, tasa_anual, solicitudes(monto)").eq("banco_id", yo.id),
  ]);
  const p: PerfilInversor = (pi as PerfilInversor) ?? {
    id: yo.id, tipo: "banco", descripcion: null, capital_disponible: null, monto_min: null, monto_max: null,
    plazo_max_meses: null, score_min: 0, tasa_objetivo: null, actividades: [], provincias: [], tamanios: [], solo_verificados: false,
  };
  const todas = (filas ?? []) as FilaRanking[];
  const provincias = [...new Set(todas.map((f) => f.provincia).filter(Boolean))].sort() as string[];
  const oportunidades = todas
    .filter((f) => ABIERTAS.includes(f.estado))
    .map((f) => ({ f, e: evaluar(f, p) }))
    .sort((a, b) => b.e.cumple - a.e.cumple || (b.f.score ?? 0) - (a.f.score ?? 0));

  /* eslint-disable @typescript-eslint/no-explicit-any */
  const aprobadas = ((decs ?? []) as any[]).filter((d) => d.resultado === "aprobada");
  const montoAprobado = aprobadas.reduce((a, d) => a + Number(d.solicitudes?.monto ?? 0), 0);
  const tasaProm = aprobadas.length ? aprobadas.reduce((a, d) => a + Number(d.tasa_anual ?? 0), 0) / aprobadas.length : 0;
  const disponible = p.capital_disponible != null ? Number(p.capital_disponible) - montoAprobado : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
      <section className="rounded-2xl border border-stone-200 bg-white p-6">
        <ActionForm action={guardarPerfilInversor} boton="Guardar perfil" botonClass="rounded-lg bg-sky-700 px-5 py-2.5 font-medium text-white hover:bg-sky-800" className="space-y-6">
          <div>
            <h2 className="mb-3 font-semibold text-stone-900">Quién sos</h2>
            <div className="grid gap-3 md:grid-cols-3">
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Tu nombre</span><input name="nombre" defaultValue={yo.nombre ?? ""} className={input} /></label>
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Entidad</span><input name="entidad" defaultValue={yo.entidad ?? ""} className={input} /></label>
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Tipo</span>
                <select name="tipo" defaultValue={p.tipo} className={input}>
                  {Object.entries(TIPOS_INVERSOR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
              <label className="block text-sm md:col-span-3"><span className="mb-1 block text-stone-600">Qué financian</span><textarea name="descripcion" rows={2} defaultValue={p.descripcion ?? ""} className={input} /></label>
            </div>
          </div>

          <div>
            <h2 className="mb-3 font-semibold text-stone-900">Qué buscás financiar</h2>
            <div className="grid gap-3 md:grid-cols-3">
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Capital disponible ($)</span><input name="capital_disponible" inputMode="numeric" defaultValue={p.capital_disponible != null ? Number(p.capital_disponible).toLocaleString("es-AR") : ""} className={input} /></label>
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Monto mínimo por proyecto ($)</span><input name="monto_min" inputMode="numeric" defaultValue={p.monto_min != null ? Number(p.monto_min).toLocaleString("es-AR") : ""} className={input} /></label>
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Monto máximo por proyecto ($)</span><input name="monto_max" inputMode="numeric" defaultValue={p.monto_max != null ? Number(p.monto_max).toLocaleString("es-AR") : ""} className={input} /></label>
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Plazo máximo (meses)</span><input name="plazo_max_meses" type="number" min={1} defaultValue={p.plazo_max_meses ?? ""} className={input} /></label>
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Score mínimo (0-1000)</span><input name="score_min" type="number" min={0} max={1000} defaultValue={p.score_min} className={input} /></label>
              <label className="block text-sm"><span className="mb-1 block text-stone-600">Tasa objetivo (TNA %)</span><input name="tasa_objetivo" inputMode="decimal" defaultValue={p.tasa_objetivo ?? ""} className={input} /></label>
            </div>
          </div>

          <div>
            <h2 className="mb-1 font-semibold text-stone-900">Tamaño de proyecto</h2>
            <p className="mb-2 text-xs text-stone-500">Sin marcar ninguno = todos. Los pequeños productores son la mayoría de los emprendedores.</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(TAMANIOS).map(([k, v]) => (
                <label key={k} className="flex items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-sky-600 has-[:checked]:bg-sky-50 has-[:checked]:text-sky-800">
                  <input type="checkbox" name="tamanios" value={k} defaultChecked={(p.tamanios ?? []).includes(k)} className="accent-sky-700" /> {v.label} <span className="text-xs text-stone-400">({v.detalle})</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-1 font-semibold text-stone-900">Actividades</h2>
            <p className="mb-2 text-xs text-stone-500">Sin marcar ninguna = todas.</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(ACTIVIDADES).map(([k, v]) => (
                <label key={k} className="flex items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-sky-600 has-[:checked]:bg-sky-50 has-[:checked]:text-sky-800">
                  <input type="checkbox" name="actividades" value={k} defaultChecked={p.actividades.includes(k)} className="accent-sky-700" /> {v}
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-1 font-semibold text-stone-900">Provincias</h2>
            <p className="mb-2 text-xs text-stone-500">Sin marcar ninguna = todas.</p>
            <div className="flex flex-wrap gap-2">
              {provincias.map((v) => (
                <label key={v} className="flex items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-sky-600 has-[:checked]:bg-sky-50 has-[:checked]:text-sky-800">
                  <input type="checkbox" name="provincias" value={v} defaultChecked={p.provincias.includes(v)} className="accent-sky-700" /> {v}
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-stone-700">
            <input type="checkbox" name="solo_verificados" defaultChecked={p.solo_verificados} className="accent-sky-700" /> Priorizar productores con fondos verificados
          </label>
        </ActionForm>
      </section>

      <aside className="space-y-6">
        <section className="rounded-2xl bg-sky-900 p-5 text-sky-50">
          <p className="text-xs uppercase tracking-wide text-sky-300">{TIPOS_INVERSOR[p.tipo]}</p>
          <p className="text-xl font-semibold">{yo.entidad ?? yo.nombre ?? "Mi entidad"}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div><p className="text-sky-300">Capital disponible</p><p className="text-lg font-semibold">{disponible != null ? millones(disponible) : "—"}</p></div>
            <div><p className="text-sky-300">Ya aprobado</p><p className="text-lg font-semibold">{millones(montoAprobado)}</p></div>
            <div><p className="text-sky-300">Créditos aprobados</p><p className="text-lg font-semibold">{aprobadas.length}</p></div>
            <div><p className="text-sky-300">TNA promedio</p><p className="text-lg font-semibold">{aprobadas.length ? `${tasaProm.toFixed(1)}%` : "—"}</p></div>
          </div>
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold text-stone-900"><Target className="h-5 w-5 text-sky-700" aria-hidden /> Oportunidades para vos</h2>
            <Link href="/banco/radar" className="text-xs text-sky-700 hover:underline">Ver radar →</Link>
          </div>
          <ul className="mt-3 space-y-3">
            {oportunidades.slice(0, 6).map(({ f, e }) => (
              <li key={f.solicitud_id} className="rounded-lg border border-stone-200 p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/banco/solicitud/${f.solicitud_id}`} className="font-medium text-stone-900 hover:text-sky-700">{f.emprendedor}</Link>
                  <CategoriaBadge categoria={f.categoria} />
                </div>
                <p className="text-xs text-stone-500">{ACTIVIDADES[f.actividad]} · {f.provincia} · {pesos(Number(f.monto))}</p>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <ScoreBar score={f.score} />
                  <span className={`text-xs font-medium ${e.coincide ? "text-emerald-700" : "text-stone-500"}`}>
                    {e.coincide ? "Coincide" : `${e.cumple}/${e.total}`}
                  </span>
                </div>
                {!e.coincide && <p className="mt-1 text-xs text-stone-400">No cumple: {e.faltan.join(", ")}</p>}
              </li>
            ))}
            {oportunidades.length === 0 && <li className="text-sm text-stone-500">No hay solicitudes abiertas.</li>}
          </ul>
        </section>
      </aside>
    </div>
  );
}
