import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Rol } from "./types";

export type Perfil = { id: string; rol: Rol; nombre: string | null; entidad: string | null };

// Lee la sesión (cookies) → siempre llamar dentro de un <Suspense>.
// cache(): layout, header y página comparten una sola lectura por request.
// getClaims() valida el JWT con las claves públicas del proyecto (sin ir al servidor de auth
// en cada render); si el proyecto usa clave simétrica, supabase-js cae solo a getUser().
export const getPerfil = cache(async (): Promise<Perfil | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const id = claims?.claims?.sub;
  if (!id) return null;
  const { data } = await supabase.from("profiles").select("id, rol, nombre, entidad").eq("id", id).single();
  return (data as Perfil) ?? null;
});

export function inicioPorRol(rol: Rol | undefined | null) {
  return rol === "superadmin" ? "/admin" : rol === "banco" ? "/banco" : "/emprendedor";
}

// Banco o superadmin (el superadmin tiene todos los permisos del banco)
export async function requireBanco(): Promise<Perfil> {
  const perfil = await getPerfil();
  if (!perfil) redirect("/login/inversor");
  if (perfil.rol !== "banco" && perfil.rol !== "superadmin") redirect(inicioPorRol(perfil.rol));
  return perfil;
}

export async function requireSuperadmin(): Promise<Perfil> {
  const perfil = await getPerfil();
  if (!perfil) redirect("/superadmin");
  if (perfil.rol !== "superadmin") redirect(inicioPorRol(perfil.rol));
  return perfil;
}
