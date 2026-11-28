import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { ACTIVIDADES, FUENTES, pesos } from "@/lib/format";
import { ActionForm } from "@/components/ActionForm";
import { VerifBadge } from "@/components/Badges";
import { linksComprobantes } from "@/lib/comprobantes";
import { getMiPerfil } from "../data";
import {
  agregarAntecedente, agregarFondo, agregarHito, borrarAntecedente, borrarFondo, borrarHito,
  guardarDatos, guardarProyecto, guardarSolicitud, subirComprobante,
} from "../actions";

const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-campo-500 focus:ring-2 focus:ring-campo-100";
const label = "mb-1 block text-sm font-medium text-stone-700";
const btnBorrar = "rounded-md border border-stone-300 px-2 py-1 text-xs text-stone-500 hover:border-red-300 hover:text-red-700";

export default function CargarPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Cargar mis datos</h1>
        <p className="text-stone-500">
          Todo lo que cargues suma a tu score. Lo que respaldes con comprobante, el banco lo puede verificar y suma más.
        </p>
      </div>
      <Suspense fallback={<div className="h-[800px] animate-pulse rounded-2xl bg-stone-200/60" />}>
        <Formularios />
      </Suspense>
    </div>
  );
}

async function Formularios() {
  const { emp, pro, sol, fondos, plan, antecedentes } = await getMiPerfil();
  const links = await linksComprobantes(fondos.map((f) => f.comprobante_path));
  const totalPlan = plan.reduce((a, p) => a + Number(p.monto), 0);
  const solBloqueada = sol && ["aprobada", "rechazada"].includes(sol.estado);

  return (
    <div className="grid gap-6 lg:grid-cols-[200px_1fr]">
      <nav className="hidden lg:block">
        <ol className="sticky top-6 space-y-1 text-sm">
          {[
            ["datos", "1. Tus datos"],
            ["trayectoria", "2. Trayectoria"],
            ["proyecto", "3. Proyecto"],
            ["fondos", "4. Origen de fondos"],
            ["solicitud", "5. Solicitud"],
            ["plan", "6. Plan de uso"],
          ].map(([id, t]) => (
            <li key={id}>
              <a href={`#${id}`} className="block rounded-md px-3 py-1.5 text-stone-600 hover:bg-campo-50 hover:text-campo-700">{t}</a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-6">
        {/* 1. Datos */}
        <Seccion id="datos" titulo="1. Tus datos" bajada="Quién sos y tu experiencia en el agro.">
          <ActionForm action={guardarDatos} boton="Guardar datos" className="grid gap-3 md:grid-cols-2">
            <Campo l="Nombre o razón social *"><input name="nombre" required defaultValue={emp?.nombre ?? ""} className={input} /></Campo>
            <Campo l="CUIT"><input name="cuit" placeholder="20-12345678-9" defaultValue={emp?.cuit ?? ""} className={input} /></Campo>
            <Campo l="Provincia"><input name="provincia" defaultValue={emp?.provincia ?? ""} className={input} /></Campo>
            <Campo l="Localidad"><input name="localidad" defaultValue={emp?.localidad ?? ""} className={input} /></Campo>
            <Campo l="Años de experiencia en el agro"><input name="anios_experiencia" type="number" min={0} defaultValue={emp?.anios_experiencia ?? 0} className={input} /></Campo>
            <Campo l="Formación (carrera, cursos, INTA…)"><input name="formacion" defaultValue={emp?.formacion ?? ""} className={input} /></Campo>
            <div className="md:col-span-2">
              <Campo l="Contanos brevemente quién sos"><textarea name="descripcion" rows={2} defaultValue={emp?.descripcion ?? ""} className={input} /></Campo>
            </div>
          </ActionForm>
        </Seccion>

        {/* 2. Trayectoria */}
        <Seccion id="trayectoria" titulo="2. Trayectoria (para atrás)" bajada="Campañas o proyectos anteriores y créditos que hayas tomado." bloqueada={!emp}>
          {antecedentes.length > 0 && (
            <ul className="mb-4 space-y-2">
              {antecedentes.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
                  <span>
                    <strong>Campaña {a.campania}</strong> · {ACTIVIDADES[a.actividad]} ·{" "}
                    {a.resultado === "exitoso" ? "Exitosa" : a.resultado === "regular" ? "Regular" : "Pérdida"}
                    {a.credito_monto != null && <> · crédito {pesos(Number(a.credito_monto))} {a.credito_devuelto ? "devuelto" : "sin devolver"}</>}
                  </span>
                  <span className="flex items-center gap-2">
                    <VerifBadge estado={a.estado_verificacion} />
                    <ActionForm action={borrarAntecedente} boton="Borrar" botonClass={btnBorrar} confirmar="¿Borrar esta campaña?">
                      <input type="hidden" name="id" value={a.id} />
                    </ActionForm>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={agregarAntecedente} boton="+ Agregar campaña" className="grid items-end gap-3 md:grid-cols-4">
            <Campo l="Campaña"><input name="campania" required placeholder="2024/25" className={input} /></Campo>
            <Campo l="Actividad"><SelectActividad /></Campo>
            <Campo l="Resultado">
              <select name="resultado" className={input}>
                <option value="exitoso">Exitosa</option>
                <option value="regular">Regular</option>
                <option value="perdida">Pérdida</option>
              </select>
            </Campo>
            <Campo l="Crédito tomado ($, opcional)"><input name="credito_monto" inputMode="numeric" placeholder="0" className={input} /></Campo>
            <label className="flex items-center gap-2 text-sm text-stone-700 md:col-span-4">
              <input type="checkbox" name="credito_devuelto" defaultChecked /> Si tomé crédito, lo devolví
            </label>
          </ActionForm>
        </Seccion>

        {/* 3. Proyecto */}
        <Seccion id="proyecto" titulo="3. Tu proyecto (presente y para adelante)" bajada="Qué producís, tu situación financiera y qué proponés." bloqueada={!emp}>
          <ActionForm action={guardarProyecto} boton="Guardar proyecto" className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-2"><Campo l="Nombre del proyecto *"><input name="nombre" required defaultValue={pro?.nombre ?? ""} placeholder="Ej. Ampliación de soja en 200 ha" className={input} /></Campo></div>
            <Campo l="Actividad *"><SelectActividad valor={pro?.actividad} /></Campo>
            <Campo l="Hectáreas"><input name="hectareas" inputMode="decimal" defaultValue={pro?.hectareas ?? ""} className={input} /></Campo>
            <Campo l="Ingresos anuales ($)"><input name="ingresos_anuales" inputMode="numeric" defaultValue={pro?.ingresos_anuales ?? ""} className={input} /></Campo>
            <Campo l="Deudas actuales ($)"><input name="deudas_actuales" inputMode="numeric" defaultValue={pro?.deudas_actuales ?? ""} className={input} /></Campo>
            <Campo l="Capital propio que aportás ($)"><input name="capital_propio" inputMode="numeric" defaultValue={pro?.capital_propio ?? ""} className={input} /></Campo>
            <Campo l="Ingresos esperados con el proyecto ($)"><input name="proyeccion_ingresos" inputMode="numeric" defaultValue={pro?.proyeccion_ingresos ?? ""} className={input} /></Campo>
            <div className="flex flex-col justify-end gap-2 pb-1 text-sm text-stone-700">
              <label className="flex items-center gap-2 whitespace-nowrap"><input type="checkbox" name="tiene_riego" defaultChecked={!!pro?.tiene_riego} /> Tengo riego</label>
              <label className="flex items-center gap-2 whitespace-nowrap"><input type="checkbox" name="tiene_seguro" defaultChecked={!!pro?.tiene_seguro} /> Tengo seguro agrícola</label>
            </div>
            <div className="md:col-span-3">
              <Campo l="Tu propuesta: qué vas a hacer y cómo devolvés el crédito">
                <textarea name="propuesta" rows={3} defaultValue={pro?.propuesta ?? ""} className={input} />
              </Campo>
            </div>
          </ActionForm>
        </Seccion>

        {/* 4. Fondos */}
        <Seccion id="fondos" titulo="4. Origen de tus fondos propios" bajada="De dónde sale la plata que ponés vos. Con comprobante (extracto, boleto de venta, factura) el banco lo puede verificar." bloqueada={!pro}>
          {fondos.length > 0 && (
            <ul className="mb-4 space-y-2">
              {fondos.map((f) => (
                <li key={f.id} className="rounded-lg border border-stone-200 px-3 py-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span><strong>{FUENTES[f.fuente]}</strong> · {f.descripcion} · {pesos(Number(f.monto))}</span>
                    <span className="flex items-center gap-2">
                      <VerifBadge estado={f.estado_verificacion} />
                      {f.comprobante_path && links.get(f.comprobante_path) && (
                        <a href={links.get(f.comprobante_path) ?? undefined} target="_blank" className="text-xs text-sky-700 underline">Ver comprobante</a>
                      )}
                      {f.estado_verificacion !== "verificado" && (
                        <ActionForm action={borrarFondo} boton="Borrar" botonClass={btnBorrar} confirmar="¿Borrar esta fuente de fondos?">
                          <input type="hidden" name="id" value={f.id} />
                        </ActionForm>
                      )}
                    </span>
                  </div>
                  {f.estado_verificacion === "declarado" && (
                    <ActionForm action={subirComprobante} boton="Subir comprobante" botonClass="rounded-md bg-campo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-campo-700" className="mt-2 flex flex-wrap items-center gap-2">
                      <input type="hidden" name="id" value={f.id} />
                      <input type="file" name="comprobante" required accept=".pdf,image/*" className="text-sm text-stone-600 file:mr-3 file:rounded-md file:border-0 file:bg-campo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-campo-700 hover:file:bg-campo-100" />
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={agregarFondo} boton="+ Agregar fuente" className="grid items-end gap-3 md:grid-cols-4">
            <Campo l="Fuente">
              <select name="fuente" className={input}>
                {Object.entries(FUENTES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Campo>
            <Campo l="Detalle"><input name="descripcion" placeholder="Ej. Venta de soja 24/25" className={input} /></Campo>
            <Campo l="Monto ($) *"><input name="monto" required inputMode="numeric" className={input} /></Campo>
            <Campo l="Fecha"><input name="fecha" type="date" className={input} /></Campo>
            <div className="md:col-span-4">
              <Campo l="Comprobante (PDF o foto, hasta 4 MB)"><input type="file" name="comprobante" accept=".pdf,image/*" className="text-sm text-stone-600 file:mr-3 file:rounded-md file:border-0 file:bg-campo-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-campo-700 hover:file:bg-campo-100" /></Campo>
            </div>
          </ActionForm>
        </Seccion>

        {/* 5. Solicitud */}
        <Seccion id="solicitud" titulo="5. Tu solicitud de financiamiento" bajada="Cuánto necesitás, a qué plazo y para qué." bloqueada={!pro}>
          {solBloqueada ? (
            <p className="text-sm text-stone-600">Tu solicitud ya fue decidida por el banco: {pesos(Number(sol.monto))} a {sol.plazo_meses} meses.</p>
          ) : (
            <ActionForm action={guardarSolicitud} boton={sol ? (sol.estado === "info_requerida" ? "Actualizar y avisar al banco" : "Actualizar solicitud") : "Enviar solicitud"} className="grid items-end gap-3 md:grid-cols-3">
              <Campo l="Monto que necesitás ($) *"><input name="monto" required inputMode="numeric" defaultValue={sol?.monto ?? ""} className={input} /></Campo>
              <Campo l="Plazo (meses) *"><input name="plazo_meses" required type="number" min={1} defaultValue={sol?.plazo_meses ?? 24} className={input} /></Campo>
              <Campo l="Destino"><input name="destino" defaultValue={sol?.destino ?? ""} placeholder="Ej. Insumos y maquinaria" className={input} /></Campo>
            </ActionForm>
          )}
        </Seccion>

        {/* 6. Plan de uso */}
        <Seccion id="plan" titulo="6. Plan de uso de los fondos (por hitos)" bajada="En qué va cada peso. El banco puede desembolsar por etapas." bloqueada={!sol}>
          {sol && (
            <p className="mb-3 text-sm">
              Asignado <strong>{pesos(totalPlan)}</strong> de {pesos(Number(sol.monto))}{" "}
              {totalPlan >= Number(sol.monto) ? <span className="inline-flex items-center gap-1 text-campo-700"><CheckCircle2 className="h-4 w-4" aria-hidden /> completo</span> : <span className="text-amber-700">· faltan {pesos(Number(sol.monto) - totalPlan)}</span>}
            </p>
          )}
          {plan.length > 0 && (
            <ol className="mb-4 space-y-2">
              {plan.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
                  <span><strong>Hito {p.hito_orden}:</strong> {p.concepto} · {pesos(Number(p.monto))}{p.fecha_estimada && <> · {p.fecha_estimada}</>}</span>
                  {!solBloqueada && (
                    <ActionForm action={borrarHito} boton="Borrar" botonClass={btnBorrar}>
                      <input type="hidden" name="id" value={p.id} />
                    </ActionForm>
                  )}
                </li>
              ))}
            </ol>
          )}
          {!solBloqueada && (
            <ActionForm action={agregarHito} boton="+ Agregar hito" className="grid items-end gap-3 md:grid-cols-3">
              <Campo l="Concepto *"><input name="concepto" required placeholder="Ej. Semillas y fertilizante" className={input} /></Campo>
              <Campo l="Monto ($) *"><input name="monto" required inputMode="numeric" className={input} /></Campo>
              <Campo l="Fecha estimada"><input name="fecha_estimada" type="date" className={input} /></Campo>
            </ActionForm>
          )}
        </Seccion>
      </div>
    </div>
  );
}

function Seccion({ id, titulo, bajada, bloqueada, children }: { id: string; titulo: string; bajada: string; bloqueada?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 rounded-2xl border border-stone-200 bg-white p-6">
      <h2 className="font-semibold text-stone-900">{titulo}</h2>
      <p className="mb-4 text-sm text-stone-500">{bajada}</p>
      {bloqueada ? <p className="rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-500">Completá primero el paso anterior.</p> : children}
    </section>
  );
}

function Campo({ l, children }: { l: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={label}>{l}</span>
      {children}
    </label>
  );
}

function SelectActividad({ valor }: { valor?: string }) {
  return (
    <select name="actividad" defaultValue={valor ?? "agricultura"} className={input}>
      {Object.entries(ACTIVIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}
