import { ROLES } from "@/lib/format";

// Matriz de permisos: refleja las políticas RLS de la base (supabase/migrations)
const filas: { area: string; permisos: Record<"emprendedor" | "banco" | "superadmin", string> }[] = [
  { area: "Perfil propio", permisos: { emprendedor: "Ver y editar", banco: "Ver y editar", superadmin: "Ver y editar" } },
  { area: "Datos del emprendedor / productor (trayectoria, proyecto)", permisos: { emprendedor: "Cargar y editar lo suyo", banco: "Ver todos", superadmin: "Ver, editar y eliminar todos" } },
  { area: "Origen de fondos + comprobantes", permisos: { emprendedor: "Cargar, subir comprobante, borrar lo suyo", banco: "Ver todos · Verificar / Rechazar", superadmin: "Todo lo del banco" } },
  { area: "Solicitud de financiamiento", permisos: { emprendedor: "Crear y ver la suya", banco: "Ver todas · Cambiar estado", superadmin: "Todo lo del banco + eliminar" } },
  { area: "Plan de uso y rendiciones", permisos: { emprendedor: "Cargar y editar lo suyo", banco: "Ver · Verificar rendiciones", superadmin: "Todo lo del banco" } },
  { area: "Score", permisos: { emprendedor: "Ver el suyo + recomendaciones", banco: "Ver todos · Recalcular", superadmin: "Ver todos · Recalcular todos" } },
  { area: "Decisiones (aprobar / rechazar / pedir info)", permisos: { emprendedor: "Ver las de su solicitud", banco: "Tomar decisiones y ver todas", superadmin: "Todo lo del banco + eliminar" } },
  { area: "Historial de actividad", permisos: { emprendedor: "Ver el de su solicitud", banco: "Ver todo", superadmin: "Ver todo" } },
  { area: "Usuarios", permisos: { emprendedor: "—", banco: "—", superadmin: "Crear, editar rol, vincular, cambiar contraseña, bloquear, eliminar" } },
  { area: "Comprobantes en Storage", permisos: { emprendedor: "Subir y borrar en su carpeta", banco: "Ver todos", superadmin: "Ver todos" } },
];

export default function PermisosPage() {
  const roles = ["emprendedor", "banco", "superadmin"] as const;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Permisos por rol</h1>
        <p className="text-stone-500">
          Qué puede ver y cargar cada tipo de usuario. Lo hace cumplir la base de datos (Row Level Security), no sólo la pantalla.
        </p>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 bg-stone-50 text-left">
            <tr>
              <th className="px-4 py-3 text-xs uppercase tracking-wide text-stone-500">Área</th>
              {roles.map((r) => (
                <th key={r} className="px-4 py-3">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ROLES[r].className}`}>{ROLES[r].label}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filas.map((f) => (
              <tr key={f.area}>
                <td className="px-4 py-3 font-medium text-stone-900">{f.area}</td>
                {roles.map((r) => (
                  <td key={r} className={`px-4 py-3 ${f.permisos[r] === "—" ? "text-stone-300" : "text-stone-600"}`}>{f.permisos[r]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-stone-500">
        Un usuario nuevo que se registra sólo puede elegir <strong>banco</strong> o <strong>emprendedor / productor</strong>. El rol superadmin
        sólo lo asigna otro superadmin desde Usuarios.
      </p>
    </div>
  );
}
