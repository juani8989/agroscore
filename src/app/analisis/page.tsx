import { Suspense } from "react";
import Link from "next/link";
import { ChipAnalizado, ChipRiesgo } from "@/components/satelital/Estado";
import { Panorama } from "@/components/satelital/Ubicacion";
import { lotesDemo, resultados } from "@/lib/satelital/lotesDemo";
import { nombreCultivo } from "@/lib/satelital/fenologia";
import { Waves } from "lucide-react";

export const metadata = { title: "Análisis satelital · AgroScore" };

export default function AnalisisIndex() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-stone-200/60" />}>
      <Indice />
    </Suspense>
  );
}

async function Indice() {
  const [lotes, hechos] = await Promise.all([lotesDemo(), resultados()]);
  const porId = new Map(hechos.map((r) => [r.id, r]));
  const enso = hechos[0]?.clima.enso;
  const analizados = lotes.filter((l) => porId.has(l.id));
  const pendientes = lotes.filter((l) => !porId.has(l.id));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-stone-900">Análisis satelital de lotes</h1>
          <p className="mt-1 max-w-2xl text-stone-600">
            Qué se cultiva, cómo crece, cuánta agua tiene y qué tan expuesto está a inundarse cada lote, con imágenes
            Sentinel, relieve y clima.
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-right">
          <p className="text-3xl font-semibold tabular-nums text-stone-900">
            {analizados.length}
            <span className="text-lg text-stone-400"> / {lotes.length}</span>
          </p>
          <p className="text-xs text-stone-500">lotes analizados</p>
        </div>
      </div>

      {enso && (
        <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-orange-200 bg-orange-50 p-5">
          <div className="text-orange-600" aria-hidden>
            <Waves className="h-10 w-10" />
          </div>
          <div className="flex-1">
            <p className="text-sm font-medium text-orange-900">Contexto climático</p>
            <p className="text-lg font-semibold text-stone-900">
              El {enso.fase === "niño" ? "Niño" : enso.fase === "niña" ? "Niña" : "ENSO neutral"} {enso.intensidad ?? ""} · ONI{" "}
              {enso.oni > 0 ? "+" : ""}
              {enso.oni} ({enso.trimestre})
            </p>
            <p className="text-sm text-stone-600">
              Lluvias por encima de lo normal esperadas en primavera-verano sobre el Litoral, NEA y región pampeana. Sube el riesgo de anegamiento en bajos y lotes con poca pendiente.
            </p>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-stone-900">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Lotes analizados ({analizados.length})
        </h2>
        {analizados.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-stone-500">
            Todavía no hay lotes analizados. Correr <code className="rounded bg-stone-100 px-1">npm run analizar -- &lt;lote&gt; --guardar</code>.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {analizados.map((l) => {
              const r = porId.get(l.id)!;
              return (
                <Link
                  key={l.id}
                  href={`/analisis/${l.id}`}
                  className="group overflow-hidden rounded-2xl border-2 border-emerald-600/30 bg-white transition hover:border-emerald-600 hover:shadow-sm"
                >
                  <div className="max-h-40 overflow-hidden">
                    <Panorama r={r} compacto />
                  </div>
                  <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <ChipAnalizado fecha={r.fecha} />
                    <ChipRiesgo nivel={r.riesgo.categoria} puntaje={r.riesgo.puntaje} />
                  </div>
                  <h3 className="mt-3 text-lg font-semibold text-stone-900 group-hover:text-campo-700">{l.nombre}</h3>
                  <p className="text-sm text-stone-500">
                    {l.localidad}, {l.provincia} · {l.hectareas.toLocaleString("es-AR")} ha
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-stone-100 pt-4 text-sm">
                    <div>
                      <dt className="text-xs text-stone-500">Cultivo detectado</dt>
                      <dd className="font-medium text-stone-900">{nombreCultivo(r.satelite?.fenologia?.clase)}{r.satelite?.fenologia?.coincideConDeclarado === false && <span className="text-red-700"> ≠ declarado</span>}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">NDVI actual</dt>
                      <dd className="font-medium tabular-nums text-stone-900">
                        {r.satelite ? `${r.satelite.crecimiento.ndviActual} · ${r.satelite.crecimiento.estado}` : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">Suelo</dt>
                      <dd className="font-medium tabular-nums text-stone-900">{Math.round(r.clima.saturacion * 100)}% saturado</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">Alertas</dt>
                      <dd className="font-medium text-stone-900">{r.alertas.length || "Ninguna"}</dd>
                    </div>
                  </dl>
                  <p className="mt-4 text-sm font-medium text-campo-700">Ver tablero →</p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-stone-500">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-dashed border-stone-400" /> Sin analizar ({pendientes.length})
        </h2>
        <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-stone-50 text-left text-xs text-stone-500">
              <tr>
                <th className="px-4 py-2 font-medium">Lote</th>
                <th className="hidden px-4 py-2 font-medium sm:table-cell">Proyecto</th>
                <th className="px-4 py-2 font-medium">Zona</th>
                <th className="px-4 py-2 text-right font-medium">Superficie</th>
                <th className="px-4 py-2 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-stone-500">
              {pendientes.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2.5">{l.nombre}</td>
                  <td className="hidden px-4 py-2.5 sm:table-cell">{l.proyecto}</td>
                  <td className="px-4 py-2.5">{l.provincia}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{l.hectareas.toLocaleString("es-AR")} ha</td>
                  <td className="px-4 py-2.5">
                    <ChipAnalizado fecha={null} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
