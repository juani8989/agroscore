"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import type { EstadoVerificacion } from "@/lib/types";

export async function cerrarSesion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

// El banco marca una fuente de fondos, un antecedente o un lote como verificado / rechazado y se recalcula el score.
export async function verificar(formData: FormData) {
  await requireBanco();
  const supabase = await createClient();
  const tabla = String(formData.get("tabla"));
  const id = String(formData.get("id"));
  const estado = String(formData.get("estado")) as EstadoVerificacion;
  const solicitudId = String(formData.get("solicitud_id"));
  if (!["origen_fondos", "antecedentes", "rendiciones", "lotes"].includes(tabla)) throw new Error("Tabla inválida");

  const { error } = await supabase.from(tabla).update({ estado_verificacion: estado }).eq("id", id);
  if (error) throw new Error(error.message);
  await supabase.rpc("calcular_score", { p_solicitud_id: solicitudId });
  revalidatePath(`/banco/solicitud/${solicitudId}`);
  revalidatePath("/banco");
}

export type EstadoDecision = { ok: boolean; mensaje: string } | null;

export async function decidir(_prev: EstadoDecision, formData: FormData): Promise<EstadoDecision> {
  const perfil = await requireBanco();
  const supabase = await createClient();
  const solicitudId = String(formData.get("solicitud_id"));
  const resultado = String(formData.get("resultado"));
  if (!["aprobada", "rechazada", "info_requerida"].includes(resultado)) {
    return { ok: false, mensaje: "Elegí una decisión." };
  }
  const tasa = formData.get("tasa_anual");
  const plazo = formData.get("plazo_meses");

  const { error } = await supabase.from("decisiones").insert({
    solicitud_id: solicitudId,
    banco_id: perfil.id,
    resultado,
    tasa_anual: tasa ? Number(tasa) : null,
    plazo_meses: plazo ? Number(plazo) : null,
    comentario: String(formData.get("comentario") ?? "") || null,
  });
  if (error) return { ok: false, mensaje: error.message };

  const { error: e2 } = await supabase.from("solicitudes").update({ estado: resultado }).eq("id", solicitudId);
  if (e2) return { ok: false, mensaje: e2.message };

  revalidatePath(`/banco/solicitud/${solicitudId}`);
  revalidatePath("/banco");
  return { ok: true, mensaje: "Decisión registrada." };
}

// Corre el análisis satelital / terreno / clima de todos los lotes de la solicitud y guarda el resultado.
// Lo escribe el banco con su propia sesión (la política de lote_analisis le permite insertar).
export async function analizarLotes(_p: EstadoDecision, formData: FormData): Promise<EstadoDecision> {
  await requireBanco();
  const supabase = await createClient();
  const solicitudId = String(formData.get("solicitud_id"));
  const { data: sol } = await supabase.from("solicitudes").select("proyecto_id").eq("id", solicitudId).single();
  if (!sol) return { ok: false, mensaje: "No encontré la solicitud." };
  const { data: lotes } = await supabase.from("lotes").select("*").eq("proyecto_id", sol.proyecto_id);
  if (!lotes?.length) return { ok: false, mensaje: "Esta solicitud no tiene lotes cargados." };

  const { analizarLote, VERSION_MODELO } = await import("@/lib/satelital/analizar");
  const { nombreCultivo } = await import("@/lib/satelital/fenologia");
  // Tope de 45 s: las APIs abiertas pueden limitar consultas (429) y no queremos colgar la página
  const tope = <T,>(p: Promise<T>) =>
    Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), 45_000))]);
  const resultados = await Promise.allSettled(
    lotes.map((l) =>
      tope(analizarLote({
        id: l.id, nombre: l.nombre, hectareas: Number(l.hectareas), provincia: l.provincia,
        uso_actual: l.uso_actual, lat: l.lat == null ? null : Number(l.lat), lng: l.lng == null ? null : Number(l.lng),
        poligono: l.poligono,
      })),
    ),
  );

  const filas = resultados.flatMap((r, i) =>
    r.status === "fulfilled"
      ? [{
          lote_id: lotes[i].id,
          version_modelo: VERSION_MODELO,
          riesgo_inundacion: r.value.riesgo.puntaje,
          categoria_riesgo: r.value.riesgo.categoria,
          // Nombre simple ("Soja o maíz de verano"): también lo usa el score para explicar el ajuste
          cultivo_detectado: r.value.satelite?.fenologia ? nombreCultivo(r.value.satelite.fenologia.clase) : null,
          coincide_declarado: r.value.satelite?.fenologia?.coincideConDeclarado ?? null,
          ndvi_actual: r.value.satelite?.crecimiento.ndviActual ?? null,
          terreno: r.value.terreno,
          clima: r.value.clima,
          satelite: r.value.satelite,
          factores: r.value.riesgo.factores,
          alertas: r.value.alertas,
        }]
      : [],
  );
  const errores = resultados.filter((r) => r.status === "rejected").length;
  if (filas.length) {
    const { error } = await supabase.from("lote_analisis").insert(filas);
    if (error) return { ok: false, mensaje: error.message };
    // El score v3 usa el último análisis de cada lote: recalcular para que impacte en el score de financiación
    await supabase.rpc("calcular_score", { p_solicitud_id: solicitudId });
  }
  revalidatePath(`/banco/solicitud/${solicitudId}`);
  revalidatePath("/banco");
  return filas.length
    ? { ok: true, mensaje: `Analizados ${filas.length} lote(s)${errores ? ` · ${errores} con error (reintentá en un rato)` : ""}.` }
    : { ok: false, mensaje: "Las APIs abiertas de clima y relieve están limitando consultas en este momento. Probá de nuevo en unos minutos." };
}

// Perfil del banco / inversor: datos de la entidad y preferencias de inversión
export async function guardarPerfilInversor(_p: EstadoDecision, f: FormData): Promise<EstadoDecision> {
  const perfil = await requireBanco();
  const supabase = await createClient();
  const txt = (k: string) => {
    const v = String(f.get(k) ?? "").trim();
    return v === "" ? null : v;
  };
  const num = (k: string) => {
    const v = txt(k);
    if (v == null) return null;
    const n = Number(v.replace(/\$/g, "").replace(/\./g, "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  };

  const { error: e1 } = await supabase
    .from("profiles")
    .update({ nombre: txt("nombre"), entidad: txt("entidad") })
    .eq("id", perfil.id);
  if (e1) return { ok: false, mensaje: e1.message };

  const { error } = await supabase.from("perfil_inversor").upsert({
    id: perfil.id,
    tipo: txt("tipo") ?? "banco",
    descripcion: txt("descripcion"),
    capital_disponible: num("capital_disponible"),
    monto_min: num("monto_min"),
    monto_max: num("monto_max"),
    plazo_max_meses: num("plazo_max_meses"),
    score_min: num("score_min") ?? 0,
    tasa_objetivo: num("tasa_objetivo"),
    actividades: f.getAll("actividades").map(String),
    provincias: f.getAll("provincias").map(String),
    tamanios: f.getAll("tamanios").map(String),
    solo_verificados: f.get("solo_verificados") === "on",
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false, mensaje: error.message };
  revalidatePath("/banco", "layout");
  return { ok: true, mensaje: "Perfil guardado. Las oportunidades se actualizaron." };
}
