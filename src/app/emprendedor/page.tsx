import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIA, PILARES, pesos } from "@/lib/format";
import { CategoriaBadge, EstadoBadge } from "@/components/Badges";
import { ActionForm } from "@/components/ActionForm";
import { Timeline, type ItemActividad } from "@/components/Timeline";
import { checklist, getMiPerfil } from "./data";
import { responderInfo } from "./actions";

export default function MiScorePage() {
  return (
    <Suspense fallback={<div className="h-[600px] animate-pulse rounded-2xl bg-stone-200/60" />}>
      <MiScore />
    </Suspense>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function MiScore() {
  const mi = await getMiPerfil();
  const { emp, pro, sol, score, decisiones } = mi;

  if (!emp) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <p className="text-4xl">🌱</p>
        <h1 className="mt-3 text-2xl font-semibold text-stone-900">¡Bienvenido a AgroScore!</h1>
        <p className="mt-2 text-stone-600">
          Contanos de dónde venís, qué tenés y qué querés hacer. Con eso armamos tu score y los bancos e inversores ven tu
          solicitud en su ranking.
        </p>
        <Link href="/emprendedor/cargar" className="mt-6 inline-block rounded-lg bg-campo-600 px-5 py-3 font-medium text-white hover:bg-campo-700">
          Empezar a cargar mis datos →
        </Link>
      </div>
    );
  }

  const checks = checklist(mi);
  const pct = Math.round((checks.filter((c) => c.ok).length / checks.length) * 100);
  const ultima: any = decisiones[0];

  let actividad: ItemActividad[] = [];
  if (sol) {
    const supabase = await createClient();
    const { data } = await supabase.from("actividad").select("*").eq("solicitud_id", sol.id).order("created_at", { ascending: false });
    actividad = (data ?? []) as ItemActividad[];
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Hola, {emp.nombre} 👋</h1>
          <p className="text-stone-500">{pro ? pro.nombre : "Todavía no cargaste tu proyecto"}</p>
        </div>
        {sol && <EstadoBadge estado={sol.estado} />}
      </div>

      {/* Mensaje del banco según el estado */}
      {sol?.estado === "info_requerida" && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-900">📨 El banco te pidió más información</h2>
          {ultima?.comentario && <p className="mt-1 text-amber-900">“{ultima.comentario}”</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link href="/emprendedor/cargar#fondos" className="rounded-md bg-amber-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-amber-700">
              Cargar lo que falta
            </Link>
            <ActionForm
              action={responderInfo}
              boton="Ya lo cargué, avisar al banco"
              botonClass="rounded-md border border-amber-400 bg-white px-3 py-1.5 text-sm font-medium text-amber-900 hover:bg-amber-100"
              className="flex flex-wrap items-center gap-2"
            />
          </div>
        </section>
      )}
      {sol?.estado === "aprobada" && (
        <section className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5">
          <h2 className="font-semibold text-emerald-900">🎉 ¡Tu financiamiento fue aprobado!</h2>
          <p className="mt-1 text-emerald-900">
            {pesos(Number(sol.monto))}
            {ultima?.tasa_anual != null && <> · TNA {ultima.tasa_anual}% · {ultima.plazo_meses} meses</>}
          </p>
          {ultima?.comentario && <p className="mt-1 text-sm text-emerald-800">“{ultima.comentario}”</p>}
        </section>
      )}
      {sol?.estado === "rechazada" && (
        <section className="rounded-2xl border border-red-300 bg-red-50 p-5">
          <h2 className="font-semibold text-red-900">Tu solicitud no fue aprobada esta vez</h2>
          {ultima?.comentario && <p className="mt-1 text-red-900">Motivo: “{ultima.comentario}”</p>}
          <p className="mt-1 text-sm text-red-800">Mirá abajo qué podés mejorar para tu próxima solicitud.</p>
        </section>
      )}
      {!sol && pro && (
        <section className="rounded-2xl border border-campo-100 bg-campo-50 p-5">
          <h2 className="font-semibold text-campo-900">Te falta enviar tu solicitud</h2>
          <p className="mt-1 text-campo-800">Decinos cuánto necesitás y en qué lo vas a usar, y entrás al ranking de los bancos.</p>
          <Link href="/emprendedor/cargar#solicitud" className="mt-3 inline-block rounded-md bg-campo-600 px-3 py-1.5 text-sm font-medium text-white">
            Crear solicitud →
          </Link>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-stone-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-sm text-stone-500">Tu score</p>
                <p className="font-mono text-5xl font-semibold tabular-nums text-stone-900">
                  {score?.total ?? "—"}
                  <span className="text-lg text-stone-400">/1000</span>
                </p>
                {score && <p className="text-sm text-stone-500">{CATEGORIA[score.categoria as "A"].texto}</p>}
                {!score && <p className="text-sm text-stone-500">Se calcula cuando enviás tu solicitud.</p>}
              </div>
              <CategoriaBadge categoria={score?.categoria ?? null} grande />
            </div>
            {score && (
              <div className="mt-6 grid gap-3 md:grid-cols-2">
                {Object.entries(score.desglose as Record<string, { puntos: number; max: number }>).map(([k, p]) => (
                  <div key={k}>
                    <div className="flex justify-between text-sm">
                      <span className="text-stone-600">{PILARES[k] ?? k}</span>
                      <span className="font-mono tabular-nums">{p.puntos}<span className="text-stone-400">/{p.max}</span></span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                      <div className="h-full rounded-full bg-campo-500" style={{ width: `${(p.puntos / p.max) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {score?.recomendaciones?.length > 0 && (
            <section className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="font-semibold text-stone-900">🚀 Cómo subir tu score</h2>
              <p className="text-sm text-stone-500">Cada punto suma. Ordenado por lo que más te conviene.</p>
              <ul className="mt-4 space-y-2">
                {[...score.recomendaciones]
                  .sort((a: any, b: any) => b.puntos - a.puntos)
                  .map((r: any) => (
                    <li key={r.texto} className="flex items-center justify-between gap-3 rounded-lg bg-stone-50 px-3 py-2 text-sm">
                      <span className="text-stone-700">{r.texto}</span>
                      <span className="whitespace-nowrap rounded-full bg-campo-100 px-2 py-0.5 font-medium text-campo-700">+{r.puntos} pts</span>
                    </li>
                  ))}
              </ul>
              <Link href="/emprendedor/cargar" className="mt-4 inline-block text-sm font-medium text-campo-700 hover:underline">
                Ir a cargar datos →
              </Link>
            </section>
          )}

          {sol && (
            <section className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="mb-4 font-semibold text-stone-900">Historial de tu solicitud</h2>
              <Timeline items={actividad} conEmprendedor={false} />
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-stone-900">Tu perfil</h2>
              <span className="font-mono text-lg font-semibold">{pct}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
              <div className="h-full rounded-full bg-campo-500" style={{ width: `${pct}%` }} />
            </div>
            <ul className="mt-4 space-y-1.5 text-sm">
              {checks.map((c) => (
                <li key={c.t}>
                  <Link href={`/emprendedor/cargar#${c.seccion}`} className={`flex items-center gap-2 ${c.ok ? "text-campo-700" : "text-stone-500 hover:text-stone-900"}`}>
                    <span>{c.ok ? "✅" : "⬜"}</span> {c.t}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          {sol && (
            <section className="rounded-2xl border border-stone-200 bg-white p-5 text-sm">
              <h2 className="font-semibold text-stone-900">Tu solicitud</h2>
              <p className="mt-2 text-stone-600">Pedís <strong>{pesos(Number(sol.monto))}</strong> a {sol.plazo_meses} meses.</p>
              {sol.destino && <p className="text-stone-500">Para: {sol.destino}</p>}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
