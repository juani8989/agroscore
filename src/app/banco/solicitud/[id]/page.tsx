import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACTIVIDADES, CATEGORIA, FUENTES, PILARES, RIESGO_HIDRICO, TENENCIA, barraColor, pesos } from "@/lib/format";
import { AlertTriangle, Check, History, Leaf, Map as MapIcon, MapPin, OctagonX, Rocket, Satellite, TrendingUp, X } from "lucide-react";
import { CategoriaBadge, EstadoBadge, VerifBadge } from "@/components/Badges";
import { analizarLotes, verificar } from "../../actions";
import { MapaLote } from "@/components/satelital/MapaLote";
import { estimarHuella, type HuellaCarbono } from "@/lib/satelital/carbono";
import { ActionForm } from "@/components/ActionForm";
import { AnalisisLote, type FilaAnalisis } from "./AnalisisLote";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { slug } from "@/lib/satelital/lotesDemo";
import { DecisionForm } from "./DecisionForm";
import { linksComprobantes } from "@/lib/comprobantes";
import { Timeline, type ItemActividad } from "@/components/Timeline";
import type { Categoria, Desglose, EstadoVerificacion, Lote, Recomendacion } from "@/lib/types";
import { esLoteVisible, sinLotesOcultos } from "@/lib/lotesVisibles";

// El análisis de lotes llama a varias APIs externas: le damos hasta 60 s a las Server Actions de esta página
export const maxDuration = 60;

export default function FichaPage({ params }: PageProps<"/banco/solicitud/[id]">) {
  return (
    <div className="space-y-6">
      <Link href="/banco" className="text-sm text-stone-500 hover:text-campo-700">
        ← Volver al ranking
      </Link>
      <Suspense fallback={<div className="h-[600px] animate-pulse rounded-2xl bg-stone-200/60" />}>
        <Ficha params={params} />
      </Suspense>
    </div>
  );
}

type Antecedente = {
  id: string; campania: string; actividad: string; descripcion: string | null; resultado: "exitoso" | "regular" | "perdida";
  credito_monto: number | null; credito_devuelto: boolean | null; estado_verificacion: EstadoVerificacion;
};
type Fondo = { id: string; fuente: string; descripcion: string | null; monto: number; fecha: string | null; comprobante_path: string | null; estado_verificacion: EstadoVerificacion };
type Rendicion = { id: string; monto_ejecutado: number; fecha: string; estado_verificacion: EstadoVerificacion; comentario: string | null };
type PlanItem = { id: string; hito_orden: number; concepto: string; monto: number; fecha_estimada: string | null; rendiciones: Rendicion[] };
type AjusteSatelital = { pilar: string; puntos: number; texto: string };
type Score = {
  total: number; categoria: Categoria; desglose: Desglose; recomendaciones: Recomendacion[]; calculado_at: string;
  ajustes_satelitales?: { lotes: number; analizados: number; total_sin_satelite: number; items: AjusteSatelital[] } | null;
};

async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  await requireBanco();
  const { id } = await params;
  const supabase = await createClient();

  const { data } = await supabase
    .from("solicitudes")
    .select(
      `*, scores(*), plan_uso_fondos(*, rendiciones(*)),
       proyectos(*, origen_fondos(*), emprendedores(*, antecedentes(*)))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();

  const sol = data;
  const pro = sol.proyectos;
  const emp = pro.emprendedores;
  const score: Score | null = Array.isArray(sol.scores) ? sol.scores[0] ?? null : sol.scores;
  const antecedentes = ((emp.antecedentes ?? []) as Antecedente[]).sort((a, b) => a.campania.localeCompare(b.campania));
  const fondos = (pro.origen_fondos ?? []) as Fondo[];
  const plan = ((sol.plan_uso_fondos ?? []) as PlanItem[]).sort((a, b) => a.hito_orden - b.hito_orden);
  const { data: act } = await supabase
    .from("actividad")
    .select("*")
    .eq("solicitud_id", id)
    .order("created_at", { ascending: false });
  const actividad = (act ?? []) as ItemActividad[];

  // Lotes en consulta aparte: si la migración de lotes todavía no corrió, la ficha sigue andando sin ellos.
  const { data: lotesData } = await supabase.from("lotes").select("*").eq("proyecto_id", pro.id).order("hectareas", { ascending: false });
  const todosLotes = (lotesData ?? []) as Lote[];
  // Solo los lotes cotejados con catastro; el resto queda en la base pero no se muestra
  const lotes = todosLotes.filter(esLoteVisible);
  const ocultos = todosLotes.filter((l) => !esLoteVisible(l)).map((l) => l.nombre);
  if (score) {
    score.recomendaciones = sinLotesOcultos(score.recomendaciones ?? [], ocultos);
    if (score.ajustes_satelitales) score.ajustes_satelitales.items = sinLotesOcultos(score.ajustes_satelitales.items, ocultos);
  }
  const { data: analisisData } = lotes.length
    ? await supabase.from("lote_analisis_ultimo").select("*").in("lote_id", lotes.map((l) => l.id))
    : { data: [] };
  const analisis = new Map(((analisisData ?? []) as FilaAnalisis[]).map((a) => [a.lote_id, a]));
  // Huella de carbono estimada por lote (IPCC Tier 1): usa el cultivo detectado por satélite si hay análisis
  const huellas = lotes
    .map((l) => ({
      lote: l.nombre,
      h: estimarHuella({
        actividad: pro.actividad,
        proyecto: pro.nombre,
        usoActual: l.uso_actual,
        claseSatelital: analisis.get(l.id)?.cultivo_detectado ?? null,
        hectareas: Number(l.hectareas),
        hectareasProyecto: pro.hectareas ? Number(pro.hectareas) : null,
        tieneRiego: pro.tiene_riego,
      }),
    }))
    .filter((x): x is { lote: string; h: HuellaCarbono } => x.h != null);
  // Lotes con tablero satelital completo (resultados guardados en data/analisis/<slug>.json)
  const conTablero = new Set(
    await readdir(path.join(process.cwd(), "data/analisis"))
      .then((a) => a.filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")))
      .catch(() => [] as string[]),
  );
  const links = await linksComprobantes([...fondos.map((f) => f.comprobante_path), ...lotes.map((l) => (l as Lote & { comprobante_path?: string | null }).comprobante_path)]);
  const haLotes = lotes.reduce((a, l) => a + Number(l.hectareas), 0);
  const fin = new Date(sol.created_at);
  fin.setMonth(fin.getMonth() + sol.plazo_meses);
  const venceCredito = fin.toISOString().slice(0, 10);
  const arriendoCorto = (l: Lote) =>
    (l.tenencia === "arrendado" || l.tenencia === "aparceria") && l.contrato_hasta != null && l.contrato_hasta < venceCredito;

  const monto = Number(sol.monto);
  const totalFondos = fondos.reduce((a, f) => a + Number(f.monto), 0);
  const fondosVerificados = fondos.filter((f) => f.estado_verificacion === "verificado").reduce((a, f) => a + Number(f.monto), 0);
  const totalPlan = plan.reduce((a, p) => a + Number(p.monto), 0);
  const ratioDeuda = Number(pro.ingresos_anuales) > 0 ? Number(pro.deudas_actuales) / Number(pro.ingresos_anuales) : 1;
  const creditosImpagos = antecedentes.filter((a) => a.credito_monto != null && a.credito_devuelto === false).length;

  // Alertas tipo "reglas de corte": se muestran antes que el promedio
  const alertas: { nivel: "alta" | "media"; texto: string }[] = [];
  if (creditosImpagos > 0) alertas.push({ nivel: "alta", texto: `${creditosImpagos} crédito(s) anterior(es) sin devolver` });
  if (ratioDeuda >= 0.75) alertas.push({ nivel: "alta", texto: `Deuda equivalente al ${Math.round(ratioDeuda * 100)}% de los ingresos anuales` });
  if (fondos.some((f) => f.estado_verificacion === "rechazado")) alertas.push({ nivel: "alta", texto: "Hay fuentes de fondos con comprobante rechazado" });
  if (fondos.some((f) => f.estado_verificacion === "declarado")) alertas.push({ nivel: "media", texto: "Fondos declarados sin comprobante" });
  if (totalPlan < monto) alertas.push({ nivel: "media", texto: `El plan de uso no cubre el monto: faltan ${pesos(monto - totalPlan)}` });
  if (!emp.cuit) alertas.push({ nivel: "media", texto: "Sin CUIT cargado" });
  const lotesCortos = lotes.filter(arriendoCorto);
  if (lotesCortos.length > 0)
    alertas.push({ nivel: "alta", texto: `Arriendo que vence antes que el crédito: ${lotesCortos.map((l) => l.nombre).join(", ")}` });
  if (lotes.some((l) => l.estado_verificacion === "rechazado")) alertas.push({ nivel: "alta", texto: "Hay lotes con título o contrato rechazado" });
  if (pro.hectareas && haLotes > 0 && Math.abs(haLotes - Number(pro.hectareas)) / Number(pro.hectareas) > 0.1)
    alertas.push({ nivel: "media", texto: `Los lotes suman ${haLotes.toLocaleString("es-AR")} ha pero el proyecto declara ${Number(pro.hectareas).toLocaleString("es-AR")} ha` });
  if (pro.hectareas && lotes.length === 0) alertas.push({ nivel: "media", texto: "Declara superficie pero no cargó lotes" });
  if (lotes.some((l) => !l.poligono)) alertas.push({ nivel: "media", texto: "Hay lotes sin ubicación en el mapa" });

  // Indicador de confianza: qué parte de lo declarado está respaldado
  const itemsVerif = [
    ...fondos.map((f) => f.estado_verificacion),
    ...antecedentes.map((a) => a.estado_verificacion),
    ...lotes.map((l) => l.estado_verificacion),
  ];
  const confianza = itemsVerif.length
    ? Math.round(
        (itemsVerif.reduce((acc, e) => acc + (e === "verificado" ? 1 : e === "con_comprobante" ? 0.6 : e === "declarado" ? 0.2 : 0), 0) /
          itemsVerif.length) *
          100,
      )
    : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        {/* Encabezado */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-semibold text-stone-900">{emp.nombre}</h1>
                <EstadoBadge estado={sol.estado} />
              </div>
              <p className="mt-1 text-stone-600">{pro.nombre}</p>
              <p className="mt-1 text-sm text-stone-500">
                {ACTIVIDADES[pro.actividad]} · {emp.localidad}, {emp.provincia}
                {emp.cuit && <> · CUIT {emp.cuit}</>}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-sm text-stone-500">Score</p>
                <p className="text-4xl font-semibold tabular-nums text-stone-900">
                  {score?.total ?? "—"}
                  <span className="text-base text-stone-400">/1000</span>
                </p>
                {score && <p className="text-xs text-stone-500">{CATEGORIA[score.categoria].texto}</p>}
              </div>
              <CategoriaBadge categoria={score?.categoria ?? null} grande />
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 border-t border-stone-100 pt-5 md:grid-cols-4">
            <Dato titulo="Pide" valor={pesos(monto)} detalle={`${sol.plazo_meses} meses · ${sol.destino ?? ""}`} />
            <Dato titulo="Capital propio" valor={pesos(Number(pro.capital_propio))} detalle={`${Math.round((Number(pro.capital_propio) / monto) * 100)}% del monto`} />
            <Dato titulo="Deuda / ingresos" valor={`${Math.round(ratioDeuda * 100)}%`} detalle={`${pesos(Number(pro.deudas_actuales))} de deuda`} />
            <Dato titulo="Confianza del dato" valor={`${confianza}%`} detalle="lo declarado que está respaldado" />
          </div>
        </section>

        {alertas.length > 0 && (
          <section className="space-y-2">
            {alertas.map((a) => (
              <div
                key={a.texto}
                className={`flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm ${
                  a.nivel === "alta" ? "bg-red-50 text-red-800 ring-1 ring-red-200" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
                }`}
              >
                {a.nivel === "alta" ? <OctagonX className="h-4 w-4 shrink-0" aria-hidden /> : <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />}
                {a.texto}
              </div>
            ))}
          </section>
        )}

        {/* Línea de tiempo */}
        <section className="grid items-start gap-4 md:grid-cols-3">
          <Columna icono={<History className="h-5 w-5" aria-hidden />} titulo="Para atrás" subtitulo="De dónde viene">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">Trayectoria</h3>
            {antecedentes.length === 0 && <p className="text-sm text-stone-500">Sin campañas anteriores (primer proyecto).</p>}
            {antecedentes.map((a) => (
              <div key={a.id} className="rounded-lg border border-stone-200 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-stone-900">Campaña {a.campania}</span>
                  <span
                    className={`text-xs font-medium ${
                      a.resultado === "exitoso" ? "text-emerald-700" : a.resultado === "regular" ? "text-amber-700" : "text-red-700"
                    }`}
                  >
                    {a.resultado === "exitoso" ? "Exitosa" : a.resultado === "regular" ? "Regular" : "Pérdida"}
                  </span>
                </div>
                {a.credito_monto != null && (
                  <p className="mt-1 text-stone-600">
                    Crédito {pesos(Number(a.credito_monto))} ·{" "}
                    {a.credito_devuelto ? <span className="text-emerald-700">devuelto</span> : <span className="text-red-700">sin devolver</span>}
                  </p>
                )}
              </div>
            ))}

            <h3 className="pt-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
              Origen de los fondos propios · {pesos(totalFondos)}
            </h3>
            {fondos.map((f) => (
              <div key={f.id} className="rounded-lg border border-stone-200 p-3 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-stone-900">{FUENTES[f.fuente] ?? f.fuente}</p>
                    <p className="text-stone-500">{f.descripcion}</p>
                  </div>
                  <p className="whitespace-nowrap font-medium tabular-nums">{pesos(Number(f.monto))}</p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <VerifBadge estado={f.estado_verificacion} />
                    {f.comprobante_path && links.get(f.comprobante_path) && (
                      <a href={links.get(f.comprobante_path) ?? undefined} target="_blank" className="text-xs text-sky-700 underline">Ver comprobante</a>
                    )}
                  </span>
                  {f.estado_verificacion !== "verificado" && f.estado_verificacion !== "rechazado" && (
                    <div className="flex gap-1">
                      <BotonVerif tabla="origen_fondos" id={f.id} solicitudId={sol.id} estado="verificado" />
                      <BotonVerif tabla="origen_fondos" id={f.id} solicitudId={sol.id} estado="rechazado" />
                    </div>
                  )}
                </div>
              </div>
            ))}
            {totalFondos > 0 && (
              <p className="text-xs text-stone-500">
                Verificado: {pesos(fondosVerificados)} ({Math.round((fondosVerificados / totalFondos) * 100)}%)
              </p>
            )}
          </Columna>

          <Columna icono={<TrendingUp className="h-5 w-5" aria-hidden />} titulo="Presente" subtitulo="Dónde está parado">
            <Fila k="Escala" v={pro.hectareas ? `${Number(pro.hectareas).toLocaleString("es-AR")} ha` : "—"} />
            <Fila k="Ingresos anuales" v={pesos(Number(pro.ingresos_anuales))} />
            <Fila k="Deudas actuales" v={pesos(Number(pro.deudas_actuales))} />
            <Fila k="Capital propio" v={pesos(Number(pro.capital_propio))} />
            <FilaSiNo k="Riego" ok={pro.tiene_riego} />
            <FilaSiNo k="Seguro agrícola" ok={pro.tiene_seguro} />
            <Fila k="Experiencia" v={`${emp.anios_experiencia} años`} />
            <Fila k="Formación" v={emp.formacion ?? "—"} />
          </Columna>

          <Columna icono={<Rocket className="h-5 w-5" aria-hidden />} titulo="Para adelante" subtitulo="Qué propone">
            <p className="rounded-lg bg-campo-50 p-3 text-sm text-campo-900">{pro.propuesta ?? "Sin propuesta cargada."}</p>
            <Fila k="Proyección de ingresos" v={pesos(Number(pro.proyeccion_ingresos))} />
            <h3 className="pt-2 text-xs font-semibold uppercase tracking-wide text-stone-500">
              Plan de uso · {pesos(totalPlan)} de {pesos(monto)}
            </h3>
            <ol className="relative space-y-3 border-l-2 border-campo-100 pl-4">
              {plan.map((p) => (
                <li key={p.id} className="text-sm">
                  <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full bg-campo-500" />
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-stone-900">
                      Hito {p.hito_orden}: {p.concepto}
                    </p>
                    <p className="whitespace-nowrap tabular-nums">{pesos(Number(p.monto))}</p>
                  </div>
                  {p.fecha_estimada && (
                    <p className="text-stone-500">{new Date(p.fecha_estimada + "T00:00:00").toLocaleDateString("es-AR", { month: "short", year: "numeric" })}</p>
                  )}
                  {p.rendiciones?.length > 0 ? (
                    p.rendiciones.map((r) => (
                      <p key={r.id} className="mt-1 text-xs text-stone-600">
                        Rendido {pesos(Number(r.monto_ejecutado))} <VerifBadge estado={r.estado_verificacion} />
                      </p>
                    ))
                  ) : (
                    <p className="mt-1 text-xs text-stone-400">Sin rendición todavía</p>
                  )}
                </li>
              ))}
            </ol>
          </Columna>
        </section>

        {lotes.length > 0 && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 font-semibold text-stone-900"><MapIcon className="h-5 w-5 text-campo-600" aria-hidden /> Lotes</h2>
                <p className="text-xs text-stone-500">Dónde produce y con qué tenencia · el crédito termina en {fechaCorta(venceCredito)}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-stone-600">
                  {lotes.length} lote(s) · {haLotes.toLocaleString("es-AR")} ha
                </p>
                <ActionForm
                  action={analizarLotes}
                  boton={analisis.size ? "Actualizar análisis satelital" : "Analizar lotes con satélite"}
                  botonClass="rounded-md bg-sky-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-800"
                  className="flex flex-wrap items-center gap-2"
                >
                  <input type="hidden" name="solicitud_id" value={sol.id} />
                </ActionForm>
              </div>
            </div>
            <p className="mt-1 text-xs text-stone-500">
              Satélite, relieve y clima: el banco no depende sólo de lo que declara el productor sobre su tierra.
            </p>
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {lotes.map((l) => (
                <div key={l.id} className="rounded-lg border border-stone-200 p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-stone-900">{l.nombre}</p>
                      <p className="text-stone-500">{[l.uso_actual, l.localidad].filter(Boolean).join(" · ")}</p>
                    </div>
                    <p className="whitespace-nowrap font-medium tabular-nums">{Number(l.hectareas).toLocaleString("es-AR")} ha</p>
                  </div>

                  <div className="mt-3 space-y-1.5">
                    <Fila
                      k="Tenencia"
                      v={`${TENENCIA[l.tenencia]}${l.contrato_hasta ? ` · hasta ${fechaCorta(l.contrato_hasta)}` : ""}${arriendoCorto(l) ? " (vence antes del crédito)" : ""}`}
                    />
                    <div className="flex items-center justify-between gap-3 border-b border-stone-100 pb-2">
                      <span className="text-stone-500">Índice productivo</span>
                      {l.indice_productivo != null ? (
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-stone-100">
                            <span className={`block h-full rounded-full ${barraColor(l.indice_productivo)}`} style={{ width: `${l.indice_productivo}%` }} />
                          </span>
                          <span className="font-medium tabular-nums text-stone-900">{l.indice_productivo}</span>
                        </span>
                      ) : (
                        <span className="text-stone-400">Sin dato</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className={`text-xs font-medium ${l.riesgo_hidrico ? RIESGO_HIDRICO[l.riesgo_hidrico].className : "text-stone-400"}`}>
                        {l.riesgo_hidrico ? RIESGO_HIDRICO[l.riesgo_hidrico].label : "Riesgo hídrico sin dato"}
                      </span>
                      {l.lat != null && l.lng != null ? (
                        <a
                          href={`https://www.google.com/maps/@${l.lat},${l.lng},2500m/data=!3m1!1e3`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-campo-700 hover:underline"
                        >
                          <span className="inline-flex items-center gap-1">{l.poligono ? <><MapIcon className="h-3.5 w-3.5" aria-hidden /> Google Maps</> : <><MapPin className="h-3.5 w-3.5" aria-hidden /> Ubicación aproximada</>}</span>
                        </a>
                      ) : (
                        <span className="text-xs text-stone-400">Sin ubicación</span>
                      )}
                    </div>
                  </div>

                  {l.poligono && (
                    <div className="mt-3">
                      <MapaLote nombre={l.nombre} anillo={l.poligono.coordinates[0]} alto={220} />
                      <a href={`/banco/lote/${l.id}/kml`} className="mt-1.5 inline-block text-xs text-campo-700 hover:underline" title="Abrilo en Google Earth o Google My Maps para verlo delimitado">
                        ⬇️ Contorno para Google Earth / My Maps (KML)
                      </a>
                    </div>
                  )}

                  {analisis.get(l.id) && <AnalisisLote a={analisis.get(l.id)!} />}
                  {conTablero.has(slug(l.nombre)) && (
                    <Link
                      href={`/analisis/${slug(l.nombre)}`}
                      className="mt-3 flex items-center justify-between rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-800 hover:border-sky-400"
                    >
                      <span className="inline-flex items-center gap-1.5"><Satellite className="h-4 w-4" aria-hidden /> Ver análisis satelital completo</span>
                      <span className="text-sky-600">imágenes Sentinel, NDVI, agua, terreno, clima →</span>
                    </Link>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <VerifBadge estado={l.estado_verificacion} />
                    {l.estado_verificacion !== "verificado" && l.estado_verificacion !== "rechazado" && (
                      <div className="flex gap-1">
                        <BotonVerif tabla="lotes" id={l.id} solicitudId={sol.id} estado="verificado" />
                        <BotonVerif tabla="lotes" id={l.id} solicitudId={sol.id} estado="rechazado" />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Lateral */}
      <aside className="space-y-6">
        {score?.ajustes_satelitales && score.ajustes_satelitales.lotes > 0 && <ImpactoSatelital score={score} />}
        {huellas.length > 0 && <HuellaProyecto huellas={huellas} />}
        {score && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-semibold text-stone-900">Cómo se compone el score</h2>
            <div className="mt-4 space-y-3">
              {Object.entries(score.desglose).map(([k, p]) => (
                <div key={k}>
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-600">{PILARES[k] ?? k}</span>
                    <span className="tabular-nums text-stone-900">
                      {p.puntos}<span className="text-stone-400">/{p.max}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                    <div className={`h-full rounded-full ${barraColor((p.puntos / p.max) * 100)}`} style={{ width: `${(p.puntos / p.max) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            {score.recomendaciones.length > 0 && (
              <>
                <h3 className="mt-5 text-sm font-semibold text-stone-900">Qué le falta para subir</h3>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {score.recomendaciones.map((r) => (
                    <li key={r.texto} className="flex justify-between gap-2 text-stone-600">
                      <span>{r.texto}</span>
                      <span className="whitespace-nowrap font-medium text-campo-700">+{r.puntos}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}

        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="mb-3 font-semibold text-stone-900">Decisión</h2>
          <DecisionForm solicitudId={sol.id} plazo={sol.plazo_meses} />
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="mb-4 font-semibold text-stone-900">Historial de esta solicitud</h2>
          <Timeline items={actividad} conEmprendedor={false} />
        </section>
      </aside>
    </div>
  );
}

// Huella de carbono estimada del proyecto (suma de sus lotes)
function HuellaProyecto({ huellas }: { huellas: { lote: string; h: HuellaCarbono }[] }) {
  const total = huellas.reduce((s, x) => s + x.h.totalTco2e, 0);
  const ha = huellas.reduce((s, x) => s + x.h.hectareas, 0);
  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-5">
      <h2 className="flex items-center gap-2 font-semibold text-stone-900"><Leaf className="h-5 w-5 text-emerald-600" aria-hidden /> Huella de carbono estimada</h2>
      <p className="text-xs text-stone-500">IPCC 2019 Nivel 1 · ± 40% · orientativa para financiamiento verde</p>
      <p className={`mt-3 text-3xl font-semibold tabular-nums ${total < 0 ? "text-emerald-700" : "text-stone-900"}`}>
        {total < 0 ? "−" : ""}
        {Math.abs(total).toLocaleString("es-AR")}
        <span className="text-base font-normal text-stone-500"> t CO2e/año</span>
      </p>
      <p className="text-xs text-stone-500">
        {total < 0 ? "captura neta" : "emisiones"} · {(total / Math.max(ha, 1)).toFixed(2).replace(".", ",")} t/ha
      </p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {huellas.map((x) => (
          <li key={x.lote} className="flex justify-between gap-3">
            <span className="text-stone-700">
              {x.lote} <span className="text-xs text-stone-400">· {x.h.sistema}</span>
            </span>
            <span className={`whitespace-nowrap ${x.h.totalTco2e < 0 ? "text-emerald-700" : "text-stone-900"}`}>{x.h.totalTco2e.toLocaleString("es-AR")} t</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Cuánto movió el análisis satelital el score de financiación (score v3)
function ImpactoSatelital({ score }: { score: Score }) {
  const a = score.ajustes_satelitales!;
  const delta = score.total - a.total_sin_satelite;
  return (
    <section className="rounded-2xl border border-sky-200 bg-sky-50/60 p-5">
      <h2 className="flex items-center gap-2 font-semibold text-stone-900"><Satellite className="h-5 w-5 text-sky-700" aria-hidden /> Verificación satelital</h2>
      <p className="text-xs text-stone-500">
        Lo declarado contrastado con Sentinel, relieve y clima
      </p>
      {a.analizados === 0 ? (
        <p className="mt-3 text-sm text-stone-600">Todavía sin análisis: el score usa sólo lo declarado. Usá “Analizar lotes” para constatarlo.</p>
      ) : (
        <>
          <div className="mt-4 flex items-baseline gap-2 tabular-nums">
            <span className="text-lg text-stone-400 line-through decoration-1">{a.total_sin_satelite}</span>
            <span className="text-stone-400">→</span>
            <span className="text-3xl font-semibold text-stone-900">{score.total}</span>
            <span className={`text-sm font-semibold ${delta > 0 ? "text-emerald-700" : delta < 0 ? "text-red-700" : "text-stone-500"}`}>
              {delta > 0 ? "+" : ""}
              {delta}
            </span>
          </div>
          <p className="text-xs text-stone-500">score sin satélite → con satélite</p>
          {a.items.length > 0 ? (
            <ul className="mt-3 space-y-1.5 text-sm">
              {a.items.map((it) => (
                <li key={it.texto} className="flex justify-between gap-3">
                  <span className="text-stone-700">
                    {it.texto} <span className="text-xs text-stone-400">· {PILARES[it.pilar] ?? it.pilar}</span>
                  </span>
                  <span className={`whitespace-nowrap font-medium ${it.puntos > 0 ? "text-emerald-700" : "text-red-700"}`}>
                    {it.puntos > 0 ? "+" : ""}
                    {it.puntos}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-emerald-800">Lo declarado coincide con lo que se ve: sin ajustes.</p>
          )}
        </>
      )}
    </section>
  );
}

function BotonVerif({ tabla, id, solicitudId, estado }: { tabla: string; id: string; solicitudId: string; estado: "verificado" | "rechazado" }) {
  return (
    <form action={verificar}>
      <input type="hidden" name="tabla" value={tabla} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="solicitud_id" value={solicitudId} />
      <input type="hidden" name="estado" value={estado} />
      <button
        className={`rounded-md px-2 py-1 text-xs font-medium ${
          estado === "verificado" ? "bg-emerald-600 text-white hover:bg-emerald-700" : "border border-stone-300 text-stone-600 hover:bg-red-50"
        }`}
      >
        {estado === "verificado" ? "Verificar" : "Rechazar"}
      </button>
    </form>
  );
}

const fechaCorta = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { month: "short", year: "numeric" });

function FilaSiNo({ k, ok }: { k: string; ok: boolean }) {
  return (
    <div className="flex justify-between gap-3 border-b border-stone-100 pb-2 text-sm last:border-0">
      <span className="text-stone-500">{k}</span>
      <span className={`inline-flex items-center gap-1 font-medium ${ok ? "text-emerald-700" : "text-red-700"}`}>
        {ok ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />} {ok ? "Sí" : "No"}
      </span>
    </div>
  );
}

function Columna({ icono, titulo, subtitulo, children }: { icono?: React.ReactNode; titulo: string; subtitulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-stone-900"><span className="text-campo-600">{icono}</span>{titulo}</h2>
        <p className="text-xs text-stone-500">{subtitulo}</p>
      </div>
      {children}
    </div>
  );
}

function Dato({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <div>
      <p className="text-xs text-stone-500">{titulo}</p>
      <p className="font-semibold tabular-nums text-stone-900">{valor}</p>
      <p className="truncate text-xs text-stone-400">{detalle}</p>
    </div>
  );
}

function Fila({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3 border-b border-stone-100 pb-2 text-sm last:border-0">
      <span className="text-stone-500">{k}</span>
      <span className="text-right font-medium text-stone-900">{v}</span>
    </div>
  );
}
