// Utilidades geográficas mínimas (sin dependencias) para polígonos GeoJSON en WGS84.

export type Punto = [lng: number, lat: number];
export type Poligono = { type: "Polygon"; coordinates: Punto[][] };
export type BBox = [minLng: number, minLat: number, maxLng: number, maxLat: number];

const M_POR_GRADO_LAT = 111_320;
export const mPorGradoLng = (lat: number) => M_POR_GRADO_LAT * Math.cos((lat * Math.PI) / 180);

export function bbox(p: Poligono): BBox {
  const pts = p.coordinates[0];
  return [
    Math.min(...pts.map((c) => c[0])),
    Math.min(...pts.map((c) => c[1])),
    Math.max(...pts.map((c) => c[0])),
    Math.max(...pts.map((c) => c[1])),
  ];
}

export function centroide(p: Poligono): Punto {
  const [a, b, c, d] = bbox(p);
  return [(a + c) / 2, (b + d) / 2];
}

/** Agranda el bbox `metros` hacia cada lado (para mirar la cuenca alrededor del lote). */
export function expandir([a, b, c, d]: BBox, metros: number): BBox {
  const lat = (b + d) / 2;
  const dLat = metros / M_POR_GRADO_LAT;
  const dLng = metros / mPorGradoLng(lat);
  return [a - dLng, b - dLat, c + dLng, d + dLat];
}

/** Ray casting. */
export function dentro([x, y]: Punto, p: Poligono): boolean {
  const pts = p.coordinates[0];
  let adentro = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) adentro = !adentro;
  }
  return adentro;
}

/** Área aproximada en hectáreas (proyección equirectangular local; error < 1% a escala de lote). */
export function hectareas(p: Poligono): number {
  const pts = p.coordinates[0];
  const lat0 = pts.reduce((a, c) => a + c[1], 0) / pts.length;
  const kx = mPorGradoLng(lat0);
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    s += pts[i][0] * kx * pts[i + 1][1] * M_POR_GRADO_LAT - pts[i + 1][0] * kx * pts[i][1] * M_POR_GRADO_LAT;
  }
  return Math.abs(s) / 2 / 10_000;
}

/** Grilla regular de n×n puntos sobre un bbox (fila 0 = norte). */
export function grilla([a, b, c, d]: BBox, n: number): { puntos: Punto[]; dx: number; dy: number } {
  const puntos: Punto[] = [];
  for (let i = 0; i < n; i++) {
    const lat = d - ((d - b) * i) / (n - 1);
    for (let j = 0; j < n; j++) puntos.push([a + ((c - a) * j) / (n - 1), lat]);
  }
  const lat = (b + d) / 2;
  return { puntos, dx: ((c - a) / (n - 1)) * mPorGradoLng(lat), dy: ((d - b) / (n - 1)) * M_POR_GRADO_LAT };
}

/** Rectángulo aproximado de `ha` hectáreas centrado en un punto (cuando el lote no tiene polígono dibujado). */
export function cuadradoDesde(lat: number, lng: number, ha: number): Poligono {
  const medio = Math.sqrt(ha * 10_000) / 2;
  const dLat = medio / M_POR_GRADO_LAT;
  const dLng = medio / mPorGradoLng(lat);
  return {
    type: "Polygon",
    coordinates: [[
      [lng - dLng, lat - dLat],
      [lng + dLng, lat - dLat],
      [lng + dLng, lat + dLat],
      [lng - dLng, lat + dLat],
      [lng - dLng, lat - dLat],
    ]],
  };
}
