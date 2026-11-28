import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACTIVIDADES, ESTADO_BARRA, ESTADO_SOLICITUD, millones, pesos } from "@/lib/format";
import { CategoriaBadge } from "@/components/Badges";
import type { EstadoSolicitud, FilaRanking } from "@/lib/types";
import { MapaMisLotes, type LoteMapa } from "@/components/satelital/MapaMisLotes";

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
    supabase.from("lotes").select("id, nombre, hectareas, estado_verificacion, poligono, lat, lng, proyectos(nombre, emprendedores(nombre), solicitudes(id, estado))"),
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
      <MapaCartera lotes={(lotesDb ?? []) as any[]} />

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
              </tr>
            ))}
            {aprobadas.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-stone-500">Todavía no aprobaste ningún crédito.</td></tr>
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
function MapaCartera({ lotes }: { lotes: any[] }) {
  const datos = lotes
    .map((l) => {
      const pro = Array.isArray(l.proyectos) ? l.proyectos[0] : l.proyectos;
      const sol = pro?.solicitudes?.[0];
      const emp = Array.isArray(pro?.emprendedores) ? pro.emprendedores[0] : pro?.emprendedores;
      const tipo = sol?.estado === "aprobada" ? "cartera" : EN_EVALUACION.includes(sol?.estado) ? "evaluacion" : null;
      return {
        tipo,
        lote: {
          id: l.id,
          nombre: l.nombre,
          hectareas: Number(l.hectareas),
          estado: l.estado_verificacion,
          anillo: l.poligono?.coordinates?.[0] ?? null,
          lat: l.lat == null ? null : Number(l.lat),
          lng: l.lng == null ? null : Number(l.lng),
          color: tipo === "cartera" ? "#10b981" : "#0ea5e9",
          detalle: `${emp?.nombre ?? ""} · ${tipo === "cartera" ? "En tu cartera" : "En evaluación"}`,
        } as LoteMapa,
      };
    })
    .filter((d) => d.tipo && (d.lote.anillo?.length || (d.lote.lat != null && d.lote.lng != null)));
  const cartera = datos.filter((d) => d.tipo === "cartera");
  const evaluacion = datos.filter((d) => d.tipo === "evaluacion");
  const ha = (xs: typeof datos) => xs.reduce((s, d) => s + d.lote.hectareas, 0).toLocaleString("es-AR");

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold text-stone-900">Dónde está tu plata</h2>
          <p className="text-sm text-stone-500">Los lotes que ya financiaste y los que estás evaluando, sobre imagen satelital.</p>
        </div>
        <div className="flex flex-wrap gap-4 text-sm text-stone-600">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> En tu cartera · {cartera.length} lote(s) · {ha(cartera)} ha</span>
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-sky-500" /> En evaluación · {evaluacion.length} lote(s) · {ha(evaluacion)} ha</span>
        </div>
      </div>
      <div className="mt-4">
        <MapaMisLotes lotes={datos.map((d) => d.lote)} alto={380} etiqueta="Mapa de los lotes de la cartera" />
      </div>
    </section>
  );
}
