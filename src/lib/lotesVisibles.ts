// Lotes que se muestran en la app: solo los cotejados con catastro y con datos duros
// (análisis satelital guardado en data/analisis). Los demás siguen en la base (y en el score),
// pero no aparecen en mapas, fichas ni listados.
export const LOTES_CONSTATADOS = new Set(["La Esperanza", "Finca familiar Valle de Uco", "Estero San Juan"]);

export const esLoteVisible = (l: { nombre?: string | null }) => !!l.nombre && LOTES_CONSTATADOS.has(l.nombre);

/** Saca textos (recomendaciones, ajustes) que nombran un lote oculto. */
export function sinLotesOcultos<T extends { texto?: string; t?: string }>(items: T[], nombresOcultos: string[]) {
  if (!nombresOcultos.length) return items;
  return items.filter((it) => {
    const txt = it.texto ?? it.t ?? "";
    return !nombresOcultos.some((n) => txt.includes(n));
  });
}
