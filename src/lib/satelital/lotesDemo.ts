// Lotes de demo y resultados guardados por `npm run analizar -- --guardar`.
// Los lotes salen de supabase/seed_lotes.sql para no duplicar los datos.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { AnalisisLote } from "./analizar";
import type { VerificacionCatastral } from "./catastro";
import type { HuellaCarbono } from "./carbono";
import { cuadradoDesde } from "./geo";

export type LoteDemo = {
  id: string;
  proyecto: string;
  nombre: string;
  hectareas: number;
  tenencia: string;
  uso_actual: string | null;
  localidad: string;
  provincia: string;
  lat: number;
  lng: number;
  conPoligono: boolean;
  /** Contorno real trazado sobre imagen satelital ([lng, lat]); si no hay, se usa un rectángulo aproximado */
  contorno: [number, number][] | null;
};

export type ResultadoGuardado = AnalisisLote & {
  id: string;
  proyecto: string;
  lote: { nombre: string; hectareas: number; uso_actual: string | null; provincia: string | null; lat: number | null; lng: number | null };
  imagenes: string[];
  /** Recuadro del panorama del área (imagen area_color_real.png) */
  area?: { bbox: [number, number, number, number]; radioKm: number };
  /** Vista regional (~100 km, imagen region_color_real.png) */
  region?: { bbox: [number, number, number, number]; radioKm: number };
  /** Contraste del polígono con el parcelario oficial */
  catastro?: VerificacionCatastral;
  /** Huella de carbono estimada (IPCC Tier 1) */
  huella?: HuellaCarbono | null;
};

export const slug = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const raiz = () => process.cwd();

export async function lotesDemo(): Promise<LoteDemo[]> {
  const sql = await readFile(path.join(raiz(), "supabase/seed_lotes.sql"), "utf8");
  const filas = JSON.parse(sql.split("$json$")[1]) as [string, string, number, string, string | null, string, string, string, number, number, number, string, string, boolean, [number, number][]?][];
  return filas.map((f) => ({
    id: slug(f[1]),
    proyecto: f[0],
    nombre: f[1],
    hectareas: f[2],
    tenencia: f[3],
    uso_actual: f[5],
    localidad: f[6],
    provincia: f[7],
    lat: f[8],
    lng: f[9],
    conPoligono: f[13],
    contorno: f[14] ?? null,
  }));
}

/** Para el script: el lote listo para analizar (con el mismo polígono que genera el seed). */
export const aEntrada = (l: LoteDemo) => ({
  proyecto: l.proyecto,
  nombre: l.nombre,
  hectareas: l.hectareas,
  uso_actual: l.uso_actual,
  provincia: l.provincia,
  lat: l.lat,
  lng: l.lng,
  poligono: l.contorno
    ? { type: "Polygon" as const, coordinates: [l.contorno] }
    : l.conPoligono
      ? cuadradoDesde(l.lat, l.lng, l.hectareas)
      : null,
});

export async function resultados(): Promise<ResultadoGuardado[]> {
  const dir = path.join(raiz(), "data/analisis");
  let archivos: string[] = [];
  try {
    archivos = (await readdir(dir)).filter((a) => a.endsWith(".json"));
  } catch {
    return [];
  }
  return Promise.all(archivos.map(async (a) => JSON.parse(await readFile(path.join(dir, a), "utf8")) as ResultadoGuardado));
}

export async function resultado(id: string): Promise<ResultadoGuardado | null> {
  if (!/^[a-z0-9-]+$/.test(id)) return null;
  try {
    return JSON.parse(await readFile(path.join(raiz(), "data/analisis", `${id}.json`), "utf8")) as ResultadoGuardado;
  } catch {
    return null;
  }
}
