"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth";

export type Resultado = { ok: boolean; mensaje: string } | null;

async function rpc(fn: string, args: Record<string, unknown>, okMsg: string): Promise<Resultado> {
  await requireSuperadmin();
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, args);
  revalidatePath("/admin", "layout");
  return error ? { ok: false, mensaje: error.message } : { ok: true, mensaje: okMsg };
}

const txt = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? "").trim();
  return v === "" ? null : v;
};

export async function crearUsuario(_p: Resultado, f: FormData) {
  return rpc(
    "admin_crear_usuario",
    {
      p_email: txt(f, "email"),
      p_password: txt(f, "password"),
      p_rol: txt(f, "rol"),
      p_nombre: txt(f, "nombre"),
      p_entidad: txt(f, "entidad"),
      p_emprendedor_id: txt(f, "emprendedor_id"),
    },
    "Usuario creado.",
  );
}

export async function actualizarUsuario(_p: Resultado, f: FormData) {
  const id = txt(f, "id");
  const r = await rpc(
    "admin_actualizar_usuario",
    { p_user: id, p_rol: txt(f, "rol"), p_nombre: txt(f, "nombre"), p_entidad: txt(f, "entidad") },
    "Cambios guardados.",
  );
  if (!r?.ok) return r;
  if (f.has("emprendedor_id")) {
    return rpc("admin_vincular_emprendedor", { p_user: id, p_emprendedor_id: txt(f, "emprendedor_id") }, "Cambios guardados.");
  }
  return r;
}

export async function cambiarPassword(_p: Resultado, f: FormData) {
  return rpc("admin_cambiar_password", { p_user: txt(f, "id"), p_password: txt(f, "password") }, "Contraseña actualizada.");
}

export async function bloquear(_p: Resultado, f: FormData) {
  const b = f.get("bloquear") === "1";
  return rpc("admin_bloquear", { p_user: txt(f, "id"), p_bloquear: b }, b ? "Usuario bloqueado." : "Usuario desbloqueado.");
}

export async function eliminarUsuario(_p: Resultado, f: FormData) {
  return rpc("admin_eliminar_usuario", { p_user: txt(f, "id") }, "Usuario eliminado.");
}

export async function eliminarEmprendedor(_p: Resultado, f: FormData) {
  await requireSuperadmin();
  const supabase = await createClient();
  const { error } = await supabase.from("emprendedores").delete().eq("id", String(f.get("id")));
  revalidatePath("/admin", "layout");
  revalidatePath("/banco");
  return error ? { ok: false, mensaje: error.message } : { ok: true, mensaje: "Emprendedor / productor y sus datos eliminados." };
}

export async function recalcularScores() {
  await requireSuperadmin();
  const supabase = await createClient();
  const { data } = await supabase.from("solicitudes").select("id");
  for (const s of data ?? []) await supabase.rpc("calcular_score", { p_solicitud_id: s.id });
  revalidatePath("/admin", "layout");
  revalidatePath("/banco");
  return { ok: true, mensaje: `Recalculados ${data?.length ?? 0} scores.` };
}
