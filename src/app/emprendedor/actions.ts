"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

type Resultado = { ok: boolean; mensaje: string } | null;

const txt = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};
// Acepta "1.500.000", "1500000" o "1500000,50"
const num = (f: FormData, k: string) => {
  const v = txt(f, k);
  if (v == null) return null;
  const n = Number(v.replace(/\$/g, "").replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const bool = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";

async function contexto() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Tenés que ingresar de nuevo.");
  const { data: emp } = await supabase
    .from("emprendedores")
    .select("id, proyectos(id, solicitudes(id, estado))")
    .eq("user_id", user.id)
    .maybeSingle();
  const pro = emp?.proyectos?.[0] ?? null;
  const sol = pro?.solicitudes?.[0] ?? null;
  return { supabase, user, empId: emp?.id ?? null, proId: pro?.id ?? null, sol };
}

async function cerrar(supabase: Awaited<ReturnType<typeof createClient>>, solId: string | null | undefined, ok: string, error?: { message: string } | null): Promise<Resultado> {
  if (error) return { ok: false, mensaje: error.message };
  if (solId) await supabase.rpc("calcular_score", { p_solicitud_id: solId });
  revalidatePath("/emprendedor", "layout");
  return { ok: true, mensaje: ok };
}

export async function guardarDatos(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, user, empId, sol } = await contexto();
  const datos = {
    nombre: txt(f, "nombre"),
    cuit: txt(f, "cuit"),
    provincia: txt(f, "provincia"),
    localidad: txt(f, "localidad"),
    anios_experiencia: num(f, "anios_experiencia") ?? 0,
    formacion: txt(f, "formacion"),
    descripcion: txt(f, "descripcion"),
  };
  if (!datos.nombre) return { ok: false, mensaje: "Poné tu nombre o razón social." };
  const { error } = empId
    ? await supabase.from("emprendedores").update(datos).eq("id", empId)
    : await supabase.from("emprendedores").insert({ ...datos, user_id: user.id });
  return cerrar(supabase, sol?.id, "Datos guardados.", error);
}

export async function guardarProyecto(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, empId, proId, sol } = await contexto();
  if (!empId) return { ok: false, mensaje: "Primero completá tus datos." };
  const datos = {
    nombre: txt(f, "nombre"),
    actividad: txt(f, "actividad"),
    hectareas: num(f, "hectareas"),
    tiene_riego: bool(f, "tiene_riego"),
    tiene_seguro: bool(f, "tiene_seguro"),
    ingresos_anuales: num(f, "ingresos_anuales") ?? 0,
    deudas_actuales: num(f, "deudas_actuales") ?? 0,
    capital_propio: num(f, "capital_propio") ?? 0,
    propuesta: txt(f, "propuesta"),
    proyeccion_ingresos: num(f, "proyeccion_ingresos"),
  };
  if (!datos.nombre || !datos.actividad) return { ok: false, mensaje: "Poné nombre y actividad del proyecto." };
  const { error } = proId
    ? await supabase.from("proyectos").update(datos).eq("id", proId)
    : await supabase.from("proyectos").insert({ ...datos, emprendedor_id: empId });
  return cerrar(supabase, sol?.id, "Proyecto guardado.", error);
}

export async function agregarAntecedente(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, empId, sol } = await contexto();
  if (!empId) return { ok: false, mensaje: "Primero completá tus datos." };
  const credito = num(f, "credito_monto");
  const { error } = await supabase.from("antecedentes").insert({
    emprendedor_id: empId,
    campania: txt(f, "campania"),
    actividad: txt(f, "actividad"),
    resultado: txt(f, "resultado"),
    descripcion: txt(f, "descripcion"),
    credito_monto: credito,
    credito_devuelto: credito != null ? bool(f, "credito_devuelto") : null,
  });
  return cerrar(supabase, sol?.id, "Campaña agregada.", error);
}

export async function borrarAntecedente(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, sol } = await contexto();
  const { error } = await supabase.from("antecedentes").delete().eq("id", String(f.get("id")));
  return cerrar(supabase, sol?.id, "Campaña eliminada.", error);
}

async function subirArchivo(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, archivo: File | null) {
  if (!archivo || archivo.size === 0) return { path: null as string | null, error: null };
  if (archivo.size > 3.9 * 1024 * 1024) return { path: null, error: { message: "El comprobante no puede pesar más de 4 MB." } };
  const limpio = archivo.name.normalize("NFD").replace(/[^\w.-]+/g, "_");
  const path = `${userId}/${Date.now()}-${limpio}`;
  const { error } = await supabase.storage.from("comprobantes").upload(path, archivo, { contentType: archivo.type });
  return { path: error ? null : path, error };
}

export async function agregarFondo(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, user, proId, sol } = await contexto();
  if (!proId) return { ok: false, mensaje: "Primero cargá tu proyecto." };
  const monto = num(f, "monto");
  if (!monto) return { ok: false, mensaje: "Poné el monto." };
  const { path, error: eUp } = await subirArchivo(supabase, user.id, f.get("comprobante") as File | null);
  if (eUp) return { ok: false, mensaje: eUp.message };
  const { error } = await supabase.from("origen_fondos").insert({
    proyecto_id: proId,
    fuente: txt(f, "fuente"),
    descripcion: txt(f, "descripcion"),
    monto,
    fecha: txt(f, "fecha"),
    comprobante_path: path,
    estado_verificacion: path ? "con_comprobante" : "declarado",
  });
  return cerrar(supabase, sol?.id, path ? "Fuente agregada con comprobante." : "Fuente agregada (sin comprobante todavía).", error);
}

export async function subirComprobante(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, user, sol } = await contexto();
  const { path, error: eUp } = await subirArchivo(supabase, user.id, f.get("comprobante") as File | null);
  if (eUp || !path) return { ok: false, mensaje: eUp?.message ?? "Elegí un archivo." };
  const { error } = await supabase
    .from("origen_fondos")
    .update({ comprobante_path: path, estado_verificacion: "con_comprobante" })
    .eq("id", String(f.get("id")));
  return cerrar(supabase, sol?.id, "Comprobante subido. El banco lo va a revisar.", error);
}

export async function borrarFondo(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, sol } = await contexto();
  const { error } = await supabase.from("origen_fondos").delete().eq("id", String(f.get("id")));
  return cerrar(supabase, sol?.id, "Fuente eliminada.", error);
}

export async function guardarSolicitud(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, proId, sol } = await contexto();
  if (!proId) return { ok: false, mensaje: "Primero cargá tu proyecto." };
  const datos = { monto: num(f, "monto"), plazo_meses: num(f, "plazo_meses"), destino: txt(f, "destino") };
  if (!datos.monto || !datos.plazo_meses) return { ok: false, mensaje: "Poné monto y plazo." };
  if (sol && ["aprobada", "rechazada"].includes(sol.estado)) {
    return { ok: false, mensaje: "La solicitud ya fue decidida por el banco." };
  }
  if (sol) {
    // Si el banco había pedido info, al actualizar vuelve a revisión
    const estado = sol.estado === "info_requerida" ? "en_revision" : sol.estado;
    const { error } = await supabase.from("solicitudes").update({ ...datos, estado }).eq("id", sol.id);
    return cerrar(supabase, sol.id, estado === "en_revision" && sol.estado === "info_requerida" ? "Listo: le avisamos al banco que respondiste." : "Solicitud actualizada.", error);
  }
  const { data, error } = await supabase.from("solicitudes").insert({ ...datos, proyecto_id: proId }).select("id").single();
  return cerrar(supabase, data?.id, "¡Solicitud enviada! Ya aparece en el ranking de los bancos.", error);
}

export async function responderInfo(): Promise<Resultado> {
  const { supabase, sol } = await contexto();
  if (!sol || sol.estado !== "info_requerida") return { ok: false, mensaje: "No hay pedidos de info pendientes." };
  const { error } = await supabase.from("solicitudes").update({ estado: "en_revision" }).eq("id", sol.id);
  return cerrar(supabase, sol.id, "Listo: le avisamos al banco que ya cargaste la info.", error);
}

export async function agregarHito(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, sol } = await contexto();
  if (!sol) return { ok: false, mensaje: "Primero creá la solicitud." };
  const { count } = await supabase.from("plan_uso_fondos").select("*", { count: "exact", head: true }).eq("solicitud_id", sol.id);
  const { error } = await supabase.from("plan_uso_fondos").insert({
    solicitud_id: sol.id,
    hito_orden: (count ?? 0) + 1,
    concepto: txt(f, "concepto"),
    monto: num(f, "monto"),
    fecha_estimada: txt(f, "fecha_estimada"),
  });
  return cerrar(supabase, sol.id, "Hito agregado.", error);
}

export async function borrarHito(_p: Resultado, f: FormData): Promise<Resultado> {
  const { supabase, sol } = await contexto();
  const { error } = await supabase.from("plan_uso_fondos").delete().eq("id", String(f.get("id")));
  return cerrar(supabase, sol?.id, "Hito eliminado.", error);
}
