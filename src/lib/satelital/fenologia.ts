// =====================================================================
// Fenología: qué cultivo hay en el lote y cómo viene creciendo
//
// Cada cultivo deja una "firma" en la curva anual de NDVI: cuándo sube,
// cuándo hace pico y cuándo cae (cosecha). Calendario de la región
// pampeana / NEA (hemisferio sur):
//
//   Trigo / cebada (fina)       siembra may-jul · pico ago-oct · cosecha nov-dic
//   Maíz temprano / girasol     siembra sep-oct · pico dic-ene · cosecha feb-mar
//   Soja 1ra / maíz tardío      siembra nov-dic · pico feb-mar · cosecha abr-may
//   Doble cultivo trigo/soja 2da  dos picos: ago-oct y feb-mar
//   Pastura / pastizal          verde todo el año, poca amplitud
//   Forestal / monte            NDVI alto y estable
//   Frutales / viñedo           pico dic-feb, mínimo invernal (caducos)
//
// Es una clasificación por reglas para la demo; el paso siguiente es
// entrenar un clasificador con lotes etiquetados (p. ej. Mapa Nacional de
// Cultivos del INTA) usando estas mismas variables.
// =====================================================================
import type { Observacion } from "./copernicus";

export type Clase =
  | "fina (trigo/cebada)"
  | "maíz temprano / girasol"
  | "soja 1ra / maíz tardío"
  | "doble cultivo trigo-soja"
  | "pastura / pastizal"
  | "forestal / monte denso"
  | "monte ralo / arbustal"
  | "frutales / viñedo"
  | "barbecho / suelo desnudo"
  | "agua / anegado"
  | "indeterminado";

export type Fenologia = {
  clase: Clase;
  confianza: "alta" | "media" | "baja";
  ndviMax: number;
  ndviMin: number;
  mesPico: number; // 1-12
  picos: { fecha: string; ndvi: number }[];
  coincideConDeclarado: boolean | null;
  explicacion: string;
};

export type Crecimiento = {
  ndviActual: number;
  ndviMismaFechaAnioAnterior: number | null;
  anomalia: number | null; // diferencia absoluta vs año anterior
  tendencia30d: number; // cambio de NDVI por mes
  estado: "creciendo" | "estable" | "en caída" | "sin cultivo";
  ndmiActual: number | null; // humedad en la vegetación
  aguaPctActual: number;
};

const mes = (iso: string) => Number(iso.slice(5, 7));
const entre = (m: number, desde: number, hasta: number) => (desde <= hasta ? m >= desde && m <= hasta : m >= desde || m <= hasta);

/** Media móvil de 3 para limpiar ruido de nubes residuales. */
function suavizar(obs: Observacion[]) {
  return obs.map((o, i) => {
    const v = obs.slice(Math.max(0, i - 1), i + 2).map((x) => x.indices.NDVI!.media);
    return { fecha: o.desde, ndvi: v.reduce((s, x) => s + x, 0) / v.length };
  });
}

function picos(serie: { fecha: string; ndvi: number }[]) {
  const out: { fecha: string; ndvi: number }[] = [];
  for (let i = 1; i < serie.length - 1; i++) {
    const p = serie[i];
    if (p.ndvi < 0.45 || p.ndvi < serie[i - 1].ndvi || p.ndvi < serie[i + 1].ndvi) continue;
    // Prominencia: tiene que bajar ≥ 0.15 a ambos lados antes de otro valor mayor
    const izq = Math.min(...serie.slice(Math.max(0, i - 9), i).map((x) => x.ndvi));
    const der = Math.min(...serie.slice(i + 1, i + 10).map((x) => x.ndvi));
    if (p.ndvi - izq >= 0.15 && p.ndvi - der >= 0.15) out.push(p);
  }
  return out;
}

const PALABRAS: Record<Clase, string[]> = {
  "fina (trigo/cebada)": ["trigo", "cebada", "avena", "fina"],
  "maíz temprano / girasol": ["maíz", "maiz", "girasol"],
  "soja 1ra / maíz tardío": ["soja", "maíz", "maiz", "algodón", "algodon", "sorgo"],
  "doble cultivo trigo-soja": ["trigo", "soja 2", "doble"],
  "pastura / pastizal": ["pastura", "pastizal", "alfalfa", "verdeo", "gatton", "campo natural", "bañado", "pasto"],
  "forestal / monte denso": ["pino", "eucalipto", "forest", "monte"],
  "monte ralo / arbustal": ["monte", "arbust", "gatton"],
  "frutales / viñedo": ["malbec", "vid", "viñ", "manzana", "pera", "frut", "olivo", "cítric"],
  "barbecho / suelo desnudo": ["barbecho", "rastrojo", "campo limpio", "limpio"],
  "agua / anegado": ["bañado", "laguna", "estero"],
  indeterminado: [],
};

/** Clasifica con ≥ 10 meses de observaciones despejadas. */
export function clasificarCultivo(obs: Observacion[], usoDeclarado?: string | null): Fenologia {
  const serie = suavizar(obs);
  const vals = serie.map((s) => s.ndvi);
  const max = Math.max(...vals), min = Math.min(...vals);
  const media = vals.reduce((s, x) => s + x, 0) / vals.length;
  const amp = max - min;
  const pk = picos(serie);
  const mesPico = mes(serie[vals.indexOf(max)].fecha);
  const aguaMedia = obs.reduce((s, o) => s + o.aguaPct, 0) / obs.length;

  let clase: Clase = "indeterminado";
  let confianza: Fenologia["confianza"] = "media";
  let explicacion = "";

  if (aguaMedia > 40) {
    clase = "agua / anegado"; confianza = "alta";
    explicacion = `En promedio ${Math.round(aguaMedia)}% del lote con agua libre.`;
  } else if (media > 0.65 && amp < 0.25) {
    clase = "forestal / monte denso"; confianza = "alta";
    explicacion = `NDVI alto todo el año (media ${media.toFixed(2)}) y estable.`;
  } else if (max < 0.3) {
    clase = "barbecho / suelo desnudo";
    explicacion = `NDVI nunca supera ${max.toFixed(2)}.`;
  } else if (media < 0.4 && amp < 0.2) {
    clase = "monte ralo / arbustal";
    explicacion = `Vegetación rala y estable (media ${media.toFixed(2)}).`;
  } else if (pk.length >= 2 && pk.some((p) => entre(mes(p.fecha), 7, 10)) && pk.some((p) => entre(mes(p.fecha), 1, 4))) {
    clase = "doble cultivo trigo-soja"; confianza = "alta";
    explicacion = `Dos ciclos: pico invernal (${pk.find((p) => entre(mes(p.fecha), 7, 10))!.fecha}) y estival.`;
  } else if (min > 0.3 && amp < 0.3) {
    clase = "pastura / pastizal";
    explicacion = `Siempre verde (mín ${min.toFixed(2)}) con poca amplitud estacional.`;
  } else if (entre(mesPico, 7, 10)) {
    clase = "fina (trigo/cebada)";
    explicacion = `Un solo ciclo con pico en el mes ${mesPico}; cae en verano (cosecha nov-dic).`;
  } else if (entre(mesPico, 12, 1)) {
    clase = max > 0.75 ? "maíz temprano / girasol" : "frutales / viñedo";
    confianza = max > 0.75 ? "media" : "baja";
    explicacion = `Pico en ${mesPico === 12 ? "diciembre" : "enero"} con NDVI ${max.toFixed(2)}.`;
  } else if (entre(mesPico, 2, 4)) {
    clase = "soja 1ra / maíz tardío";
    explicacion = `Pico en ${["", "", "febrero", "marzo", "abril"][mesPico]} (NDVI ${max.toFixed(2)}), siembra de fin de primavera.`;
  } else {
    confianza = "baja";
    explicacion = "La curva no coincide con un calendario conocido.";
  }
  if (obs.length < 12) confianza = "baja";

  const decl = (usoDeclarado ?? "").toLowerCase();
  const coincide = decl ? PALABRAS[clase].some((p) => decl.includes(p)) : null;

  return {
    clase,
    confianza,
    ndviMax: Number(max.toFixed(2)),
    ndviMin: Number(min.toFixed(2)),
    mesPico,
    picos: pk.map((p) => ({ fecha: p.fecha, ndvi: Number(p.ndvi.toFixed(2)) })),
    coincideConDeclarado: clase === "indeterminado" ? null : coincide,
    explicacion,
  };
}

export function crecimiento(obs: Observacion[]): Crecimiento {
  const ult = obs[obs.length - 1];
  const t = new Date(ult.desde).getTime();
  const anio = obs.filter((o) => Math.abs(new Date(o.desde).getTime() - (t - 365 * 86400_000)) < 20 * 86400_000);
  const previo = anio.length ? anio.reduce((s, o) => s + o.indices.NDVI!.media, 0) / anio.length : null;
  const hace30 = obs.filter((o) => new Date(o.desde).getTime() >= t - 35 * 86400_000);
  const tendencia = hace30.length >= 2 ? hace30[hace30.length - 1].indices.NDVI!.media - hace30[0].indices.NDVI!.media : 0;
  const actual = ult.indices.NDVI!.media;
  return {
    ndviActual: Number(actual.toFixed(2)),
    ndviMismaFechaAnioAnterior: previo == null ? null : Number(previo.toFixed(2)),
    anomalia: previo == null ? null : Number((actual - previo).toFixed(2)),
    tendencia30d: Number(tendencia.toFixed(2)),
    estado: actual < 0.25 ? "sin cultivo" : tendencia > 0.08 ? "creciendo" : tendencia < -0.08 ? "en caída" : "estable",
    ndmiActual: ult.indices.NDMI ? Number(ult.indices.NDMI.media.toFixed(2)) : null,
    aguaPctActual: Math.round(ult.aguaPct),
  };
}
