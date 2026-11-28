import { Check, Circle } from "lucide-react";
import { ESTADO, type NivelEstado } from "./Graficos";

/** Chip de nivel de riesgo: color + ícono + texto (nunca sólo color). */
export function ChipRiesgo({ nivel, puntaje, grande = false }: { nivel: NivelEstado; puntaje?: number; grande?: boolean }) {
  const e = ESTADO[nivel];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 ring-inset ring-black/5 ${e.fondo} ${e.texto} ${grande ? "px-3 py-1 text-sm" : "px-2 py-0.5 text-xs"}`}>
      <span style={{ color: e.color }} aria-hidden>
        {e.icono}
      </span>
      {e.label}
      {puntaje != null && <span className="tabular-nums opacity-80">· {puntaje}/100</span>}
    </span>
  );
}

export function ChipAnalizado({ fecha }: { fecha: string | null }) {
  return fecha ? (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white">
      <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
      Analizado {new Date(fecha + "T00:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "short" })}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-stone-300 px-2 py-0.5 text-xs text-stone-500">
      <Circle className="h-3 w-3" aria-hidden />
      Pendiente
    </span>
  );
}
