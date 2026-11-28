import { Suspense } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACTIVIDADES, millones, pesos } from "@/lib/format";
import { CategoriaBadge, EstadoBadge, ScoreBar } from "@/components/Badges";
import type { FilaRanking } from "@/lib/types";
import { TAMANIOS, tamanio, type Tamanio } from "@/lib/inversor";

export default function RankingPage({ searchParams }: PageProps<"/banco">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Ranking de solicitudes</h1>
        <p className="text-stone-500">
          Ordenadas por score. Entrá a cada una para ver su historia y constatar los datos.
        </p>
      </div>
      <Suspense fallback={<Esqueleto />}>
        <Ranking searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Filtros = { categoria?: string; actividad?: string; estado?: string; q?: string; tam?: string };

async function Ranking({ searchParams }: { searchParams: Promise<Filtros> }) {
  await requireBanco();
  const f = await searchParams;
  const supabase = await createClient();

  const { data: todas } = await supabase.from("ranking").select("*").order("score", { ascending: false, nullsFirst: false });
  const filas = (todas ?? []) as FilaRanking[];

  const visibles = filas.filter(
    (r) =>
      (!f.categoria || r.categoria === f.categoria) &&
      (!f.actividad || r.actividad === f.actividad) &&
      (!f.estado || r.estado === f.estado) &&
      (!f.tam || tamanio(r.hectareas == null ? null : Number(r.hectareas), Number(r.monto)) === f.tam) &&
      (!f.q || `${r.emprendedor} ${r.proyecto} ${r.provincia}`.toLowerCase().includes(f.q.toLowerCase())),
  );

  const montoTotal = filas.reduce((a, r) => a + Number(r.monto), 0);
  const promedio = filas.length ? Math.round(filas.reduce((a, r) => a + (r.score ?? 0), 0) / filas.length) : 0;
  const catA = filas.filter((r) => r.categoria === "A").length;
  const pendientes = filas.filter((r) => ["pendiente", "en_revision", "info_requerida"].includes(r.estado)).length;

  const select =
    "rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-campo-500";

  return (
    <>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi titulo="Solicitudes" valor={String(filas.length)} detalle={`${pendientes} por decidir`} />
        <Kpi titulo="Monto solicitado" valor={millones(montoTotal)} detalle="total de la cartera" />
        <Kpi titulo="Score promedio" valor={String(promedio)} detalle="sobre 1000" />
        <Kpi titulo="Categoría A" valor={String(catA)} detalle={`${filas.length ? Math.round((catA / filas.length) * 100) : 0}% de la cartera`} />
      </div>

      <form className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white p-3">
        <input name="q" defaultValue={f.q} placeholder="Buscar productor o proyecto" className={`${select} min-w-64 flex-1`} />
        <select name="categoria" defaultValue={f.categoria ?? ""} className={select}>
          <option value="">Todas las categorías</option>
          {["A", "B", "C", "D"].map((c) => (
            <option key={c} value={c}>Categoría {c}</option>
          ))}
        </select>
        <select name="actividad" defaultValue={f.actividad ?? ""} className={select}>
          <option value="">Todas las actividades</option>
          {Object.entries(ACTIVIDADES).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select name="estado" defaultValue={f.estado ?? ""} className={select}>
          <option value="">Todos los estados</option>
          <option value="pendiente">Pendiente</option>
          <option value="en_revision">En revisión</option>
          <option value="info_requerida">Info requerida</option>
          <option value="aprobada">Aprobada</option>
          <option value="rechazada">Rechazada</option>
        </select>
        <select name="tam" defaultValue={f.tam ?? ""} className={select}>
          <option value="">Todos los tamaños</option>
          {(Object.keys(TAMANIOS) as Tamanio[]).map((t) => (
            <option key={t} value={t}>{TAMANIOS[t].label} ({TAMANIOS[t].detalle})</option>
          ))}
        </select>
        <button className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium text-white hover:bg-sky-800">Filtrar</button>
        {(f.q || f.categoria || f.actividad || f.estado || f.tam) && (
          <Link href="/banco" className="px-2 text-sm text-stone-500 hover:text-stone-800">Limpiar</Link>
        )}
      </form>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Emprendedor / productor</th>
              <th className="px-4 py-3">Actividad</th>
              <th className="px-4 py-3 text-right">Monto</th>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Cat.</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {visibles.map((r) => (
              <tr key={r.solicitud_id} className="hover:bg-campo-50/50">
                <td className="px-4 py-3 tabular-nums text-stone-400">{filas.indexOf(r) + 1}</td>
                <td className="px-4 py-3">
                  <p className="font-medium text-stone-900">{r.emprendedor}</p>
                  <p className="text-stone-500">{r.proyecto} · {r.provincia}</p>
                  {(() => { const t = tamanio(r.hectareas == null ? null : Number(r.hectareas), Number(r.monto)); return <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${TAMANIOS[t].className}`}>{TAMANIOS[t].label}</span>; })()}
                </td>
                <td className="px-4 py-3 text-stone-600">{ACTIVIDADES[r.actividad] ?? r.actividad}</td>
                <td className="px-4 py-3 text-right tabular-nums text-stone-900">
                  {pesos(Number(r.monto))}
                  <p className="text-xs text-stone-400">{r.plazo_meses} meses</p>
                </td>
                <td className="px-4 py-3"><ScoreBar score={r.score} /></td>
                <td className="px-4 py-3"><CategoriaBadge categoria={r.categoria} /></td>
                <td className="px-4 py-3"><EstadoBadge estado={r.estado} /></td>
                <td className="px-4 py-3 text-right">
                  <Link
                    href={`/banco/solicitud/${r.solicitud_id}`}
                    prefetch={true}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-stone-300 px-3 py-1.5 font-medium text-stone-700 hover:border-sky-600 hover:text-sky-700"
                  >
                    Ver <ChevronRight className="h-4 w-4" aria-hidden />
                  </Link>
                </td>
              </tr>
            ))}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-stone-500">No hay solicitudes con esos filtros.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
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

function Esqueleto() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-stone-200/60" />
        ))}
      </div>
      <div className="h-96 animate-pulse rounded-xl bg-stone-200/60" />
    </div>
  );
}
