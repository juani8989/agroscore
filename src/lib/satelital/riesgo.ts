// =====================================================================
// Riesgo de inundación / anegamiento del lote (0 a 100)
//
//   Susceptibilidad del terreno (S_topo)  ¿el agua llega y se queda?
//     HAND 35% · posición relativa 20% · bajo sin salida 15%
//     escorrentía 15% · cuenca de aporte 15%
//   Historial satelital (S_hist)          ¿ya se inundó?
//     % de fechas con > 5% del lote con agua (Sentinel-1/2) y máximo anegado
//   Exposición climática (S_clima)        ¿viene más agua de la normal?
//     saturación del suelo 40% · lluvia 90 d vs normal 20%
//     pronóstico estacional sobre lo normal 20% · El Niño × sensibilidad de la provincia 20%
//
//   Riesgo = 45% S_topo + 25% S_hist + 30% S_clima
//   (sin datos satelitales: 60% S_topo + 40% S_clima)
//
//   Categorías: < 25 bajo · < 50 medio · < 70 alto · ≥ 70 muy alto
// =====================================================================
import { SENSIBILIDAD_NINO, type Clima } from "./clima";
import type { Terreno } from "./terreno";

export type HistorialAgua = { fechas: number; fechasConAgua: number; maxPctAnegado: number };

export type Factor = { texto: string; peso: "alto" | "medio" | "bajo" };

export type RiesgoInundacion = {
  puntaje: number;
  categoria: "bajo" | "medio" | "alto" | "muy alto";
  componentes: { terreno: number; historial: number | null; clima: number };
  factores: Factor[];
};

const clamp = (x: number) => Math.max(0, Math.min(1, x));

export function riesgoInundacion(t: Terreno, c: Clima, loteHa: number, provincia: string | null, hist: HistorialAgua | null): RiesgoInundacion {
  const factores: Factor[] = [];

  // ---------- Terreno ----------
  const fHand = t.hand < 1 ? 1 : t.hand < 2 ? 0.8 : t.hand < 4 ? 0.5 : t.hand < 8 ? 0.25 : 0.05;
  const fPos = 1 - t.posicionRelativa;
  const fBajo = t.esBajoSinSalida ? 1 : 0;
  const fEsc = t.escorrentia === "baja" ? 1 : t.escorrentia === "media" ? 0.4 : 0.1;
  const fCuenca = clamp(t.cuencaAporteHa / Math.max(loteHa * 3, 1));
  const sTopo = 0.35 * fHand + 0.2 * fPos + 0.15 * fBajo + 0.15 * fEsc + 0.15 * fCuenca;

  if (fHand >= 0.8) factores.push({ texto: `El lote está a sólo ${t.hand} m sobre el drenaje más cercano`, peso: "alto" });
  if (t.esBajoSinSalida) factores.push({ texto: "Tiene un bajo sin salida: el agua se acumula y no escurre", peso: "alto" });
  if (fPos > 0.75) factores.push({ texto: "Es de lo más bajo del entorno", peso: "medio" });
  if (t.escorrentia === "baja") factores.push({ texto: `Pendiente media de ${t.pendienteMedia}%: drenaje superficial lento`, peso: "medio" });
  if (fCuenca > 0.5) factores.push({ texto: `Recibe escurrimiento de ~${t.cuencaAporteHa} ha vecinas`, peso: "medio" });
  if (t.escorrentia === "alta") factores.push({ texto: `Pendiente de ${t.pendienteMedia}%: riesgo de erosión hídrica con lluvias intensas`, peso: "medio" });

  // ---------- Historial ----------
  let sHist: number | null = null;
  if (hist && hist.fechas > 0) {
    sHist = 0.6 * clamp((hist.fechasConAgua / hist.fechas) * 4) + 0.4 * clamp(hist.maxPctAnegado / 50);
    if (hist.fechasConAgua > 0)
      factores.push({
        texto: `Se vio agua en el lote en ${hist.fechasConAgua} de ${hist.fechas} pasadas satelitales (máximo ${Math.round(hist.maxPctAnegado)}% anegado)`,
        peso: sHist > 0.5 ? "alto" : "medio",
      });
  }

  // ---------- Clima ----------
  const intensidad = { débil: 0.4, moderado: 0.65, fuerte: 0.85, "muy fuerte": 1 } as const;
  const fNino = c.enso.fase === "niño" && c.enso.intensidad ? intensidad[c.enso.intensidad] * (SENSIBILIDAD_NINO[provincia ?? ""] ?? 0.5) : 0;
  const fSat = clamp((c.saturacion - 0.5) / 0.5);
  const fAnom = clamp(c.anomalia90d - 1);
  const fEst = Number.isFinite(c.probLluviaSobreNormal) ? clamp((c.probLluviaSobreNormal - 33) / 50) : 0.5;
  const sClima = 0.4 * fSat + 0.2 * fAnom + 0.2 * fEst + 0.2 * fNino;

  if (fNino > 0.4) factores.push({ texto: `El Niño ${c.enso.intensidad} (ONI ${c.enso.oni > 0 ? "+" : ""}${c.enso.oni}) en una zona sensible`, peso: "alto" });
  if (fSat > 0.6) factores.push({ texto: `Suelo cerca de saturación (${Math.round(c.saturacion * 100)}%)`, peso: "alto" });
  if (c.anomalia90d > 1.3) factores.push({ texto: `Llovió ${Math.round((c.anomalia90d - 1) * 100)}% más que lo normal en 90 días`, peso: "medio" });
  if (c.probLluviaSobreNormal >= 60)
    factores.push({ texto: `${c.probLluviaSobreNormal}% de probabilidad de lluvias sobre lo normal en los próximos 3 meses (ECMWF)`, peso: "medio" });

  const puntaje = Math.round(100 * (sHist == null ? 0.6 * sTopo + 0.4 * sClima : 0.45 * sTopo + 0.25 * sHist + 0.3 * sClima));
  return {
    puntaje,
    categoria: puntaje < 25 ? "bajo" : puntaje < 50 ? "medio" : puntaje < 70 ? "alto" : "muy alto",
    componentes: { terreno: Math.round(sTopo * 100), historial: sHist == null ? null : Math.round(sHist * 100), clima: Math.round(sClima * 100) },
    factores: factores.sort((a, b) => (a.peso === b.peso ? 0 : a.peso === "alto" ? -1 : b.peso === "alto" ? 1 : a.peso === "medio" ? -1 : 1)),
  };
}

/** Traduce el riesgo calculado al enum riesgo_hidrico de la tabla lotes. */
export const aRiesgoHidrico = (r: RiesgoInundacion) => (r.categoria === "bajo" ? "bajo" : r.categoria === "medio" ? "medio" : "alto");
