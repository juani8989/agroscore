"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Rol } from "@/lib/types";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [modo, setModo] = useState<"ingresar" | "registro">("ingresar");
  const [rol, setRol] = useState<Rol>(params.get("rol") === "emprendedor" ? "emprendedor" : "banco");
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "ok"; texto: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCargando(true);
    setMensaje(null);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const supabase = createClient();

    if (modo === "registro") {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            rol,
            nombre: String(form.get("nombre") ?? ""),
            entidad: rol === "banco" ? String(form.get("entidad") ?? "") : null,
          },
        },
      });
      if (error) {
        setMensaje({ tipo: "error", texto: error.message });
      } else if (!data.session) {
        setMensaje({ tipo: "ok", texto: "Cuenta creada. Revisá tu mail para confirmarla y después ingresá." });
        setModo("ingresar");
      } else {
        router.push(rol === "banco" ? "/banco" : "/emprendedor");
        router.refresh();
      }
      setCargando(false);
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      setMensaje({ tipo: "error", texto: "Email o contraseña incorrectos." });
      setCargando(false);
      return;
    }
    const { data: perfil } = await supabase.from("profiles").select("rol").eq("id", data.user.id).single();
    router.push(
      perfil?.rol === "superadmin" ? "/admin" : perfil?.rol === "banco" ? "/banco" : "/emprendedor",
    );
    router.refresh();
  }

  const input =
    "w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 outline-none focus:border-campo-500 focus:ring-2 focus:ring-campo-100";

  return (
    <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
      <div className="mb-6 grid grid-cols-2 rounded-lg bg-stone-100 p-1 text-sm font-medium">
        {(["ingresar", "registro"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setModo(m)}
            className={`rounded-md py-2 ${modo === m ? "bg-white shadow-sm text-stone-900" : "text-stone-500"}`}
          >
            {m === "ingresar" ? "Ingresar" : "Crear cuenta"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {modo === "registro" && (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-stone-700">Soy</p>
              <div className="grid grid-cols-2 gap-2">
                {(["banco", "emprendedor"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRol(r)}
                    className={`rounded-lg border px-3 py-2.5 text-sm font-medium ${
                      rol === r
                        ? "border-campo-500 bg-campo-50 text-campo-700"
                        : "border-stone-300 text-stone-600"
                    }`}
                  >
                    {r === "banco" ? "🏦 Banco / inversor" : "🌱 Emprendedor"}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-stone-700">Nombre</span>
              <input name="nombre" required className={input} />
            </label>
            {rol === "banco" && (
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-stone-700">Entidad</span>
                <input name="entidad" placeholder="Ej. Banco del Campo" className={input} />
              </label>
            )}
          </>
        )}
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">Email</span>
          <input name="email" type="email" required autoComplete="email" className={input} />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-stone-700">Contraseña</span>
          <input
            name="password"
            type="password"
            required
            minLength={6}
            autoComplete={modo === "registro" ? "new-password" : "current-password"}
            className={input}
          />
        </label>

        {mensaje && (
          <p
            className={`rounded-lg px-3 py-2 text-sm ${
              mensaje.tipo === "error" ? "bg-red-50 text-red-700" : "bg-campo-50 text-campo-700"
            }`}
          >
            {mensaje.texto}
          </p>
        )}

        <button
          disabled={cargando}
          className="w-full rounded-lg bg-campo-600 py-3 font-medium text-white hover:bg-campo-700 disabled:opacity-60"
        >
          {cargando ? "Un momento…" : modo === "ingresar" ? "Ingresar" : "Crear cuenta"}
        </button>
      </form>
    </div>
  );
}
