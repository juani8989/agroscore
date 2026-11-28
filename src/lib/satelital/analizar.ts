// =====================================================================
// Análisis completo de un lote: terreno + clima + satélite → riesgo,
// cultivo detectado, crecimiento y alertas para el banco.
//
// Terreno y clima funcionan siempre (fuentes abiertas sin clave).
// Las partes Sentinel-1/2 se activan cuando hay credenciales de Copernicus.
// =====================================================================
import { analizarClima, type Clima } from "./clima";
import { verificarCatastro, type VerificacionCatastral } from "./catastro";
import { copernicusConfigurado, serieAguaRadar, serieSentinel2 } from "./copernicus";
import { clasificarCultivo, crecimiento, nombreCultivo, type Crecimiento, type Fenologia } from "./fenologia";
import { centroide, cuadradoDesde, hectareas, type Poligono } from "./geo";
import { aRiesgoHidrico, riesgoInundacion, type HistorialAgua, type RiesgoInundacion } from "./riesgo";
import { analizarTerreno, type Terreno } from "./terreno";

export const VERSION_MODELO = "2026.11-v1";

export type LoteEntrada = {
  id?: string;
  nombre: string;
  hectareas: number;
  provincia: string | null;
  uso_actual: string | null;
  lat: number | null;
  lng: number | null;
  poligono: Poligono | null;
};

export type Alerta = { nivel: "alta" | "media"; texto: string };

export type AnalisisLote = {
  version: string;
  fecha: string;
  poligonoAproximado: boolean;
  haPoligono: number;
  terreno: Terreno;
  clima: Clima;
  riesgo: RiesgoInundacion;
  riesgoHidrico: "bajo" | "medio" | "alto";
  satelite: null | {
    observaciones: number;
    fenologia: Fenologia | null;
    crecimiento: Crecimiento;
    historialAgua: HistorialAgua | null;
    /** Serie Sentinel-2 por fecha despejada (para la curva de vegetación y humedad) */
    serie: { fecha: string; ndvi: number; evi?: number; ndre?: number; ndmi?: number; mndwi?: number; bsi?: number; aguaPct: number }[];
    /** % del lote con agua según radar Sentinel-1 */
    serieRadar: { fecha: string; aguaPct: number }[];
  };
  poligono: Poligono;
  /** Contraste con el parcelario oficial (Córdoba: IDECOR); null si el servicio no respondió */
  catastro: VerificacionCatastral | null;
  alertas: Alerta[];
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const r2 = <T extends number | undefined>(x: T) => (x == null ? undefined : Math.round(x * 100) / 100) as T;

export type Paso = "terreno y clima" | "Sentinel-2 (vegetación)" | "Sentinel-1 (agua por radar)" | "riesgo y alertas";

export async function analizarLote(lote: LoteEntrada, hoy = new Date(), onPaso?: (paso: Paso) => void): Promise<AnalisisLote> {
  let poligono = lote.poligono;
  const aproximado = !poligono;
  if (!poligono) {
    if (lote.lat == null || lote.lng == null) throw new Error(`El lote "${lote.nombre}" no tiene polígono ni ubicación`);
    poligono = cuadradoDesde(lote.lat, lote.lng, lote.hectareas);
  }
  const [lng, lat] = centroide(poligono);

  onPaso?.("terreno y clima");
  const [terreno, clima, catastro] = await Promise.all([
    analizarTerreno(poligono),
    analizarClima(lat, lng, hoy),
    verificarCatastro(poligono, lote.provincia, hoy).catch(() => null),
  ]);

  let satelite: AnalisisLote["satelite"] = null;
  if (copernicusConfigurado()) {
    const haceUnAnio = new Date(hoy.getTime() - 400 * 86400_000);
    const haceTres = new Date(hoy.getTime() - 3 * 365 * 86400_000);
    onPaso?.("Sentinel-2 (vegetación)");
    const obs = await serieSentinel2(poligono, iso(haceUnAnio), iso(hoy));
    onPaso?.("Sentinel-1 (agua por radar)");
    const radar = await serieAguaRadar(poligono, iso(haceTres), iso(hoy)).catch(() => []);
    if (obs.length > 0) {
      const historialAgua: HistorialAgua | null = radar.length
        ? { fechas: radar.length, fechasConAgua: radar.filter((r) => r.aguaPct > 5).length, maxPctAnegado: Math.max(...radar.map((r) => r.aguaPct)) }
        : null;
      satelite = {
        observaciones: obs.length,
        fenologia: obs.length >= 8 ? clasificarCultivo(obs, lote.uso_actual) : null,
        crecimiento: crecimiento(obs),
        historialAgua,
        serie: obs.map((o) => ({
          fecha: o.desde,
          ndvi: r2(o.indices.NDVI!.media),
          evi: r2(o.indices.EVI?.media),
          ndre: r2(o.indices.NDRE?.media),
          ndmi: r2(o.indices.NDMI?.media),
          mndwi: r2(o.indices.MNDWI?.media),
          bsi: r2(o.indices.BSI?.media),
          aguaPct: Math.round(o.aguaPct * 10) / 10,
        })),
        serieRadar: radar.map((r) => ({ fecha: r.desde, aguaPct: Math.round(r.aguaPct * 10) / 10 })),
      };
    }
  }

  onPaso?.("riesgo y alertas");
  const riesgo = riesgoInundacion(terreno, clima, lote.hectareas, lote.provincia, satelite?.historialAgua ?? null);
  const haPoligono = Math.round(hectareas(poligono) * 10) / 10;

  const alertas: Alerta[] = [];
  if (riesgo.categoria === "muy alto" || riesgo.categoria === "alto")
    alertas.push({ nivel: riesgo.categoria === "muy alto" ? "alta" : "media", texto: `Riesgo de inundación ${riesgo.categoria} (${riesgo.puntaje}/100): ${riesgo.factores[0]?.texto ?? ""}` });
  if (!aproximado && Math.abs(haPoligono - lote.hectareas) / lote.hectareas > 0.1)
    alertas.push({ nivel: "media", texto: `El polígono mide ${haPoligono} ha y se declararon ${lote.hectareas} ha` });
  if (aproximado) alertas.push({ nivel: "media", texto: "Sin polígono: el análisis usa un área aproximada alrededor del punto" });
  if (satelite?.fenologia?.coincideConDeclarado === false)
    alertas.push({ nivel: "alta", texto: `El satélite ve "${nombreCultivo(satelite.fenologia.clase)}" y se declaró "${lote.uso_actual}"` });
  if (satelite?.crecimiento.anomalia != null && satelite.crecimiento.anomalia < -0.15)
    alertas.push({ nivel: "media", texto: `NDVI ${Math.abs(satelite.crecimiento.anomalia)} por debajo de la misma fecha del año pasado` });
  if (satelite && satelite.crecimiento.aguaPctActual > 10)
    alertas.push({ nivel: "alta", texto: `Hoy hay agua en ${satelite.crecimiento.aguaPctActual}% del lote` });
  if (catastro?.disponible && (catastro.resultado === "parcial" || catastro.resultado === "fuera_de_catastro"))
    alertas.push({ nivel: "alta", texto: `Catastro: ${catastro.lectura}` });
  if (terreno.escorrentia === "alta" && clima.anomalia90d > 1.2)
    alertas.push({ nivel: "media", texto: "Pendiente fuerte con lluvias sobre lo normal: riesgo de erosión hídrica" });

  return {
    version: VERSION_MODELO,
    fecha: iso(hoy),
    poligonoAproximado: aproximado,
    haPoligono,
    terreno,
    clima,
    riesgo,
    riesgoHidrico: aRiesgoHidrico(riesgo),
    satelite,
    poligono,
    catastro,
    alertas,
  };
}
