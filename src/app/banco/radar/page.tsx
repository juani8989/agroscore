import { Suspense } from "react";
import { esLoteVisible } from "@/lib/lotesVisibles";
import { AlertTriangle, Radar as RadarIcon, SearchCheck, Satellite, Sprout, Star, Target, Waves, Sparkles } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACTIVIDADES, fechaHora, millones } from "@/lib/format";
import { ABIERTAS, TAMANIOS, evaluar, tamanio, type PerfilInversor, type Tamanio } from "@/lib/inversor";
import { CategoriaBadge, EstadoBadge, ScoreBar } from "@/components/Badges";
import type { FilaRanking } from "@/lib/types";

export default function RadarPage({ searchParams }: PageProps<"/banco/radar">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-stone-900"><RadarIcon className="h-6 w-6 text-sky-700" aria-hidden /> Radar de productores</h1>
        <p className="text-stone-500">
          Todos los emprendedores y productores que buscan financiamiento, con datos duros: score, fondos verificados, hectáreas y lo que ve el satélite.
        </p>
      </div>
      <Suspense fallback={<div className="h-[600px] animate-pulse rounded-2xl bg-stone-200/60" />}>
        <Radar searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Datos = {
  verificadoPct: number | null;
  fondosTotal: number;
  ha: number;
  lotes: number;
  sateliteOk: number;
  sateliteNo: number;
  riesgoAlto: boolean;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
async function Radar({ searchParams }: { searchParams: Promise<{ tam?: string }> }) {
  const yo = await requireBanco();
  const { tam } = await searchParams;
  const supabase = await createClient();
  const [{ data: filas }, { data: fondos }, { data: lotes }, { data: analisis }, { data: pi }] = await Promise.all([
    supabase.from("ranking").select("*"),
    supabase.from("origen_fondos").select("monto, estado_verificacion, proyectos(solicitudes(id))"),
    supabase.from("lotes").select("id, nombre, hectareas, proyectos(solicitudes(id))"),
    supabase.from("lote_analisis_ultimo").select("lote_id, coincide_declarado, categoria_riesgo"),
    supabase.from("perfil_inversor").select("*").eq("id", yo.id).maybeSingle(),
  ]);

  // Datos duros por solicitud
  const datos = new Map<string, Datos>();
  const d = (id: string) => {
    if (!datos.has(id)) datos.set(id, { verificadoPct: null, fondosTotal: 0, ha: 0, lotes: 0, sateliteOk: 0, sateliteNo: 0, riesgoAlto: false });
    return datos.get(id)!;
  };
  const verif = new Map<string, number>();
  for (const f of (fondos ?? []) as any[]) {
    for (const s of f.proyectos?.solicitudes ?? []) {
      const x = d(s.id);
      x.fondosTotal += Number(f.monto);
      if (f.estado_verificacion === "verificado") verif.set(s.id, (verif.get(s.id) ?? 0) + Number(f.monto));
    }
  }
  for (const [id, x] of datos) x.verificadoPct = x.fondosTotal ? Math.round(((verif.get(id) ?? 0) / x.fondosTotal) * 100) : null;
  const porLote = new Map(((analisis ?? []) as any[]).map((a) => [a.lote_id, a]));
  for (const l of ((lotes ?? []) as any[]).filter(esLoteVisible)) {
    for (const s of l.proyectos?.solicitudes ?? []) {
      const x = d(s.id);
      x.ha += Number(l.hectareas);
      x.lotes += 1;
      const a = porLote.get(l.id);
      if (a?.coincide_declarado === true) x.sateliteOk += 1;
      if (a?.coincide_declarado === false) x.sateliteNo += 1;
      if (a && ["alto", "muy alto"].includes(a.categoria_riesgo)) x.riesgoAlto = true;
    }
  }

  const tamDe = (f: FilaRanking): Tamanio => tamanio(datos.get(f.solicitud_id)?.ha || (f.hectareas == null ? null : Number(f.hectareas)), Number(f.monto));
  const todas = (filas ?? []) as FilaRanking[];
  const abiertasTodas = todas.filter((f) => ABIERTAS.includes(f.estado));
  const abiertas = tam && tam in TAMANIOS ? abiertasTodas.filter((f) => tamDe(f) === tam) : abiertasTodas;
  const cuenta = (t: Tamanio) => abiertasTodas.filter((f) => tamDe(f) === t).length;
  const perfil = pi as PerfilInversor | null;
  const porFecha = [...abiertas].sort((a, b) => b.created_at.localeCompare(a.created_at));

  const destacados = abiertas
    .filter((f) => (f.score ?? 0) >= 800 || ((f.score ?? 0) >= 650 && (datos.get(f.solicitud_id)?.verificadoPct ?? 0) >= 70))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const paraVos = perfil ? abiertas.filter((f) => evaluar(f, perfil).coincide) : [];
  const sateliteOk = abiertas.filter((f) => (datos.get(f.solicitud_id)?.sateliteOk ?? 0) > 0);
  const nuevos = porFecha.slice(0, 4);
  const pequenos = abiertas.filter((f) => tamDe(f) === "pequeno").sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const revision = abiertas.filter((f) => f.estado === "en_revision" || f.estado === "info_requerida");
  const conAlertas = abiertas.filter((f) => (datos.get(f.solicitud_id)?.sateliteNo ?? 0) > 0 || datos.get(f.solicitud_id)?.riesgoAlto || (f.score ?? 0) < 500);

  const montoAbierto = abiertas.reduce((a, f) => a + Number(f.monto), 0);

  return (
    <div className="space-y-10">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi t="Buscando financiamiento" v={String(abiertas.length)} d={`${todas.length} en la plataforma`} />
        <Kpi t="Monto pedido" v={millones(montoAbierto)} d="solicitudes abiertas" />
        <Kpi t="Destacados" v={String(destacados.length)} d="score alto y datos verificados" />
        <Kpi t="Coinciden con tu perfil" v={perfil ? String(paraVos.length) : "—"} d={perfil ? "según tus preferencias" : "completá tu perfil"} href="/banco/perfil" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium text-stone-600">Tamaño del proyecto:</span>
        <Link href="/banco/radar" className={`rounded-full border px-3 py-1.5 text-sm ${!tam ? "border-sky-600 bg-sky-50 text-sky-800" : "border-stone-300 bg-white text-stone-600"}`}>Todos ({abiertasTodas.length})</Link>
        {(Object.keys(TAMANIOS) as Tamanio[]).map((t) => (
          <Link key={t} href={`/banco/radar?tam=${t}`} title={TAMANIOS[t].detalle} className={`rounded-full border px-3 py-1.5 text-sm ${tam === t ? "border-sky-600 bg-sky-50 text-sky-800" : "border-stone-300 bg-white text-stone-600"}`}>
            {TAMANIOS[t].label} ({cuenta(t)})
          </Link>
        ))}
        <span className="text-xs text-stone-400">Pequeño: hasta 100 ha o $20 M · Mediano: hasta 500 ha o $70 M · Grande: más</span>
      </div>

      {perfil && <Grupo titulo="Para vos" icono={<Target className="h-5 w-5 text-sky-700" aria-hidden />} bajada="Coinciden con todo lo que pusiste en tu perfil de inversor." filas={paraVos} datos={datos} perfil={perfil} tamDe={tamDe} vacio="Ninguna solicitud abierta cumple todos tus criterios. Probá aflojar alguno en tu perfil." />}
      {!perfil && (
        <Link href="/banco/perfil" className="block rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sky-900 hover:border-sky-400">
          <Target className="mr-1 inline h-5 w-5 align-[-4px]" aria-hidden /> Completá tu <b>perfil de inversor</b> y el radar te marca qué productores coinciden con lo que buscás →
        </Link>
      )}
      {(!tam || tam === "pequeno") && <Grupo titulo="Pequeños productores" icono={<Sprout className="h-5 w-5 text-campo-600" aria-hidden />} bajada="Proyectos chicos que suelen quedar afuera del crédito tradicional: hasta 100 ha o $20 M." filas={pequenos} datos={datos} perfil={perfil} tamDe={tamDe} vacio="No hay pequeños productores con solicitudes abiertas." />}
      <Grupo titulo="Destacados" icono={<Star className="h-5 w-5 text-amber-500" aria-hidden />} bajada="Score 800+ o score 650+ con al menos 70% de sus fondos verificados." filas={destacados} datos={datos} perfil={perfil} tamDe={tamDe} />
      <Grupo titulo="Constatados por satélite" icono={<Satellite className="h-5 w-5 text-sky-700" aria-hidden />} bajada="El cultivo que ve el satélite coincide con lo que declararon." filas={sateliteOk} datos={datos} perfil={perfil} tamDe={tamDe} vacio="Todavía no hay lotes analizados en solicitudes abiertas." />
      <Grupo titulo="Recién llegados" icono={<Sparkles className="h-5 w-5 text-violet-600" aria-hidden />} bajada="Las últimas solicitudes que entraron a la plataforma." filas={nuevos} datos={datos} perfil={perfil} tamDe={tamDe} />
      <Grupo titulo="En revisión" icono={<SearchCheck className="h-5 w-5 text-sky-700" aria-hidden />} bajada="Ya las está mirando un banco o se les pidió más información." filas={revision} datos={datos} perfil={perfil} tamDe={tamDe} vacio="Ninguna en revisión." />
      <Grupo titulo="Con alertas" icono={<AlertTriangle className="h-5 w-5 text-amber-600" aria-hidden />} bajada="Score bajo, riesgo hídrico alto o el satélite no coincide con lo declarado." filas={conAlertas} datos={datos} perfil={perfil} tamDe={tamDe} vacio="Sin alertas." />
    </div>
  );
}

function Grupo({ titulo, icono, bajada, filas, datos, perfil, vacio, tamDe }: { titulo: string; icono?: React.ReactNode; bajada: string; filas: FilaRanking[]; datos: Map<string, Datos>; perfil: PerfilInversor | null; vacio?: string; tamDe: (f: FilaRanking) => Tamanio }) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-stone-900">{icono}{titulo} <span className="text-stone-400">({filas.length})</span></h2>
          <p className="text-sm text-stone-500">{bajada}</p>
        </div>
      </div>
      {filas.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 px-4 py-6 text-center text-sm text-stone-500">{vacio ?? "Nada por acá."}</p>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-2">
          {filas.map((f) => <Tarjeta key={f.solicitud_id} f={f} x={datos.get(f.solicitud_id)} perfil={perfil} tam={tamDe(f)} />)}
        </div>
      )}
    </section>
  );
}

function Tarjeta({ f, x, perfil, tam }: { f: FilaRanking; x?: Datos; perfil: PerfilInversor | null; tam: Tamanio }) {
  const e = perfil ? evaluar(f, perfil) : null;
  return (
    <Link
      href={`/banco/solicitud/${f.solicitud_id}`}
      prefetch={true}
      className="flex w-72 shrink-0 flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-stone-900">{f.emprendedor}</p>
          <p className="truncate text-xs text-stone-500">{f.proyecto}</p>
        </div>
        <CategoriaBadge categoria={f.categoria} />
      </div>
      <ScoreBar score={f.score} />
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
        <span className="text-stone-500">Pide</span><span className="text-right font-medium">{millones(Number(f.monto))} · {f.plazo_meses}m</span>
        <span className="text-stone-500">Actividad</span><span className="text-right font-medium">{ACTIVIDADES[f.actividad] ?? f.actividad}</span>
        <span className="text-stone-500">Provincia</span><span className="text-right font-medium">{f.provincia ?? "—"}</span>
        <span className="text-stone-500">Superficie</span><span className="text-right font-medium">{x?.ha ? `${x.ha.toLocaleString("es-AR")} ha · ${x.lotes} lote(s)` : f.hectareas ? `${Number(f.hectareas).toLocaleString("es-AR")} ha` : "—"}</span>
        <span className="text-stone-500">Fondos verificados</span><span className="text-right font-medium">{x?.verificadoPct != null ? `${x.verificadoPct}%` : "—"}</span>
      </div>
      <div className="flex flex-wrap gap-1">
        <EstadoBadge estado={f.estado} />
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${TAMANIOS[tam].className}`}>{TAMANIOS[tam].label}</span>
        {x?.sateliteOk ? <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800"><Satellite className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />Satélite OK</span> : null}
        {x?.sateliteNo ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-800"><Satellite className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />No coincide</span> : null}
        {x?.riesgoAlto ? <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-medium text-orange-800"><Waves className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />Riesgo hídrico</span> : null}
        {e?.coincide ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800"><Target className="mr-1 inline h-3 w-3 align-[-1px]" aria-hidden />Tu perfil</span> : null}
      </div>
      <p className="mt-auto text-[11px] text-stone-400">Ingresó {fechaHora(f.created_at)}</p>
    </Link>
  );
}

function Kpi({ t, v, d, href }: { t: string; v: string; d: string; href?: string }) {
  const body = (
    <>
      <p className="text-sm text-stone-500">{t}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{v}</p>
      <p className="text-xs text-stone-400">{d}</p>
    </>
  );
  return href ? <Link href={href} className="rounded-xl border border-stone-200 bg-white p-4 hover:border-sky-400">{body}</Link> : <div className="rounded-xl border border-stone-200 bg-white p-4">{body}</div>;
}
