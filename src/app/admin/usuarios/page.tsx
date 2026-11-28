import { Suspense } from "react";
import { UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth";
import { fechaHora, ROLES } from "@/lib/format";
import { ActionForm } from "@/components/ActionForm";
import { actualizarUsuario, bloquear, cambiarPassword, crearUsuario, eliminarUsuario } from "../actions";

type Usuario = {
  id: string; email: string; rol: string; nombre: string | null; entidad: string | null;
  created_at: string; last_sign_in_at: string | null; bloqueado: boolean;
  emprendedor_id: string | null; emprendedor_nombre: string | null; solicitudes: number; decisiones: number;
};

const input = "rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-campo-500";

export default function UsuariosPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Usuarios</h1>
        <p className="text-stone-500">Crear, editar rol y datos, vincular a un emprendedor / productor, cambiar contraseña, bloquear o eliminar.</p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-stone-200/60" />}>
        <Usuarios />
      </Suspense>
    </div>
  );
}

async function Usuarios() {
  const yo = await requireSuperadmin();
  const supabase = await createClient();
  const [{ data, error }, { data: emps }] = await Promise.all([
    supabase.rpc("admin_usuarios"),
    supabase.from("emprendedores").select("id, nombre, user_id").order("nombre"),
  ]);
  if (error) return <p className="rounded-lg bg-red-50 p-4 text-red-700">{error.message}</p>;
  const usuarios = (data ?? []) as Usuario[];
  const emprendedores = (emps ?? []) as { id: string; nombre: string; user_id: string | null }[];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-stone-900"><UserPlus className="h-5 w-5 text-violet-700" aria-hidden /> Nuevo usuario</h2>
        <ActionForm action={crearUsuario} boton="Crear usuario" className="grid items-end gap-2 md:grid-cols-7">
          <input name="email" type="email" required placeholder="email@ejemplo.com" className={`${input} md:col-span-2`} />
          <input name="password" required minLength={6} placeholder="Contraseña" className={input} />
          <select name="rol" defaultValue="banco" className={input}>
            <option value="banco">Banco</option>
            <option value="emprendedor">Emprendedor / productor</option>
            <option value="superadmin">Superadmin</option>
          </select>
          <input name="nombre" placeholder="Nombre" className={input} />
          <input name="entidad" placeholder="Entidad (si es banco)" className={input} />
          <select name="emprendedor_id" defaultValue="" className={`${input} md:col-span-2`}>
            <option value="">Vincular a emprendedor / productor (opcional)</option>
            {emprendedores.filter((e) => !e.user_id).map((e) => (
              <option key={e.id} value={e.id}>{e.nombre}</option>
            ))}
          </select>
        </ActionForm>
      </section>

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="grid grid-cols-[1.6fr_0.8fr_1.2fr_1fr_1fr_auto] gap-3 border-b border-stone-200 bg-stone-50 px-4 py-3 text-xs font-medium uppercase tracking-wide text-stone-500">
          <span>Usuario</span><span>Rol</span><span>Cargado / vinculado</span><span>Alta</span><span>Último ingreso</span><span />
        </div>
        {usuarios.map((u) => {
          const rol = ROLES[u.rol] ?? ROLES.emprendedor;
          const soyYo = u.id === yo.id;
          return (
            <details key={u.id} className="group border-b border-stone-100 last:border-0">
              <summary className="grid cursor-pointer list-none grid-cols-[1.6fr_0.8fr_1.2fr_1fr_1fr_auto] items-center gap-3 px-4 py-3 text-sm hover:bg-stone-50">
                <span>
                  <span className="font-medium text-stone-900">{u.nombre ?? "—"}</span>
                  {soyYo && <span className="ml-1 text-xs text-violet-600">(vos)</span>}
                  <span className="block text-stone-500">{u.email}</span>
                </span>
                <span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${rol.className}`}>{rol.label}</span>
                  {u.bloqueado && <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Bloqueado</span>}
                </span>
                <span className="text-stone-600">
                  {u.rol === "emprendedor"
                    ? u.emprendedor_nombre
                      ? `${u.emprendedor_nombre} · ${u.solicitudes} solicitud(es)`
                      : <span className="text-amber-700">Sin emprendedor / productor vinculado</span>
                    : u.rol === "banco"
                      ? `${u.entidad ?? "—"} · ${u.decisiones} decisión(es)`
                      : "Acceso total"}
                </span>
                <span className="text-stone-500">{fechaHora(u.created_at)}</span>
                <span className="text-stone-500">{u.last_sign_in_at ? fechaHora(u.last_sign_in_at) : "Nunca"}</span>
                <span className="text-stone-400 group-open:rotate-90">▶</span>
              </summary>

              <div className="grid gap-4 bg-stone-50 px-4 py-4 md:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Datos y acceso</p>
                  <ActionForm action={actualizarUsuario} boton="Guardar" className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={u.id} />
                    <select name="rol" defaultValue={u.rol} className={input} disabled={soyYo}>
                      <option value="banco">Banco</option>
                      <option value="emprendedor">Emprendedor / productor</option>
                      <option value="superadmin">Superadmin</option>
                    </select>
                    {soyYo && <input type="hidden" name="rol" value="superadmin" />}
                    <input name="nombre" defaultValue={u.nombre ?? ""} placeholder="Nombre" className={input} />
                    <input name="entidad" defaultValue={u.entidad ?? ""} placeholder="Entidad" className={input} />
                    <select name="emprendedor_id" defaultValue={u.emprendedor_id ?? ""} className={input}>
                      <option value="">Sin emprendedor vinculado</option>
                      {emprendedores.filter((e) => !e.user_id || e.id === u.emprendedor_id).map((e) => (
                        <option key={e.id} value={e.id}>{e.nombre}</option>
                      ))}
                    </select>
                  </ActionForm>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Seguridad</p>
                  <ActionForm action={cambiarPassword} boton="Cambiar contraseña" className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="id" value={u.id} />
                    <input name="password" minLength={6} required placeholder="Nueva contraseña" className={input} />
                  </ActionForm>
                  {!soyYo && (
                    <div className="flex flex-wrap items-center gap-2">
                      <ActionForm
                        action={bloquear}
                        boton={u.bloqueado ? "Desbloquear" : "Bloquear acceso"}
                        botonClass="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm text-stone-700 hover:bg-amber-50"
                        className="flex items-center gap-2"
                      >
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="bloquear" value={u.bloqueado ? "0" : "1"} />
                      </ActionForm>
                      <ActionForm
                        action={eliminarUsuario}
                        boton="Eliminar usuario"
                        confirmar={`¿Eliminar a ${u.email}? Esto no se puede deshacer (los datos del emprendedor quedan, sin usuario).`}
                        botonClass="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
                        className="flex items-center gap-2"
                      >
                        <input type="hidden" name="id" value={u.id} />
                      </ActionForm>
                    </div>
                  )}
                </div>
              </div>
            </details>
          );
        })}
      </section>
    </div>
  );
}
