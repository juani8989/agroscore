import { Suspense } from "react";
import { CheckCircle2, Circle, Map as MapIcon, MailQuestion, PartyPopper, Sprout, TrendingUp } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIA, PILARES, barraColor, pesos } from "@/lib/format";
import { CategoriaBadge, EstadoBadge } from "@/components/Badges";
import { ActionForm } from "@/components/ActionForm";
import { Timeline, type ItemActividad } from "@/components/Timeline";
import { COLOR_ESTADO, MapaMisLotes, type LoteMapa } from "@/components/satelital/MapaMisLotes";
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
  const { emp, pro, sol, score, decisiones, lotes } = mi;

  if (!emp) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-campo-100 text-campo-700"><Sprout className="h-7 w-7" aria-hidden /></span>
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
          <h1 className="text-2xl font-semibold text-stone-900">Hola, {emp.nombre}</h1>
          <p className="text-stone-500">{pro ? pro.nombre : "Todavía no cargaste tu proyecto"}</p>
        </div>
        {sol && <EstadoBadge estado={sol.estado} />}
      </div>

      {/* Mensaje del banco según el estado */}
      {sol?.estado === "info_requerida" && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-amber-900"><MailQuestion className="h-5 w-5" aria-hidden /> El banco te pidió más información</h2>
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
          <h2 className="flex items-center gap-2 font-semibold text-emerald-900"><PartyPopper className="h-5 w-5" aria-hidden /> ¡Tu financiamiento fue aprobado!</h2>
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
                <p className="text-5xl font-semibold tabular-nums text-stone-900">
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
                      <span className="tabular-nums">{p.puntos}<span className="text-stone-400">/{p.max}</span></span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                      <div className={`h-full rounded-full ${barraColor((p.puntos / p.max) * 100)}`} style={{ width: `${(p.puntos / p.max) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {score?.recomendaciones?.length > 0 && (
            <section className="rounded-2xl border border-stone-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-semibold text-stone-900"><TrendingUp className="h-5 w-5 text-campo-600" aria-hidden /> Cómo subir tu score</h2>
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
              <span className="text-lg font-semibold">{pct}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
              <div className={`h-full rounded-full ${barraColor(pct)}`} style={{ width: `${pct}%` }} />
            </div>
            <ul className="mt-4 space-y-1.5 text-sm">
              {checks.map((c) => (
                <li key={c.t}>
                  <Link href={`/emprendedor/cargar#${c.seccion}`} className={`flex items-center gap-2 ${c.ok ? "text-campo-700" : "text-stone-500 hover:text-stone-900"}`}>
                    {c.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden /> : <Circle className="h-4 w-4 shrink-0 text-stone-300" aria-hidden />} {c.t}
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
          {pro && <MisLotes lotes={lotes} />}
        </aside>
      </div>
    </div>
  );
}

const ESTADO_LOTE: Record<string, string> = { verificado: "Verificado", declarado: "Cargado · falta verificar", rechazado: "Rechazado" };

function MisLotes({ lotes }: { lotes: any[] }) {
  const datos: LoteMapa[] = lotes.map((l) => {
    const a = [...(l.lote_analisis ?? [])].sort((x: any, y: any) => y.created_at.localeCompare(x.created_at))[0];
    return {
      id: l.id,
      nombre: l.nombre,
      hectareas: Number(l.hectareas),
      estado: l.estado_verificacion,
      anillo: l.poligono?.coordinates?.[0] ?? null,
      lat: l.lat == null ? null : Number(l.lat),
      lng: l.lng == null ? null : Number(l.lng),
      satelite: a ? `${a.cultivo_detectado ?? "sin dato"}${a.coincide_declarado == null ? "" : a.coincide_declarado ? " (coincide)" : " (no coincide)"}` : null,
    };
  });
  const enMapa = datos.filter((d) => d.anillo?.length || (d.lat != null && d.lng != null));
  const ha = datos.reduce((s, d) => s + d.hectareas, 0);

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-stone-900"><MapIcon className="h-5 w-5 text-campo-600" aria-hidden /> Tus lotes</h2>
          <p className="text-sm text-stone-500">{datos.length ? `${datos.length} lote(s) · ${ha.toLocaleString("es-AR")} ha` : "Todavía no cargaste lotes"}</p>
        </div>
      </div>
      {enMapa.length > 0 ? (
        <div className="mt-3"><MapaMisLotes lotes={enMapa} /></div>
      ) : (
        <div className="mt-3 grid h-40 place-items-center rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 text-center text-sm text-stone-500">
          Todavía no hay lotes cargados en tu proyecto. Cuando estén, los vas a ver acá sobre la imagen satelital.
        </div>
      )}
      {datos.length > 0 && (
        <ul className="mt-3 space-y-2 text-sm">
          {datos.map((d) => (
            <li key={d.id} className="flex items-start justify-between gap-3">
              <span className="flex items-start gap-2">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[d.estado] ?? COLOR_ESTADO.declarado }} />
                <span>
                  <span className="font-medium text-stone-800">{d.nombre}</span> <span className="text-stone-500">· {d.hectareas.toLocaleString("es-AR")} ha</span>
                  {d.satelite && <span className="block text-xs text-stone-500">Satélite: {d.satelite}</span>}
                </span>
              </span>
              <span className="shrink-0 text-xs text-stone-500">{ESTADO_LOTE[d.estado] ?? d.estado}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
