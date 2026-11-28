import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Rol } from "./types";

export type Perfil = { id: string; rol: Rol; nombre: string | null; entidad: string | null };

// Lee la sesión (cookies) → siempre llamar dentro de un <Suspense>.
export async function getPerfil(): Promise<Perfil | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, rol, nombre, entidad")
    .eq("id", user.id)
    .single();
  return (data as Perfil) ?? null;
}

export async function requireBanco(): Promise<Perfil> {
  const perfil = await getPerfil();
  if (!perfil) redirect("/login");
  if (perfil.rol !== "banco") redirect("/emprendedor");
  return perfil;
}
