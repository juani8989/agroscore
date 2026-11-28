import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BarraComponente, BarrasTiempo, COLOR, Comparacion, Leyenda, MapaGrilla, Medidor, SerieLinea } from "@/components/satelital/Graficos";
import { ChipAnalizado, ChipRiesgo } from "@/components/satelital/Estado";
import { Ubicacion } from "@/components/satelital/Ubicacion";
import { FILTROS_RGB, INDICES, type FiltroId } from "@/lib/satelital/indices";
import { type ResultadoGuardado } from "@/lib/satelital/lotesDemo";
import { resultado } from "@/lib/satelital/datosDemo";
import { CULTIVO, nombreCultivo, type Clase, type IconoCultivo } from "@/lib/satelital/fenologia";
import { equivalencias } from "@/lib/satelital/carbono";
import {
  Beef,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  CloudRain,
  Droplets,
  Earth,
  Grape,
  Leaf,
  Mountain,
  Repeat,
  Shovel,
  Sprout,
  TreePine,
  TriangleAlert,
  Waves,
  Wheat,
  XCircle,
  type LucideIcon,
} from "lucide-react";

const TABS = [
  { id: "resumen", label: "Resumen", icono: ClipboardList },
  { id: "vegetacion", label: "Vegetación y cultivo", icono: Sprout },
  { id: "agua", label: "Humedad y agua", icono: Droplets },
  { id: "terreno", label: "Terreno y escorrentía", icono: Mountain },
  { id: "clima", label: "Clima y El Niño", icono: CloudRain },
  { id: "riesgo", label: "Riesgo de inundación", icono: Waves },
  { id: "carbono", label: "Huella de carbono", icono: Earth },
] as const;

const ICONO_CULTIVO: Record<IconoCultivo, LucideIcon> = { Wheat, Sprout, Repeat, Beef, TreePine, Leaf, Grape, Shovel, Droplets, CircleHelp };

/** Nombre del cultivo precedido por su ícono. */
function CultivoConIcono({ clase }: { clase: Clase }) {
  const Icono = ICONO_CULTIVO[CULTIVO[clase].icono];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icono className="h-5 w-5 shrink-0 text-campo-600" aria-hidden />
      {nombreCultivo(clase)}
    </span>
  );
}
type TabId = (typeof TABS)[number]["id"];

export default function LotePage({ params, searchParams }: PageProps<"/analisis/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/analisis" className="text-sm text-stone-500 hover:text-campo-700">
        ← Todos los lotes
      </Link>
      <Suspense fallback={<div className="h-[600px] animate-pulse rounded-2xl bg-stone-200/60" />}>
        <Tablero params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Tablero({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const r = await resultado(id);
  if (!r) notFound();
  const tab: TabId = TABS.some((t) => t.id === sp.tab) ? (sp.tab as TabId) : "resumen";

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ChipAnalizado fecha={r.fecha} />
              {r.poligonoAproximado && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs text-amber-900">Área aproximada (sin polígono)</span>}
            </div>
            <h1 className="mt-2 text-2xl font-semibold text-stone-900">{r.lote.nombre}</h1>
            <p className="text-stone-600">{r.proyecto}</p>
            <p className="mt-1 text-sm text-stone-500">
              {r.lote.provincia} · {r.lote.hectareas.toLocaleString("es-AR")} ha declaradas · uso declarado: {r.lote.uso_actual ?? "—"}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-stone-500">Riesgo de inundación</p>
            <p className="font-mono text-4xl font-semibold tabular-nums text-stone-900">
              {r.riesgo.puntaje}
              <span className="text-base text-stone-400">/100</span>
            </p>
            <ChipRiesgo nivel={r.riesgo.categoria} grande />
          </div>
        </div>
      </section>

      {/* Pestañas */}
      <nav className="-mx-1 flex gap-1 overflow-x-auto pb-1" aria-label="Tópicos de análisis">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/analisis/${id}?tab=${t.id}`}
            scroll={false}
            aria-current={t.id === tab ? "page" : undefined}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium ${
              t.id === tab ? "bg-stone-900 text-white" : "bg-white text-stone-600 ring-1 ring-stone-200 hover:bg-stone-100"
            }`}
          >
            <t.icono className="h-4 w-4 shrink-0" aria-hidden /> {t.label}
          </Link>
        ))}
      </nav>

      {tab === "resumen" && <Resumen r={r} />}
      {tab === "vegetacion" && <Vegetacion r={r} />}
      {tab === "agua" && <Agua r={r} />}
      {tab === "terreno" && <Terreno r={r} />}
      {tab === "clima" && <Clima r={r} />}
      {tab === "riesgo" && <Riesgo r={r} />}
      {tab === "carbono" && <Carbono r={r} />}

      <p className="text-xs text-stone-400">
        Modelo {r.version} · análisis del {r.fecha} · {r.satelite ? `${r.satelite.observaciones} fechas Sentinel-2 despejadas` : "sin datos Sentinel"}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- piezas comunes
function Tarjeta({ titulo, subtitulo, children, className = "" }: { titulo: string; subtitulo?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-stone-200 bg-white p-5 ${className}`}>
      <h2 className="font-semibold text-stone-900">{titulo}</h2>
      {subtitulo && <p className="text-xs text-stone-500">{subtitulo}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Kpi({ label, valor, detalle }: { label: string; valor: React.ReactNode; detalle?: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4">
      <p className="text-xs text-stone-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-stone-500">{detalle}</p>}
    </div>
  );
}

function SinSatelite() {
  return <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-stone-500">Este análisis no tiene datos Sentinel (faltaban credenciales de Copernicus al correrlo).</p>;
}

function Imagenes({ r, filtros }: { r: ResultadoGuardado; filtros: FiltroId[] }) {
  const hay = filtros.filter((f) => r.imagenes.includes(f));
  if (!hay.length) return null;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {hay.map((f) => (
        <figure key={f} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/analisis/${r.id}/${f}.png`} alt={`${FILTROS_RGB[f].nombre} del lote ${r.lote.nombre}`} className="aspect-square w-full bg-stone-100 object-cover" />
          <figcaption className="p-3">
            <p className="text-sm font-medium text-stone-900">{FILTROS_RGB[f].nombre}</p>
            <p className="text-xs text-stone-500">{FILTROS_RGB[f].descripcion}</p>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Si el contorno declarado y las parcelas catastrales difieren en superficie más de un 5%. */
function alertaContorno(r: ResultadoGuardado): { nivel: "alta" | "media"; texto: string } | null {
  if (!r.catastro?.disponible || !r.catastro.parcelas.length) return null;
  const haCatastro = r.catastro.parcelas.reduce((s, p) => s + p.superficieHa, 0);
  const haDeclarado = r.haPoligono;
  const dif = (haDeclarado - haCatastro) / haCatastro;
  if (Math.abs(dif) <= 0.05) return null;
  const f = (x: number) => x.toLocaleString("es-AR", { maximumFractionDigits: 1 });
  return {
    nivel: Math.abs(dif) > 0.2 ? "alta" : "media",
    texto: `El terreno declarado (${f(haDeclarado)} ha) es ${Math.round(Math.abs(dif) * 100)}% ${dif < 0 ? "menor" : "mayor"} que las ${r.catastro.parcelas.length} parcelas catastrales que ocupa (${f(haCatastro)} ha). Pedir aclaración: ¿usa sólo parte de las parcelas o el contorno está mal dibujado?`,
  };
}

function Alertas({ r }: { r: ResultadoGuardado }) {
  const contorno = alertaContorno(r);
  const alertas = contorno ? [contorno, ...r.alertas] : r.alertas;
  if (!alertas.length)
    return (
      <p className="inline-flex items-center gap-1.5 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden /> Sin alertas.
      </p>
    );
  return (
    <ul className="space-y-2">
      {alertas.map((a) => (
        <li key={a.texto} className={`flex gap-2 rounded-lg px-3 py-2 text-sm ring-1 ${a.nivel === "alta" ? "bg-red-50 text-red-800 ring-red-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
          {a.nivel === "alta" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> : <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
          {a.texto}
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- 1. Resumen
function Resumen({ r }: { r: ResultadoGuardado }) {
  const s = r.satelite;
  return (
    <div className="space-y-6">
      <Ubicacion r={r} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Cultivo detectado" valor={s?.fenologia ? <CultivoConIcono clase={s.fenologia.clase} /> : "—"} detalle={s?.fenologia ? (s.fenologia.coincideConDeclarado ? "✓ coincide con lo declarado" : "✗ no coincide con lo declarado") : undefined} />
        <Kpi label="Vigor (NDVI hoy)" valor={s ? String(s.crecimiento.ndviActual) : "—"} detalle={s ? `${s.crecimiento.estado}${s.crecimiento.anomalia != null ? ` · ${s.crecimiento.anomalia >= 0 ? "+" : ""}${s.crecimiento.anomalia} vs año anterior` : ""}` : undefined} />
        <Kpi label="Humedad del suelo" valor={`${Math.round(r.clima.saturacion * 100)}%`} detalle="de saturación (0-81 cm)" />
        <Kpi label="Pendiente media" valor={`${r.terreno.pendienteMedia}%`} detalle={`escorrentía ${r.terreno.escorrentia}`} />
      </div>
      {r.huella && (
        <Link href={`/analisis/${r.id}?tab=carbono`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm hover:bg-stone-50">
          <span>
            <Earth className="mr-1.5 inline-block h-4 w-4 -translate-y-px align-middle text-campo-600" aria-hidden />
            Huella de carbono estimada:{" "}
            <strong>
              {r.huella.totalTco2e < 0 ? "captura " : ""}
              {Math.abs(r.huella.totalTco2e).toLocaleString("es-AR")} t CO2e/año
            </strong>{" "}
            <span className="text-stone-500">({r.huella.porHa} t/ha · {r.huella.sistema})</span>
          </span>
          <span className="text-campo-700">Ver detalle →</span>
        </Link>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <Tarjeta titulo="Alertas para el banco">
          <Alertas r={r} />
        </Tarjeta>
        <Tarjeta titulo="Riesgo de inundación" subtitulo="0 = sin riesgo · 100 = máximo">
          <Medidor valor={r.riesgo.puntaje} />
          <ul className="mt-3 space-y-1 text-sm text-stone-700">
            {r.riesgo.factores.slice(0, 3).map((f) => (
              <li key={f.texto}>• {f.texto}</li>
            ))}
          </ul>
        </Tarjeta>
      </div>
      <Imagenes r={r} filtros={["color_real", "ndvi", "agua"]} />
    </div>
  );
}

// ---------------------------------------------------------------- 2. Vegetación
function Vegetacion({ r }: { r: ResultadoGuardado }) {
  const s = r.satelite;
  if (!s) return <SinSatelite />;
  const ndvi = s.serie.map((p) => ({ fecha: p.fecha, valor: p.ndvi }));
  const ndre = s.serie.filter((p) => p.ndre != null).map((p) => ({ fecha: p.fecha, valor: p.ndre! }));
  const f = s.fenologia;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Cultivo detectado" valor={f ? <CultivoConIcono clase={f.clase} /> : "—"} detalle={f ? `confianza ${f.confianza}` : "faltan fechas"} />
        <Kpi label="Declarado" valor={r.lote.uso_actual ?? "—"} detalle={f?.coincideConDeclarado == null ? undefined : f.coincideConDeclarado ? "✓ coincide" : "✗ no coincide"} />
        <Kpi label="NDVI máximo" valor={f ? String(f.ndviMax) : "—"} detalle={f ? `pico en mes ${f.mesPico}` : undefined} />
        <Kpi label="Tendencia 30 días" valor={`${s.crecimiento.tendencia30d >= 0 ? "+" : ""}${s.crecimiento.tendencia30d}`} detalle={s.crecimiento.estado} />
      </div>
      {f && <QueVeElSatelite clase={f.clase} declarado={r.lote.uso_actual} coincide={f.coincideConDeclarado} />}
      <Tarjeta titulo="Curva de vigor (NDVI) del último año" subtitulo={`${INDICES.NDVI.formula} · cada punto es una fecha despejada de Sentinel-2`}>
        <SerieLinea
          titulo="NDVI"
          puntos={ndvi}
          min={0}
          max={1}
          destacar={(f?.picos ?? []).map((p) => ({ fecha: p.fecha, label: `pico ${p.ndvi}` }))}
          bandas={[
            { desde: 0, hasta: 0.2, label: "suelo desnudo / agua", color: "#a8a29e" },
            { desde: 0.6, hasta: 1, label: "cultivo pleno", color: "#0ca30c" },
          ]}
        />
        {f && <p className="mt-2 text-sm text-stone-600">{f.explicacion}</p>}
      </Tarjeta>
      {ndre.length > 0 && (
        <Tarjeta titulo="Clorofila / nitrógeno (NDRE)" subtitulo={`${INDICES.NDRE.formula} · ${INDICES.NDRE.lectura}`}>
          <SerieLinea titulo="NDRE" puntos={ndre} min={0} max={0.6} alto={150} />
        </Tarjeta>
      )}
      <Imagenes r={r} filtros={["color_real", "falso_color", "ndvi"]} />
      <TablaDatos r={r} />
    </div>
  );
}

function QueVeElSatelite({ clase, declarado, coincide }: { clase: Clase; declarado: string | null; coincide: boolean | null }) {
  const c = CULTIVO[clase];
  return (
    <section className={`rounded-2xl border p-5 ${coincide === false ? "border-red-200 bg-red-50/60" : "border-emerald-200 bg-emerald-50/50"}`}>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
        <div>
          <p className="text-xs text-stone-500">El productor declaró</p>
          <p className="text-lg font-semibold text-stone-900">{declarado ?? "—"}</p>
        </div>
        <p className="text-2xl font-semibold text-center" aria-label={coincide === false ? "no coincide" : "coincide"}>
          {coincide === false ? "≠" : coincide ? "=" : "?"}
        </p>
        <div>
          <p className="text-xs text-stone-500">El satélite ve</p>
          <p className="text-lg font-semibold text-stone-900">
            <CultivoConIcono clase={clase} />
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm text-stone-700">{c.explicacion}</p>
      <p className={`mt-2 text-sm font-medium ${coincide === false ? "text-red-800" : "text-emerald-800"}`}>
        {coincide === false
          ? "No coincide: el banco debería pedir una aclaración. Resta puntos en el score de financiación."
          : coincide
            ? "Coincide: el uso del lote queda constatado por satélite y suma respaldo en el score."
            : "Sin dato declarado para comparar."}
      </p>
    </section>
  );
}

// ---------------------------------------------------------------- 3. Agua
function Agua({ r }: { r: ResultadoGuardado }) {
  const s = r.satelite;
  const c = r.clima;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Suelo 9-27 cm" valor={`${c.humedadSuelo.toFixed(2)} m³/m³`} detalle="humedad volumétrica" />
        <Kpi label="Suelo 27-81 cm" valor={`${c.humedadSueloProfunda.toFixed(2)} m³/m³`} detalle="reserva profunda" />
        <Kpi label="Agua en la planta (NDMI)" valor={s?.crecimiento.ndmiActual != null ? String(s.crecimiento.ndmiActual) : "—"} detalle={INDICES.NDMI.lectura.split("·")[0]} />
        <Kpi label="Lote con agua hoy" valor={s ? `${s.crecimiento.aguaPctActual}%` : "—"} detalle="Sentinel-2 (MNDWI)" />
      </div>
      <Tarjeta titulo="Saturación del suelo" subtitulo="Humedad actual relativa a un suelo saturado (0,45 m³/m³)">
        <div className="h-4 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full" style={{ width: `${Math.round(c.saturacion * 100)}%`, background: COLOR.serie }} />
        </div>
        <p className="mt-2 text-sm text-stone-700">
          <strong>{Math.round(c.saturacion * 100)}%</strong> · {c.saturacion > 0.8 ? "suelo casi saturado: una lluvia fuerte se convierte en escurrimiento o anegamiento" : c.saturacion > 0.6 ? "suelo húmedo, con poca capacidad de absorber más agua" : "el suelo todavía puede absorber lluvia"}
        </p>
      </Tarjeta>
      {s && (
        <>
          <Tarjeta titulo="Agua en la vegetación (NDMI)" subtitulo={`${INDICES.NDMI.formula} · ${INDICES.NDMI.lectura}`}>
            <SerieLinea
              titulo="NDMI"
              puntos={s.serie.filter((p) => p.ndmi != null).map((p) => ({ fecha: p.fecha, valor: p.ndmi! }))}
              min={-0.4}
              max={0.6}
              alto={170}
              bandas={[{ desde: -0.4, hasta: 0, label: "estrés hídrico", color: "#ec835a" }]}
            />
          </Tarjeta>
          <Tarjeta titulo="Anegamiento detectado por radar (Sentinel-1)" subtitulo="% del lote con agua libre en cada pasada · el radar ve a través de las nubes">
            <BarrasTiempo titulo="Agua por radar" puntos={s.serieRadar.map((p) => ({ fecha: p.fecha, valor: p.aguaPct }))} max={Math.max(10, ...s.serieRadar.map((p) => Math.ceil(p.aguaPct)))} unidad="%" umbral={{ valor: 5, label: "umbral de anegamiento (5%)" }} />
            {s.historialAgua && (
              <p className="mt-2 text-sm text-stone-600">
                Agua en {s.historialAgua.fechasConAgua} de {s.historialAgua.fechas} pasadas · máximo {Math.round(s.historialAgua.maxPctAnegado)}% del lote.
              </p>
            )}
          </Tarjeta>
        </>
      )}
      <Imagenes r={r} filtros={["ndmi", "agua"]} />
    </div>
  );
}

// ---------------------------------------------------------------- 4. Terreno
function Terreno({ r }: { r: ResultadoGuardado }) {
  const t = r.terreno;
  const g = t.grilla;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Altura sobre el drenaje (HAND)" valor={`${t.hand} m`} detalle={t.hand < 2 ? "zona inundable" : t.hand < 5 ? "expuesto en lluvias extremas" : "alto respecto del drenaje"} />
        <Kpi label="Pendiente" valor={`${t.pendienteMedia}%`} detalle={`máx ${t.pendienteMax}% · escorrentía ${t.escorrentia}`} />
        <Kpi label="Cuenca de aporte" valor={`${t.cuencaAporteHa.toLocaleString("es-AR")} ha`} detalle="vecinas que escurren hacia el lote" />
        <Kpi label="Bajo sin salida" valor={t.esBajoSinSalida ? "Sí" : "No"} detalle={`TWI ${t.twi} · posición ${Math.round(t.posicionRelativa * 100)}% del relieve`} />
      </div>
      {g && (
        <div className="grid gap-6 md:grid-cols-2">
          <Tarjeta titulo="Relieve del entorno" subtitulo={`Elevación (m) · celdas de ~${t.celdaM} m · más oscuro = más bajo`}>
            <MapaGrilla titulo="Relieve" n={g.n} valores={g.z} lote={g.lote} unidad=" m" />
          </Tarjeta>
          <Tarjeta titulo="Altura sobre el drenaje (HAND)" subtitulo="Cuánto más alto está cada punto que el cauce o bajo más cercano · más oscuro = más inundable">
            <MapaGrilla titulo="HAND" n={g.n} valores={g.hand} lote={g.lote} unidad=" m" />
          </Tarjeta>
        </div>
      )}
      <Tarjeta titulo="Cómo leerlo">
        <ul className="space-y-1.5 text-sm text-stone-700">
          <li>• <strong>Pendiente &lt; 0,5%</strong>: el agua se queda (anegamiento). <strong>0,5-3%</strong>: escurre. <strong>&gt; 3%</strong>: escurre rápido (erosión).</li>
          <li>• <strong>HAND &lt; 2 m</strong>: el lote está casi al nivel del drenaje; se inunda cuando el cauce desborda.</li>
          <li>• <strong>Cuenca de aporte</strong> grande respecto del lote: recibe agua de los vecinos en lluvias intensas.</li>
          <li>• Relieve: Copernicus DEM 90 m (1 m de precisión vertical). Bajos pequeños pueden no verse; el radar los confirma.</li>
        </ul>
      </Tarjeta>
    </div>
  );
}

// ---------------------------------------------------------------- 5. Clima
function Clima({ r }: { r: ResultadoGuardado }) {
  const c = r.clima;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="El Niño (ONI)" valor={`${c.enso.oni > 0 ? "+" : ""}${c.enso.oni}`} detalle={`${c.enso.fase} ${c.enso.intensidad ?? ""} · ${c.enso.trimestre}`} />
        <Kpi label="Lluvia últimos 90 días" valor={`${c.lluvia90d} mm`} detalle={`normal ${c.lluvia90dNormal} mm (x${c.anomalia90d})`} />
        <Kpi label="Pronóstico 16 días" valor={`${c.lluvia16dPronostico} mm`} detalle="Open-Meteo" />
        <Kpi label="Prob. lluvias sobre lo normal" valor={Number.isFinite(c.probLluviaSobreNormal) ? `${c.probLluviaSobreNormal}%` : "—"} detalle="próximos 3 meses · ECMWF" />
      </div>
      <Tarjeta titulo="Lluvia: este año vs lo normal" subtitulo="Normal = promedio 2016-2025 para el mismo período (ERA5)">
        <Comparacion
          unidad="mm"
          filas={[
            { label: "Últimos 90 días", valor: c.lluvia90d, normal: c.lluvia90dNormal },
            ...(Number.isFinite(c.lluvia90dEstacional) ? [{ label: "Próximos 90 días (pronóstico estacional)", valor: c.lluvia90dEstacional, normal: c.lluvia90dEstacionalNormal }] : []),
          ]}
        />
        <p className="mt-3 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
          <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
          El pronóstico estacional se compara contra la normal de ERA5, no contra el histórico del propio modelo: tiende a exagerar la anomalía. Leerlo como tendencia, no como milímetros exactos.
        </p>
      </Tarjeta>
      <Tarjeta titulo="El Niño y esta zona">
        <p className="text-sm text-stone-700">
          Con El Niño, la región pampeana, el Litoral y el NEA suelen recibir lluvias por encima de lo normal en primavera y verano. La sensibilidad varía por provincia (Entre Ríos y Corrientes la más alta; Cuyo y Patagonia casi nula). Para <strong>{r.lote.provincia}</strong>, el modelo pondera el efecto con la sensibilidad de la provincia.
        </p>
      </Tarjeta>
    </div>
  );
}

// ---------------------------------------------------------------- 6. Riesgo
function Riesgo({ r }: { r: ResultadoGuardado }) {
  const k = r.riesgo.componentes;
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Tarjeta titulo="Puntaje de riesgo" subtitulo="< 25 bajo · < 50 medio · < 70 alto · ≥ 70 muy alto">
          <p className="font-mono text-6xl font-semibold tabular-nums text-stone-900">
            {r.riesgo.puntaje}
            <span className="text-xl text-stone-400">/100</span>
          </p>
          <div className="mt-2">
            <ChipRiesgo nivel={r.riesgo.categoria} grande />
          </div>
          <div className="mt-5">
            <Medidor valor={r.riesgo.puntaje} />
          </div>
          <p className="mt-3 text-sm text-stone-600">
            Se usa como <strong>riesgo hídrico {r.riesgoHidrico}</strong> del lote en el score.
          </p>
        </Tarjeta>
        <Tarjeta titulo="De dónde sale" subtitulo={k.historial == null ? "60% terreno + 40% clima (sin historial satelital)" : "45% terreno + 25% historial satelital + 30% clima"}>
          <div className="space-y-4">
            <BarraComponente label="Terreno" valor={k.terreno} detalle="HAND, posición en el relieve, bajos sin salida, pendiente y cuenca de aporte" />
            <BarraComponente label="Historial satelital" valor={k.historial} detalle="Con qué frecuencia el radar vio agua en el lote (3 años)" />
            <BarraComponente label="Clima" valor={k.clima} detalle="Saturación del suelo, lluvia vs normal, pronóstico estacional y El Niño" />
          </div>
        </Tarjeta>
      </div>
      <Tarjeta titulo="Factores que explican el riesgo">
        {r.riesgo.factores.length === 0 ? (
          <p className="text-sm text-stone-500">Ningún factor relevante.</p>
        ) : (
          <ul className="space-y-2">
            {r.riesgo.factores.map((f) => (
              <li key={f.texto} className="flex items-start gap-3 text-sm">
                <span className={`mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${f.peso === "alto" ? "bg-red-100 text-red-800" : f.peso === "medio" ? "bg-amber-100 text-amber-900" : "bg-stone-100 text-stone-600"}`}>{f.peso}</span>
                <span className="text-stone-800">{f.texto}</span>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>
      <Tarjeta titulo="Alertas">
        <Alertas r={r} />
      </Tarjeta>
    </div>
  );
}

// ---------------------------------------------------------------- 7. Huella de carbono
function Carbono({ r }: { r: ResultadoGuardado }) {
  const h = r.huella;
  if (!h) return <p className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-stone-500">Sin estimación de huella para este lote.</p>;
  const captura = h.totalTco2e < 0;
  const eq = equivalencias(h.totalTco2e);
  const max = Math.max(...h.desglose.map((d) => Math.abs(d.tco2e)), 1);
  const color = { captura: "text-emerald-700", bajo: "text-emerald-700", medio: "text-amber-700", alto: "text-red-700" }[h.nivel];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label={captura ? "Captura neta por año" : "Emisiones por año"} valor={`${Math.abs(h.totalTco2e).toLocaleString("es-AR")} t CO2e`} detalle={h.sistema} />
        <Kpi label="Por hectárea" valor={`${h.porHa} t CO2e`} detalle={`${h.hectareas.toLocaleString("es-AR")} ha`} />
        <Kpi label="Por unidad producida" valor={h.intensidad ? String(h.intensidad.valor).replace(".", ",") : "—"} detalle={h.intensidad?.unidad ?? "no aplica"} />
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">Nivel</p>
          <p className={`mt-1 text-2xl font-semibold ${color}`}>{h.nivel === "captura" ? (
              <span className="inline-flex items-center gap-1.5">
                <Sprout className="h-5 w-5 shrink-0" aria-hidden /> Captura CO2
              </span>
            ) : (
              { bajo: "● Bajo", medio: "▲ Medio", alto: "◆ Alto" }[h.nivel]
            )}</p>
          <p className="mt-0.5 text-xs text-stone-500">por hectárea, vs otros sistemas</p>
        </div>
      </div>
      <Tarjeta titulo={captura ? "De dónde sale la captura" : "De dónde salen las emisiones"} subtitulo="t CO2e por año · estimación IPCC 2019 Nivel 1 (± 40%)">
        <ul className="space-y-3">
          {h.desglose.map((d) => (
            <li key={d.fuente}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-stone-700">{d.fuente}</span>
                <span className={`font-mono tabular-nums ${d.tco2e < 0 ? "text-emerald-700" : "text-stone-900"}`}>
                  {d.tco2e > 0 ? "+" : ""}
                  {d.tco2e.toLocaleString("es-AR")}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                <div className="h-full rounded-full" style={{ width: `${(Math.abs(d.tco2e) / max) * 100}%`, background: d.tco2e < 0 ? "#0ca30c" : "#eb6834" }} />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3">
          <Leyenda items={[{ color: "#eb6834", label: "Emite" }, { color: "#0ca30c", label: "Captura" }]} />
        </div>
      </Tarjeta>
      <div className="grid gap-6 md:grid-cols-2">
        <Tarjeta titulo="Para dimensionarlo">
          <p className="text-sm text-stone-700">
            {captura ? "Captura" : "Emite"} por año lo mismo que <strong>{eq.autos.toLocaleString("es-AR")} autos</strong> en un año, o el consumo eléctrico de{" "}
            <strong>{eq.hogares.toLocaleString("es-AR")} hogares</strong>.
          </p>
          <p className="mt-2 text-sm text-stone-600">{h.referencia}</p>
        </Tarjeta>
        <Tarjeta titulo="Supuestos">
          <ul className="space-y-1 text-sm text-stone-700">
            {h.supuestos.map((x) => (
              <li key={x}>• {x}</li>
            ))}
            <li>• Sistema tomado de lo {h.base === "satélite" ? "detectado por satélite" : "declarado por el productor"}.</li>
          </ul>
        </Tarjeta>
      </div>
      <p className="text-xs text-stone-500">
        Es una estimación para comparar proyectos y orientar financiamiento verde, no una certificación. Para un reporte formal se usa Nivel 2 con datos del productor (dosis, cabezas, rindes) y verificación de terceros.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------- tabla de datos (accesibilidad)
function TablaDatos({ r }: { r: ResultadoGuardado }) {
  if (!r.satelite) return null;
  return (
    <details className="rounded-2xl border border-stone-200 bg-white p-5">
      <summary className="cursor-pointer text-sm font-medium text-stone-700">Ver datos por fecha ({r.satelite.serie.length})</summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-xs tabular-nums">
          <thead className="text-left text-stone-500">
            <tr>
              {["Fecha", "NDVI", "EVI", "NDRE", "NDMI", "MNDWI", "BSI", "Agua %"].map((h) => (
                <th key={h} className="px-2 py-1 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-stone-700">
            {r.satelite.serie.map((p) => (
              <tr key={p.fecha}>
                <td className="px-2 py-1">{p.fecha}</td>
                <td className="px-2 py-1">{p.ndvi}</td>
                <td className="px-2 py-1">{p.evi ?? "—"}</td>
                <td className="px-2 py-1">{p.ndre ?? "—"}</td>
                <td className="px-2 py-1">{p.ndmi ?? "—"}</td>
                <td className="px-2 py-1">{p.mndwi ?? "—"}</td>
                <td className="px-2 py-1">{p.bsi ?? "—"}</td>
                <td className="px-2 py-1">{p.aguaPct}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3">
        <Leyenda items={[{ color: COLOR.serie, label: "Serie Sentinel-2 (media del lote, sin nubes)" }]} />
      </div>
    </details>
  );
}
