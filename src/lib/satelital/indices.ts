// =====================================================================
// Índices espectrales y "filtros" RGB (evalscripts de Sentinel Hub)
//
// Se ejecutan del lado de Copernicus Data Space (Process API para
// imágenes, Statistical API para series de tiempo por lote). Sentinel-2
// L2A: 10 m (B02 B03 B04 B08), 20 m (B05 B8A B11 B12 SCL).
//
// Máscara de nubes con SCL (Scene Classification): se descartan sombras
// (3), nubes medias/altas (8, 9), cirros (10) y nieve (11).
// =====================================================================

/** Qué mide cada índice y cómo leerlo. Lo usa la UI y la documentación. */
export const INDICES = {
  NDVI: {
    nombre: "NDVI",
    formula: "(B08 - B04) / (B08 + B04)",
    mide: "Vigor y biomasa verde",
    lectura: "< 0.2 suelo desnudo o agua · 0.2–0.5 cultivo emergiendo o pastura rala · > 0.6 cultivo pleno",
  },
  EVI: {
    nombre: "EVI",
    formula: "2.5 (B08 - B04) / (B08 + 6 B04 - 7.5 B02 + 1)",
    mide: "Vigor en canopeos densos (no se satura como el NDVI)",
    lectura: "Útil en maíz y forestales en pico de biomasa",
  },
  SAVI: {
    nombre: "SAVI",
    formula: "1.5 (B08 - B04) / (B08 + B04 + 0.5)",
    mide: "Vigor corrigiendo el brillo del suelo",
    lectura: "Mejor que NDVI en emergencia y zonas semiáridas (Salta, Chaco)",
  },
  NDRE: {
    nombre: "NDRE",
    formula: "(B8A - B05) / (B8A + B05)",
    mide: "Clorofila / nitrógeno (red edge)",
    lectura: "Cae antes que el NDVI ante estrés o falta de N",
  },
  NDMI: {
    nombre: "NDMI",
    formula: "(B08 - B11) / (B08 + B11)",
    mide: "Agua en la vegetación",
    lectura: "< 0 estrés hídrico · 0–0.2 moderado · > 0.4 sin estrés / anegamiento posible",
  },
  NDWI: {
    nombre: "NDWI (McFeeters)",
    formula: "(B03 - B08) / (B03 + B08)",
    mide: "Agua libre en superficie",
    lectura: "> 0 agua o suelo saturado",
  },
  MNDWI: {
    nombre: "MNDWI",
    formula: "(B03 - B11) / (B03 + B11)",
    mide: "Agua libre, separa mejor agua de suelo construido/húmedo",
    lectura: "> 0.1 agua; se usa para el % de lote anegado",
  },
  BSI: {
    nombre: "BSI",
    formula: "((B11 + B04) - (B08 + B02)) / ((B11 + B04) + (B08 + B02))",
    mide: "Suelo desnudo",
    lectura: "> 0.1 lote en barbecho, recién sembrado o erosionado",
  },
} as const;

export type IndiceId = keyof typeof INDICES;

const SCL_INVALIDO = "[3, 8, 9, 10, 11]";

/**
 * Series por lote: un único evalscript devuelve todos los índices como
 * bandas separadas; la Statistical API calcula media/percentiles por fecha
 * dentro del polígono, descartando píxeles nublados.
 */
export const EVALSCRIPT_ESTADISTICAS = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B02","B03","B04","B05","B08","B8A","B11","SCL","dataMask"] }],
    output: [
      { id: "indices", bands: ["NDVI","EVI","SAVI","NDRE","NDMI","NDWI","MNDWI","BSI"], sampleType: "FLOAT32" },
      { id: "agua", bands: 1, sampleType: "UINT8" },
      { id: "dataMask", bands: 1 }
    ]
  };
}
function nd(a, b) { return (a + b) === 0 ? 0 : (a - b) / (a + b); }
function evaluatePixel(s) {
  var valido = s.dataMask === 1 && ${SCL_INVALIDO}.indexOf(s.SCL) === -1;
  var ndvi = nd(s.B08, s.B04);
  var mndwi = nd(s.B03, s.B11);
  return {
    indices: [
      ndvi,
      2.5 * (s.B08 - s.B04) / (s.B08 + 6 * s.B04 - 7.5 * s.B02 + 1),
      1.5 * (s.B08 - s.B04) / (s.B08 + s.B04 + 0.5),
      nd(s.B8A, s.B05),
      nd(s.B08, s.B11),
      nd(s.B03, s.B08),
      mndwi,
      nd(s.B11 + s.B04, s.B08 + s.B02)
    ],
    // Píxel con agua libre: MNDWI alto y sin vegetación
    agua: [mndwi > 0.1 && ndvi < 0.2 ? 1 : 0],
    dataMask: [valido ? 1 : 0]
  };
}`;

/**
 * Sentinel-1 (radar, ve a través de nubes: clave en temporada de lluvias).
 * Agua libre = retrodispersión VV muy baja (< -18 dB). Se usa para medir
 * con qué frecuencia el lote estuvo anegado aunque esté nublado.
 */
export const EVALSCRIPT_S1_AGUA = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ["VV", "VH", "dataMask"] }],
    output: [
      { id: "radar", bands: ["VV_dB", "VH_dB"], sampleType: "FLOAT32" },
      { id: "agua", bands: 1, sampleType: "UINT8" },
      { id: "dataMask", bands: 1 }
    ]
  };
}
function db(x) { return x > 0 ? 10 * Math.log(x) / Math.LN10 : -40; }
function evaluatePixel(s) {
  var vv = db(s.VV);
  return { radar: [vv, db(s.VH)], agua: [vv < -18 ? 1 : 0], dataMask: [s.dataMask] };
}`;

// ---------- "Filtros" RGB para mostrar al banco (Process API → PNG) ----------
function rgb(nombre: string, descripcion: string, cuerpo: string, bandas: string[]) {
  return {
    nombre,
    descripcion,
    evalscript: `//VERSION=3
function setup() { return { input: [{ bands: ${JSON.stringify([...bandas, "dataMask"])} }], output: { bands: 4 } }; }
function nd(a, b) { return (a + b) === 0 ? 0 : (a - b) / (a + b); }
function evaluatePixel(s) { ${cuerpo} }`,
  };
}

// Rampa de color: rojo (bajo) → amarillo → verde (alto)
const RAMPA_VERDE = `
  var t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  var r = t < 0.5 ? 1 : 2 * (1 - t), g = t < 0.5 ? 2 * t : 1;
  return [r * 0.9, g * 0.75, 0.15, s.dataMask];`;
// Rampa de agua: marrón (seco) → blanco → azul (húmedo)
const RAMPA_AGUA = `
  var t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t < 0.5 ? [0.55 + 0.45 * 2 * t, 0.35 + 0.65 * 2 * t, 0.2 + 0.8 * 2 * t, s.dataMask]
                 : [1 - 2 * (t - 0.5), 1 - 1.4 * (t - 0.5), 1, s.dataMask];`;

export const FILTROS_RGB = {
  color_real: rgb("Color real", "B04 B03 B02 — como lo ve el ojo", "return [2.5 * s.B04, 2.5 * s.B03, 2.5 * s.B02, s.dataMask];", ["B02", "B03", "B04"]),
  falso_color: rgb(
    "Falso color infrarrojo",
    "B08 B04 B03 — la vegetación sana se ve roja intensa; agua negra",
    "return [2.5 * s.B08, 2.5 * s.B04, 2.5 * s.B03, s.dataMask];",
    ["B03", "B04", "B08"],
  ),
  agricultura: rgb(
    "Agricultura",
    "B11 B08 B02 — distingue cultivos (verde brillante), suelo desnudo (marrón) y rastrojo",
    "return [2.5 * s.B11, 2.5 * s.B08, 2.5 * s.B02, s.dataMask];",
    ["B02", "B08", "B11"],
  ),
  humedad_swir: rgb(
    "SWIR humedad",
    "B12 B8A B04 — suelo húmedo y agua en tonos oscuros/azules; suelo seco claro",
    "return [2.5 * s.B12, 2.5 * s.B8A, 2.5 * s.B04, s.dataMask];",
    ["B04", "B8A", "B12"],
  ),
  ndvi: rgb("NDVI", "Vigor de la vegetación", `var v = nd(s.B08, s.B04), lo = 0, hi = 0.85;${RAMPA_VERDE}`, ["B04", "B08"]),
  ndre: rgb("NDRE", "Clorofila / nitrógeno", `var v = nd(s.B8A, s.B05), lo = 0, hi = 0.6;${RAMPA_VERDE}`, ["B05", "B8A"]),
  ndmi: rgb("NDMI", "Humedad en la vegetación", `var v = nd(s.B08, s.B11), lo = -0.3, hi = 0.5;${RAMPA_AGUA}`, ["B08", "B11"]),
  agua: rgb(
    "Agua libre (MNDWI)",
    "Azul = agua o anegamiento; resto en gris",
    "var w = nd(s.B03, s.B11); return w > 0.1 ? [0.1, 0.35, 0.95, s.dataMask] : [0.6 * s.B04 * 3, 0.6 * s.B04 * 3, 0.6 * s.B04 * 3, s.dataMask];",
    ["B03", "B04", "B11"],
  ),
} as const;

export type FiltroId = keyof typeof FILTROS_RGB;
