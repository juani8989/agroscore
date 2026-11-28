"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import type { EstadoVerificacion } from "@/lib/types";

export async function cerrarSesion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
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
