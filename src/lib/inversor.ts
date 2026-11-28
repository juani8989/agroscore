import type { FilaRanking } from "./types";

export type PerfilInversor = {
  id: string;
  tipo: "banco" | "fondo" | "inversor_individual" | "cooperativa" | "otro";
  descripcion: string | null;
  capital_disponible: number | null;
  monto_min: number | null;
  monto_max: number | null;
  plazo_max_meses: number | null;
  score_min: number;
  tasa_objetivo: number | null;
  actividades: string[];
  provincias: string[];
  tamanios: string[];
  solo_verificados: boolean;
};

export type Tamanio = "pequeno" | "mediano" | "grande";

export const TAMANIOS: Record<Tamanio, { label: string; detalle: string; className: string }> = {
  pequeno: { label: "Pequeño", detalle: "hasta 100 ha o $20 M", className: "bg-lime-100 text-lime-800" },
  mediano: { label: "Mediano", detalle: "100 a 500 ha o $20–70 M", className: "bg-amber-100 text-amber-800" },
  grande: { label: "Grande", detalle: "más de 500 ha o $70 M", className: "bg-stone-200 text-stone-800" },
};

// Tamaño del proyecto: por hectáreas si tiene tierra; si no (apicultura, agtech…), por monto pedido
export function tamanio(ha: number | null | undefined, monto: number): Tamanio {
  if (ha && ha > 0) return ha <= 100 ? "pequeno" : ha <= 500 ? "mediano" : "grande";
  return monto <= 20_000_000 ? "pequeno" : monto <= 70_000_000 ? "mediano" : "grande";
}

export const TIPOS_INVERSOR: Record<PerfilInversor["tipo"], string> = {
  banco: "Banco",
  fondo: "Fondo de inversión",
  inversor_individual: "Inversor individual",
  cooperativa: "Cooperativa / mutual",
  otro: "Otro",
};

// Qué criterios del perfil cumple una solicitud (para recomendar y explicar por qué)
export function evaluar(f: FilaRanking, p: PerfilInversor) {
  const monto = Number(f.monto);
  const criterios = [
    { ok: (f.score ?? 0) >= p.score_min, texto: `score ${f.score ?? "—"} (mínimo ${p.score_min})` },
    { ok: p.monto_min == null || monto >= Number(p.monto_min), texto: "monto ≥ mínimo" },
    { ok: p.monto_max == null || monto <= Number(p.monto_max), texto: "monto ≤ máximo" },
    { ok: p.plazo_max_meses == null || f.plazo_meses <= p.plazo_max_meses, texto: `plazo ${f.plazo_meses} m` },
    { ok: p.actividades.length === 0 || p.actividades.includes(f.actividad), texto: "actividad" },
    { ok: p.provincias.length === 0 || (!!f.provincia && p.provincias.includes(f.provincia)), texto: "provincia" },
    { ok: !p.tamanios?.length || p.tamanios.includes(tamanio(f.hectareas == null ? null : Number(f.hectareas), monto)), texto: "tamaño" },
  ];
  const cumple = criterios.filter((c) => c.ok).length;
  return { coincide: cumple === criterios.length, cumple, total: criterios.length, faltan: criterios.filter((c) => !c.ok).map((c) => c.texto) };
}

export const ABIERTAS = ["pendiente", "en_revision", "info_requerida"];
