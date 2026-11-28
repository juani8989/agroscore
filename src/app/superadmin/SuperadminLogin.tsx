"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ShieldCheck } from "lucide-react";

// Login aparte para el equipo: sólo deja pasar cuentas con rol superadmin
export function SuperadminLogin() {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (error || !data.user) {
      setError("Email o contraseña incorrectos.");
      setCargando(false);
      return;
    }
    const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", data.user.id).single();
    if (perfil?.rol !== "superadmin") {
      await supabase.auth.signOut();
      setError("Esta cuenta no tiene acceso de superadmin.");
      setCargando(false);
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  const input =
    "w-full rounded-lg border border-stone-600 bg-stone-800 px-3 py-2.5 text-white outline-none placeholder:text-stone-500 focus:border-violet-400";

  return (
    <form onSubmit={onSubmit} className="w-full max-w-sm space-y-4 rounded-2xl border border-stone-700 bg-stone-900 p-8 shadow-xl">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-violet-500/15 text-violet-300"><ShieldCheck className="h-7 w-7" aria-hidden /></span>
        <h1 className="mt-2 text-lg font-semibold text-white">Acceso superadmin</h1>
        <p className="text-sm text-stone-400">Sólo para el equipo de AgroScore</p>
      </div>
      <input name="email" type="email" required placeholder="Email" autoComplete="username" className={input} />
      <input name="password" type="password" required placeholder="Contraseña" autoComplete="current-password" className={input} />
      {error && <p className="rounded-lg bg-red-950 px-3 py-2 text-sm text-red-300">{error}</p>}
      <button
        disabled={cargando}
        className="w-full rounded-lg bg-violet-600 py-2.5 font-medium text-white hover:bg-violet-500 disabled:opacity-60"
      >
        {cargando ? "Verificando…" : "Entrar"}
      </button>
    </form>
  );
}
