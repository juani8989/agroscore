// =====================================================================
// Terreno: pendientes, escorrentía y cuenca de aporte del lote
//
// Fuente: Copernicus DEM GLO-90 vía Open-Meteo Elevation API (gratis,
// sin clave, 100 puntos por pedido). Se arma una grilla que cubre el lote
// y un buffer alrededor para ver de dónde le llega el agua.
//
// Con el DEM se calcula, celda por celda:
//   · Pendiente (%)                       → escorrentía / erosión
//   · Dirección de flujo D8               → hacia dónde escurre
//   · Acumulación de flujo                → cuenca de aporte (ha que drenan al lote)
//   · TWI = ln(a / tan β)                 → tendencia a saturarse
//   · HAND (altura sobre el drenaje)      → cuánto más alto está el lote que el
//                                           cauce/bajo más cercano: < 2 m es inundable
//   · Bajos sin salida (sumideros)        → lagunas temporarias típicas de la pampa
//
// Precisión: celdas de ~150–400 m y 1 m de resolución vertical. Sirve para
// clasificar riesgo, no para proyecto hidráulico. Con credenciales de
// Copernicus se puede pasar a DEM GLO-30 (30 m).
// =====================================================================
import { bbox, dentro, expandir, grilla, type Poligono } from "./geo";
import { cacheDisco, fetchConReintento } from "./http";

const ELEV_URL = "https://api.open-meteo.com/v1/elevation";

const UN_ANIO = 365 * 86400_000;

// La elevación no cambia: se cachea en disco por grilla
const elevaciones = (puntos: [number, number][]) =>
  cacheDisco(`elev:${puntos.map((p) => p.map((x) => x.toFixed(5)).join(",")).join(";")}`, UN_ANIO, () => elevacionesApi(puntos));

async function elevacionesApi(puntos: [number, number][]): Promise<number[]> {
  const out: number[] = [];
  for (let i = 0; i < puntos.length; i += 100) {
    const lote = puntos.slice(i, i + 100);
    const url = `${ELEV_URL}?latitude=${lote.map((p) => p[1].toFixed(5)).join(",")}&longitude=${lote.map((p) => p[0].toFixed(5)).join(",")}`;
    const res = await fetchConReintento(url);
    if (!res.ok) throw new Error(`Elevación: ${res.status}`);
    out.push(...((await res.json()) as { elevation: number[] }).elevation);
  }
  return out;
}

export type Terreno = {
  elevacionMedia: number; // m s.n.m.
  desnivelLote: number; // m entre punto más alto y más bajo del lote
  pendienteMedia: number; // %
  pendienteMax: number; // %
  posicionRelativa: number; // 0 = el lote es lo más bajo del entorno, 1 = lo más alto
  hand: number; // m sobre el drenaje más cercano
  twi: number; // índice topográfico de humedad (media en el lote)
  cuencaAporteHa: number; // ha de afuera que escurren hacia el lote
  esBajoSinSalida: boolean; // el lote contiene un sumidero (bajo/laguna)
  escorrentia: "baja" | "media" | "alta"; // velocidad con que el agua se va del lote
  celdaM: number; // tamaño de celda usado
  /** Grilla para dibujar el relieve: n×n cotas (fila 0 = norte), celdas del lote y acumulación de flujo */
  grilla: { n: number; z: number[]; lote: number[]; acum: number[]; hand: number[] };
};

// Vecinos D8: [di, dj, distancia relativa]
const D8: [number, number, number][] = [
  [-1, -1, Math.SQRT2], [-1, 0, 1], [-1, 1, Math.SQRT2],
  [0, -1, 1], [0, 1, 1],
  [1, -1, Math.SQRT2], [1, 0, 1], [1, 1, Math.SQRT2],
];

export async function analizarTerreno(poligono: Poligono, opciones?: { n?: number; bufferM?: number }): Promise<Terreno> {
  const [a, b, c, d] = bbox(poligono);
  const ladoM = Math.max((c - a) * 111_320 * Math.cos((((b + d) / 2) * Math.PI) / 180), (d - b) * 111_320);
  const bufferM = opciones?.bufferM ?? Math.max(1500, ladoM * 1.5);
  const n = opciones?.n ?? 14; // 196 puntos = 2 consultas (cacheadas para siempre)
  const caja = expandir([a, b, c, d], bufferM);
  const { puntos, dx, dy } = grilla(caja, n);
  const z = await elevaciones(puntos);
  const idx = (i: number, j: number) => i * n + j;
  const enRango = (i: number, j: number) => i >= 0 && j >= 0 && i < n && j < n;
  const areaCelda = dx * dy; // m²

  // Celdas del lote (si el lote es más chico que una celda, la más cercana al centro)
  let delLote = puntos.map((p, k) => (dentro(p, poligono) ? k : -1)).filter((k) => k >= 0);
  if (delLote.length === 0) {
    const cx = (a + c) / 2, cy = (b + d) / 2;
    let mejor = 0, dmin = Infinity;
    puntos.forEach((p, k) => {
      const dd = (p[0] - cx) ** 2 + (p[1] - cy) ** 2;
      if (dd < dmin) { dmin = dd; mejor = k; }
    });
    delLote = [mejor];
  }
  const enLote = new Set(delLote);

  // Pendiente (diferencias centradas) y dirección D8
  const pendiente = new Array<number>(n * n).fill(0);
  const destino = new Array<number>(n * n).fill(-1);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const k = idx(i, j);
      const zx = (z[idx(i, Math.min(j + 1, n - 1))] - z[idx(i, Math.max(j - 1, 0))]) / (dx * (j === 0 || j === n - 1 ? 1 : 2));
      const zy = (z[idx(Math.min(i + 1, n - 1), j)] - z[idx(Math.max(i - 1, 0), j)]) / (dy * (i === 0 || i === n - 1 ? 1 : 2));
      pendiente[k] = Math.hypot(zx, zy) * 100;
      let mejor = 0;
      for (const [di, dj, dist] of D8) {
        if (!enRango(i + di, j + dj)) continue;
        const caida = (z[k] - z[idx(i + di, j + dj)]) / (dist * (di && dj ? Math.hypot(dx, dy) / Math.SQRT2 : di ? dy : dx));
        if (caida > mejor) { mejor = caida; destino[k] = idx(i + di, j + dj); }
      }
    }
  }

  // Zonas planas (muy comunes en la pampa con DEM de 1 m de resolución vertical):
  // si no hay vecino más bajo, el agua sigue por un vecino de igual cota hacia
  // el punto más bajo del recorte. La distancia baja estrictamente → no hay ciclos.
  const kMin = z.indexOf(Math.min(...z));
  const distMin = (k: number) => Math.hypot(Math.floor(k / n) - Math.floor(kMin / n), (k % n) - (kMin % n));
  const pozo = new Array<boolean>(n * n).fill(false);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const k = idx(i, j);
      if (destino[k] >= 0) continue;
      const vecinos = D8.filter(([di, dj]) => enRango(i + di, j + dj)).map(([di, dj]) => idx(i + di, j + dj));
      if (vecinos.every((v) => z[v] > z[k])) { pozo[k] = true; continue; } // bajo real: todos los vecinos más altos
      const llano = vecinos.filter((v) => z[v] === z[k] && distMin(v) < distMin(k)).sort((p, q) => distMin(p) - distMin(q));
      if (llano.length) destino[k] = llano[0];
    }
  }

  // Acumulación de flujo: de la celda más alta a la más baja (en empates, la más lejana al mínimo primero)
  const acum = new Array<number>(n * n).fill(1);
  [...z.keys()].sort((p, q) => z[q] - z[p] || distMin(q) - distMin(p)).forEach((k) => {
    if (destino[k] >= 0) acum[destino[k]] += acum[k];
  });

  // Red de drenaje: celdas con mucha área aportante (≈ top 8%) o bajos reales
  const umbral = [...acum].sort((p, q) => q - p)[Math.floor(n * n * 0.08)];
  const drenaje = (k: number) => acum[k] >= umbral || destino[k] < 0;
  const hand = z.map((zk, k) => {
    let actual = k, pasos = 0;
    while (!drenaje(actual) && pasos++ < n * n) actual = destino[actual];
    return Math.max(0, zk - z[actual]);
  });

  // Cuenca de aporte: celdas fuera del lote cuyo camino de flujo entra al lote
  let externas = 0;
  for (let k = 0; k < n * n; k++) {
    if (enLote.has(k)) continue;
    let actual = destino[k], pasos = 0;
    while (actual >= 0 && pasos++ < n * n) {
      if (enLote.has(actual)) { externas++; break; }
      actual = destino[actual];
    }
  }

  const prom = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const zLote = delLote.map((k) => z[k]);
  const pLote = delLote.map((k) => pendiente[k]);
  const twiLote = delLote.map((k) => {
    const aEsp = (acum[k] * areaCelda) / Math.sqrt(areaCelda);
    return Math.log(aEsp / Math.max(pendiente[k] / 100, 0.001)); // tan β = pendiente/100
  });
  const zMin = Math.min(...z), zMax = Math.max(...z);
  const pendienteMedia = prom(pLote);

  return {
    elevacionMedia: Math.round(prom(zLote)),
    desnivelLote: Math.max(...zLote) - Math.min(...zLote),
    pendienteMedia: Number(pendienteMedia.toFixed(2)),
    pendienteMax: Number(Math.max(...pLote).toFixed(2)),
    posicionRelativa: zMax > zMin ? Number(((prom(zLote) - zMin) / (zMax - zMin)).toFixed(2)) : 0.5,
    hand: Number(prom(delLote.map((k) => hand[k])).toFixed(1)),
    twi: Number(prom(twiLote).toFixed(1)),
    cuencaAporteHa: Math.round((externas * areaCelda) / 10_000),
    // Sumidero interior (en el borde de la grilla "no tener salida" es sólo el límite del recorte)
    esBajoSinSalida: delLote.some((k) => {
      const i = Math.floor(k / n), j = k % n;
      return pozo[k] && i > 0 && j > 0 && i < n - 1 && j < n - 1;
    }),
    // < 0.5 %: el agua queda; 0.5–3 %: escurre; > 3 %: escurre rápido (riesgo de erosión, no de anegamiento)
    escorrentia: pendienteMedia < 0.5 ? "baja" : pendienteMedia < 3 ? "media" : "alta",
    celdaM: Math.round((dx + dy) / 2),
    grilla: { n, z, lote: delLote, acum, hand: hand.map((h) => Math.round(h * 10) / 10) },
  };
}
