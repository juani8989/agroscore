import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACTIVIDADES, CATEGORIA, FUENTES, PILARES, pesos } from "@/lib/format";
import { CategoriaBadge, EstadoBadge, VerifBadge } from "@/components/Badges";
import { verificar } from "../../actions";
import { DecisionForm } from "./DecisionForm";
import type { Categoria, Desglose, EstadoSolicitud, EstadoVerificacion, Recomendacion } from "@/lib/types";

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
type Fondo = { id: string; fuente: string; descripcion: string | null; monto: number; fecha: string | null; estado_verificacion: EstadoVerificacion };
type Rendicion = { id: string; monto_ejecutado: number; fecha: string; estado_verificacion: EstadoVerificacion; comentario: string | null };
type PlanItem = { id: string; hito_orden: number; concepto: string; monto: number; fecha_estimada: string | null; rendiciones: Rendicion[] };
type Decision = { id: string; resultado: EstadoSolicitud; tasa_anual: number | null; plazo_meses: number | null; comentario: string | null; created_at: string };
type Score = { total: number; categoria: Categoria; desglose: Desglose; recomendaciones: Recomendacion[]; calculado_at: string };

async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  await requireBanco();
  const { id } = await params;
  const supabase = await createClient();

  const { data } = await supabase
    .from("solicitudes")
    .select(
      `*, scores(*), decisiones(*), plan_uso_fondos(*, rendiciones(*)),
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
  const decisiones = ((sol.decisiones ?? []) as Decision[]).sort((a, b) => b.created_at.localeCompare(a.created_at));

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

  // Indicador de confianza: qué parte de lo declarado está respaldado
  const itemsVerif = [...fondos.map((f) => f.estado_verificacion), ...antecedentes.map((a) => a.estado_verificacion)];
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
                <p className="font-mono text-4xl font-semibold tabular-nums text-stone-900">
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
                <span>{a.nivel === "alta" ? "⛔" : "⚠️"}</span>
                {a.texto}
              </div>
            ))}
          </section>
        )}

        {/* Línea de tiempo */}
        <section className="grid gap-4 md:grid-cols-3">
          <Columna titulo="⏪ Para atrás" subtitulo="De dónde viene">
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
                  <VerifBadge estado={f.estado_verificacion} />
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

          <Columna titulo="▶️ Presente" subtitulo="Dónde está parado">
            <Fila k="Escala" v={pro.hectareas ? `${Number(pro.hectareas).toLocaleString("es-AR")} ha` : "—"} />
            <Fila k="Ingresos anuales" v={pesos(Number(pro.ingresos_anuales))} />
            <Fila k="Deudas actuales" v={pesos(Number(pro.deudas_actuales))} />
            <Fila k="Capital propio" v={pesos(Number(pro.capital_propio))} />
            <Fila k="Riego" v={pro.tiene_riego ? "✅ Sí" : "❌ No"} />
            <Fila k="Seguro agrícola" v={pro.tiene_seguro ? "✅ Sí" : "❌ No"} />
            <Fila k="Experiencia" v={`${emp.anios_experiencia} años`} />
            <Fila k="Formación" v={emp.formacion ?? "—"} />
          </Columna>

          <Columna titulo="⏩ Para adelante" subtitulo="Qué propone">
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
      </div>

      {/* Lateral */}
      <aside className="space-y-6">
        {score && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-semibold text-stone-900">Cómo se compone el score</h2>
            <div className="mt-4 space-y-3">
              {Object.entries(score.desglose).map(([k, p]) => (
                <div key={k}>
                  <div className="flex justify-between text-sm">
                    <span className="text-stone-600">{PILARES[k] ?? k}</span>
                    <span className="font-mono tabular-nums text-stone-900">
                      {p.puntos}<span className="text-stone-400">/{p.max}</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                    <div className="h-full rounded-full bg-campo-500" style={{ width: `${(p.puntos / p.max) * 100}%` }} />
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
          {decisiones.length > 0 && (
            <div className="mt-5 space-y-2 border-t border-stone-100 pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">Historial</h3>
              {decisiones.map((d) => (
                <div key={d.id} className="text-sm">
                  <div className="flex items-center justify-between">
                    <EstadoBadge estado={d.resultado} />
                    <span className="text-xs text-stone-400">{new Date(d.created_at).toLocaleString("es-AR")}</span>
                  </div>
                  {d.tasa_anual != null && (
                    <p className="mt-1 text-stone-600">TNA {d.tasa_anual}% · {d.plazo_meses} meses</p>
                  )}
                  {d.comentario && <p className="mt-1 text-stone-500">“{d.comentario}”</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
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

function Columna({ titulo, subtitulo, children }: { titulo: string; subtitulo: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-5">
      <div>
        <h2 className="font-semibold text-stone-900">{titulo}</h2>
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
