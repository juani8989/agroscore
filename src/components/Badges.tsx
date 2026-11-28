import { CATEGORIA, ESTADO_SOLICITUD, ESTADO_VERIF } from "@/lib/format";
import type { Categoria, EstadoSolicitud, EstadoVerificacion } from "@/lib/types";

export function CategoriaBadge({ categoria, grande = false }: { categoria: Categoria | null; grande?: boolean }) {
  if (!categoria) return <span className="text-stone-400">—</span>;
  return (
    <span
      title={CATEGORIA[categoria].texto}
      className={`inline-grid place-items-center rounded-lg font-bold ${CATEGORIA[categoria].className} ${
        grande ? "h-14 w-14 text-3xl" : "h-7 w-7 text-sm"
      }`}
    >
      {categoria}
    </span>
  );
}

export function EstadoBadge({ estado }: { estado: EstadoSolicitud }) {
  const e = ESTADO_SOLICITUD[estado];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${e.className}`}>{e.label}</span>;
}

export function VerifBadge({ estado }: { estado: EstadoVerificacion }) {
  const e = ESTADO_VERIF[estado];
  return (
    <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ${e.className}`}>
      {e.label}
    </span>
  );
}

// Barra de score 0-1000
export function ScoreBar({ score }: { score: number | null }) {
  if (score == null) return <span className="text-stone-400">Sin score</span>;
  const pct = score / 10;
  const color = score >= 800 ? "bg-emerald-600" : score >= 650 ? "bg-lime-500" : score >= 500 ? "bg-amber-500" : "bg-red-600";
  return (
    <div className="flex items-center gap-3">
      <span className="w-10 text-right tabular-nums font-semibold tabular-nums text-stone-900">{score}</span>
      <div className="h-2 w-28 overflow-hidden rounded-full bg-stone-200">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
