import Link from "next/link";
import { Circle } from "lucide-react";
import { ACCIONES, ESTADO_VERIF, fechaHora, pesos } from "@/lib/format";
import type { EstadoVerificacion } from "@/lib/types";

export type ItemActividad = {
  id: number;
  created_at: string;
  actor_nombre: string | null;
  accion: string;
  solicitud_id: string | null;
  detalle: Record<string, unknown>;
  emprendedor?: string | null;
  monto?: number | null;
};

// Línea de tiempo de acciones (decisiones, pedidos de info, verificaciones, solicitudes nuevas)
export function Timeline({ items, conEmprendedor = true, linkBase = "/banco/solicitud" }: { items: ItemActividad[]; conEmprendedor?: boolean; linkBase?: string }) {
  if (items.length === 0) return <p className="py-6 text-center text-sm text-stone-500">Todavía no hay actividad.</p>;
  return (
    <ol className="relative space-y-4 border-l-2 border-stone-100 pl-6">
      {items.map((a) => {
        const acc = ACCIONES[a.accion] ?? { label: a.accion, icono: Circle, className: "bg-stone-100 text-stone-700", color: "text-stone-400" };
        const Icono = acc.icono;
        const d = a.detalle ?? {};
        return (
          <li key={a.id} className="relative">
            <span className="absolute -left-[33px] grid h-6 w-6 place-items-center rounded-full bg-white text-sm ring-2 ring-stone-100">
              <Icono className={`h-4 w-4 ${acc.color}`} aria-hidden />
            </span>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${acc.className}`}>{acc.label}</span>
              {conEmprendedor && a.emprendedor && a.solicitud_id && (
                <Link href={`${linkBase}/${a.solicitud_id}`} className="font-medium text-stone-900 hover:text-campo-700">
                  {a.emprendedor}
                </Link>
              )}
              {conEmprendedor && a.monto != null && <span className="text-stone-500">{pesos(Number(a.monto))}</span>}
              <span className="ml-auto text-xs text-stone-400">{fechaHora(a.created_at)}</span>
            </div>
            <p className="mt-1 text-sm text-stone-600">
              {a.accion === "decision_aprobada" && (
                <>TNA {String(d.tasa_anual ?? "—")}% · {String(d.plazo_meses ?? "—")} meses. </>
              )}
              {a.accion === "verificacion" && (
                <>
                  {String(d.item ?? "")}:{" "}
                  {ESTADO_VERIF[d.de as EstadoVerificacion]?.label ?? String(d.de)} →{" "}
                  <strong>{ESTADO_VERIF[d.a as EstadoVerificacion]?.label ?? String(d.a)}</strong>.{" "}
                </>
              )}
              {a.accion === "solicitud_creada" && <>Pide {pesos(Number(d.monto ?? 0))} a {String(d.plazo_meses ?? "")} meses. </>}
              {typeof d.comentario === "string" && d.comentario && <span className="italic">“{d.comentario}”</span>}
            </p>
            <p className="mt-0.5 text-xs text-stone-400">por {a.actor_nombre ?? "sistema"}</p>
          </li>
        );
      })}
    </ol>
  );
}

// Arma los items a partir de filas de `actividad` con el join a solicitudes → proyectos → emprendedores
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function aItems(filas: any[] | null): ItemActividad[] {
  return (filas ?? []).map((f) => ({
    ...f,
    emprendedor: f.solicitudes?.proyectos?.emprendedores?.nombre ?? null,
    monto: f.solicitudes?.monto ?? null,
  }));
}

export const SELECT_ACTIVIDAD = "*, solicitudes(monto, proyectos(nombre, emprendedores(nombre)))";
