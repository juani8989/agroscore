import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACTIVIDADES, ESTADO_BARRA, ESTADO_SOLICITUD, millones, pesos } from "@/lib/format";
import { CategoriaBadge } from "@/components/Badges";
import type { EstadoSolicitud, FilaRanking } from "@/lib/types";
import { MapaCartera, VerEnMapa, type LoteCartera } from "@/components/satelital/MapaCartera";
import { esLoteVisible } from "@/lib/lotesVisibles";

export default function CarteraPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Cartera</h1>
        <p className="text-stone-500">Créditos aprobados, rendimiento esperado y estado del pipeline.</p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-stone-200/60" />}>
        <Cartera />
      </Suspense>
    </div>
  );
}

// Cuota mensual sistema francés
function cuota(monto: number, tnaPct: number, meses: number) {
  const i = tnaPct / 100 / 12;
  if (!i || !meses) return monto / (meses || 1);
  return (monto * i) / (1 - Math.pow(1 + i, -meses));
}

async function Cartera() {
  await requireBanco();
  const supabase = await createClient();
  const [{ data: filas }, { data: decs }, { data: lotesDb }] = await Promise.all([
    supabase.from("ranking").select("*"),
    supabase.from("decisiones").select("solicitud_id, resultado, tasa_anual, plazo_meses, created_at").order("created_at", { ascending: false }),
    supabase.from("lotes").select("id, nombre, hectareas, provincia, estado_verificacion, poligono, lat, lng, proyecto_id, solicitudes:proyectos(solicitudes(id, estado)), lote_analisis(cultivo_detectado, coincide_declarado, created_at)"),
  ]);
  const todas = (filas ?? []) as FilaRanking[];
  const ultimaDecision = new Map<string, { tasa_anual: number | null; plazo_meses: number | null; created_at: string }>();
  for (const d of decs ?? []) if (d.resultado === "aprobada" && !ultimaDecision.has(d.solicitud_id)) ultimaDecision.set(d.solicitud_id, d);

  const aprobadas = todas
    .filter((r) => r.estado === "aprobada")
    .map((r) => {
      const d = ultimaDecision.get(r.solicitud_id);
      const tasa = Number(d?.tasa_anual ?? 0);
      const plazo = Number(d?.plazo_meses ?? r.plazo_meses);
      const monto = Number(r.monto);
      const c = cuota(monto, tasa, plazo);
      return { ...r, tasa, plazoAprobado: plazo, cuota: c, interes: c * plazo - monto, aprobadaEl: d?.created_at };
    })
    .sort((a, b) => b.monto - a.monto);

  const total = aprobadas.reduce((a, r) => a + Number(r.monto), 0);
  const tasaProm = total ? aprobadas.reduce((a, r) => a + r.tasa * Number(r.monto), 0) / total : 0;
  const interesTotal = aprobadas.reduce((a, r) => a + r.interes, 0);
  const scoreProm = aprobadas.length ? Math.round(aprobadas.reduce((a, r) => a + (r.score ?? 0), 0) / aprobadas.length) : 0;

  const porActividad = Object.entries(
    aprobadas.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.actividad]: (acc[r.actividad] ?? 0) + Number(r.monto) }), {}),
  ).sort((a, b) => b[1] - a[1]);

  const estados: EstadoSolicitud[] = ["pendiente", "en_revision", "info_requerida", "aprobada", "rechazada"];
  const pipeline = estados.map((e) => {
    const xs = todas.filter((r) => r.estado === e);
    return { e, n: xs.length, monto: xs.reduce((a, r) => a + Number(r.monto), 0) };
  });
  const maxPipe = Math.max(...pipeline.map((p) => p.monto), 1);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi titulo="Monto aprobado" valor={millones(total)} detalle={`${aprobadas.length} créditos`} />
        <Kpi titulo="Tasa promedio" valor={`${tasaProm.toFixed(1)}%`} detalle="TNA ponderada por monto" />
        <Kpi titulo="Intereses esperados" valor={millones(interesTotal)} detalle="a lo largo de todos los plazos" />
        <Kpi titulo="Score promedio" valor={String(scoreProm)} detalle="de la cartera aprobada" />
      </div>

      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      <MapaCartera lotes={lotesDeCartera((lotesDb ?? []) as any[], todas)} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold text-stone-900">Pipeline de solicitudes</h2>
          <div className="mt-4 space-y-3">
            {pipeline.map((p) => (
              <div key={p.e}>
                <div className="flex justify-between text-sm">
                  <span className="text-stone-600">{ESTADO_SOLICITUD[p.e].label} <span className="text-stone-400">({p.n})</span></span>
                  <span className="tabular-nums text-stone-900">{millones(p.monto)}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                  <div className={`h-full rounded-full ${ESTADO_BARRA[p.e]}`} style={{ width: `${(p.monto / maxPipe) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold text-stone-900">Aprobado por actividad</h2>
          <div className="mt-4 space-y-3">
            {porActividad.map(([act, m]) => (
              <div key={act}>
                <div className="flex justify-between text-sm">
                  <span className="text-stone-600">{ACTIVIDADES[act] ?? act}</span>
                  <span className="tabular-nums text-stone-900">{millones(m)} · {Math.round((m / total) * 100)}%</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                  <div className="h-full rounded-full bg-trigo" style={{ width: `${(m / total) * 100}%` }} />
                </div>
              </div>
            ))}
            {porActividad.length === 0 && <p className="text-sm text-stone-500">Todavía no hay créditos aprobados.</p>}
          </div>
        </section>
      </div>

      <section className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Emprendedor / productor</th>
              <th className="px-4 py-3">Cat.</th>
              <th className="px-4 py-3 text-right">Monto</th>
              <th className="px-4 py-3 text-right">TNA</th>
              <th className="px-4 py-3 text-right">Plazo</th>
              <th className="px-4 py-3 text-right">Cuota estimada</th>
              <th className="px-4 py-3 text-right">Interés total</th>
              <th className="px-4 py-3"><span className="sr-only">Mapa</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {aprobadas.map((r) => (
              <tr key={r.solicitud_id} className="hover:bg-campo-50/50">
                <td className="px-4 py-3">
                  <Link href={`/banco/solicitud/${r.solicitud_id}`} className="font-medium text-stone-900 hover:text-campo-700">{r.emprendedor}</Link>
                  <p className="text-stone-500">{r.proyecto}</p>
                </td>
                <td className="px-4 py-3"><CategoriaBadge categoria={r.categoria} /></td>
                <td className="px-4 py-3 text-right tabular-nums">{pesos(Number(r.monto))}</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.tasa}%</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.plazoAprobado} m</td>
                <td className="px-4 py-3 text-right tabular-nums">{pesos(Math.round(r.cuota))}</td>
                <td className="px-4 py-3 text-right tabular-nums text-campo-700">{pesos(Math.round(r.interes))}</td>
                <td className="px-2 py-3 text-right"><VerEnMapa solicitudId={r.solicitud_id} /></td>
              </tr>
            ))}
            {aprobadas.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-stone-500">Todavía no aprobaste ningún crédito.</td></tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Kpi({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <p className="text-sm text-stone-500">{titulo}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{valor}</p>
      <p className="text-xs text-stone-400">{detalle}</p>
    </div>
  );
}

const EN_EVALUACION: EstadoSolicitud[] = ["pendiente", "en_revision", "info_requerida"];

/* eslint-disable @typescript-eslint/no-explicit-any */
function lotesDeCartera(lotes: any[], filas: FilaRanking[]): LoteCartera[] {
  const out: LoteCartera[] = [];
  for (const l of lotes.filter(esLoteVisible)) {
    const pro = Array.isArray(l.solicitudes) ? l.solicitudes[0] : l.solicitudes;
    const sol = pro?.solicitudes?.[0];
    const fila = filas.find((f) => f.solicitud_id === sol?.id);
    const tipo = sol?.estado === "aprobada" ? "cartera" : EN_EVALUACION.includes(sol?.estado) ? "evaluacion" : null;
    const anillo = l.poligono?.coordinates?.[0] ?? null;
    if (!tipo || !fila || (!anillo && (l.lat == null || l.lng == null))) continue;
    const a = [...(l.lote_analisis ?? [])].sort((x: any, y: any) => y.created_at.localeCompare(x.created_at))[0];
    out.push({
      id: l.id,
      nombre: l.nombre,
      hectareas: Number(l.hectareas),
      anillo,
      lat: l.lat == null ? null : Number(l.lat),
      lng: l.lng == null ? null : Number(l.lng),
      tipo,
      solicitudId: fila.solicitud_id,
      productor: fila.emprendedor,
      proyecto: fila.proyecto,
      provincia: l.provincia ?? null,
      score: fila.score,
      categoria: fila.categoria,
      monto: Number(fila.monto),
      verificado: l.estado_verificacion,
      satelite: a ? `${a.cultivo_detectado ?? "sin dato"}${a.coincide_declarado == null ? "" : a.coincide_declarado ? " · coincide con lo declarado" : " · NO coincide con lo declarado"}` : null,
    });
  }
  return out.sort((a, b) => (a.tipo === b.tipo ? (b.score ?? 0) - (a.score ?? 0) : a.tipo === "cartera" ? -1 : 1));
}
