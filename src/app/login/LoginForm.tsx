"use client";

import { useState } from "react";
import Link from "next/link";
import { Landmark, Sprout } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Tipo = "banco" | "emprendedor";

const TEMAS: Record<
  Tipo,
  { icono: React.ReactNode; titulo: string; bajada: string; boton: string; foco: string; tab: string; destino: string; otro: { href: string; texto: string } }
> = {
  banco: {
    icono: <Landmark className="h-7 w-7" aria-hidden />,
    titulo: "Acceso inversores y bancos",
    bajada: "Ranking de solicitudes, fichas verificables y cartera.",
    boton: "bg-sky-700 hover:bg-sky-800",
    foco: "focus:border-sky-600 focus:ring-sky-100",
    tab: "text-sky-800",
    destino: "/banco",
    otro: { href: "/login/emprendedor", texto: "¿Sos emprendedor o productor? Entrá acá" },
  },
  emprendedor: {
    icono: <Sprout className="h-7 w-7" aria-hidden />,
    titulo: "Acceso emprendedores y productores",
    bajada: "Cargá tu proyecto, mostrá de dónde vienen tus fondos y mirá tu score.",
    boton: "bg-campo-600 hover:bg-campo-700",
    foco: "focus:border-campo-500 focus:ring-campo-100",
    tab: "text-campo-700",
    destino: "/emprendedor",
    otro: { href: "/login/inversor", texto: "¿Sos banco o inversor? Entrá acá" },
  },
};

export function LoginForm({ tipo }: { tipo: Tipo }) {
  const t = TEMAS[tipo];
  const router = useRouter();
  const [modo, setModo] = useState<"ingresar" | "registro">("ingresar");
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "error" | "ok"; texto: string; link?: { href: string; texto: string } } | null>(null);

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
            rol: tipo,
            nombre: String(form.get("nombre") ?? ""),
            entidad: tipo === "banco" ? String(form.get("entidad") ?? "") : null,
          },
        },
      });
      if (error) setMensaje({ tipo: "error", texto: error.message });
      else if (!data.session) {
        setMensaje({ tipo: "ok", texto: "Cuenta creada. Revisá tu mail para confirmarla y después ingresá." });
        setModo("ingresar");
      } else {
        router.push(t.destino);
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
    const rol = perfil?.rol;
    // Cada acceso deja pasar sólo a su tipo de cuenta (el superadmin entra por cualquiera)
    if (rol !== tipo && rol !== "superadmin") {
      await supabase.auth.signOut();
      setMensaje({
        tipo: "error",
        texto: rol === "banco" ? "Esta es una cuenta de banco / inversor." : "Esta es una cuenta de emprendedor / productor.",
        link: rol === "banco" ? { href: "/login/inversor", texto: "Ir al acceso de inversores" } : { href: "/login/emprendedor", texto: "Ir al acceso de emprendedores y productores" },
      });
      setCargando(false);
      return;
    }
    router.push(rol === "superadmin" ? "/admin" : t.destino);
    router.refresh();
  }

  const input = `w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 outline-none focus:ring-2 ${t.foco}`;

  return (
    <div className="w-full max-w-md">
      <div className="mb-6 text-center">
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-2xl ${tipo === "banco" ? "bg-sky-100 text-sky-700" : "bg-campo-100 text-campo-700"}`}>{t.icono}</span>
        <h1 className="mt-2 text-2xl font-semibold text-stone-900">{t.titulo}</h1>
        <p className="mt-1 text-stone-500">{t.bajada}</p>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="mb-6 grid grid-cols-2 rounded-lg bg-stone-100 p-1 text-sm font-medium">
          {(["ingresar", "registro"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setModo(m)}
              className={`rounded-md py-2 ${modo === m ? `bg-white shadow-sm ${t.tab}` : "text-stone-500"}`}
            >
              {m === "ingresar" ? "Ingresar" : "Crear cuenta"}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          {modo === "registro" && (
            <>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-stone-700">{tipo === "banco" ? "Tu nombre" : "Nombre o razón social"}</span>
                <input name="nombre" required className={input} />
              </label>
              {tipo === "banco" && (
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-stone-700">Entidad</span>
                  <input name="entidad" placeholder="Ej. Banco del Campo, Fondo Pampa" className={input} />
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
            <div className={`rounded-lg px-3 py-2 text-sm ${mensaje.tipo === "error" ? "bg-red-50 text-red-700" : "bg-campo-50 text-campo-700"}`}>
              {mensaje.texto}
              {mensaje.link && (
                <Link href={mensaje.link.href} className="ml-1 font-medium underline">{mensaje.link.texto}</Link>
              )}
            </div>
          )}

          <button disabled={cargando} className={`w-full rounded-lg py-3 font-medium text-white disabled:opacity-60 ${t.boton}`}>
            {cargando ? "Un momento…" : modo === "ingresar" ? "Ingresar" : "Crear cuenta"}
          </button>
        </form>
      </div>

      <p className="mt-4 text-center text-sm">
        <Link href={t.otro.href} className="text-stone-500 hover:text-stone-800">{t.otro.texto}</Link>
      </p>
    </div>
  );
}
