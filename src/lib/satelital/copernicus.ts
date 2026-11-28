// =====================================================================
// Cliente de Copernicus Data Space Ecosystem (Sentinel Hub APIs)
//
// Cuenta gratuita en https://dataspace.copernicus.eu → User settings →
// OAuth clients. Variables (sólo servidor, nunca NEXT_PUBLIC_):
//   COPERNICUS_CLIENT_ID, COPERNICUS_CLIENT_SECRET
//
// Las APIs implementan estándares OGC (WMS/WCS/WMTS y OGC API) además de
// Process / Statistical, que son las que usamos para análisis por lote.
// =====================================================================
import { EVALSCRIPT_ESTADISTICAS, EVALSCRIPT_S1_AGUA, FILTROS_RGB, type FiltroId, type IndiceId } from "./indices";
import type { Poligono } from "./geo";
import { fetchConReintento } from "./http";

const TOKEN_URL = "https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token";
const SH = "https://sh.dataspace.copernicus.eu/api/v1";
const CRS84 = "http://www.opengis.net/def/crs/OGC/1.3/CRS84";
const RES_10M = 0.0001; // ~10 m en grados

let token: { valor: string; vence: number } | null = null;

export const copernicusConfigurado = () => Boolean(process.env.COPERNICUS_CLIENT_ID && process.env.COPERNICUS_CLIENT_SECRET);

async function getToken(): Promise<string> {
  if (token && token.vence > Date.now() + 30_000) return token.valor;
  const res = await fetchConReintento(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.COPERNICUS_CLIENT_ID ?? "",
      client_secret: process.env.COPERNICUS_CLIENT_SECRET ?? "",
    }),
  });
  if (!res.ok) throw new Error(`Copernicus: no se pudo autenticar (${res.status})`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  token = { valor: j.access_token, vence: Date.now() + j.expires_in * 1000 };
  return token.valor;
}

async function post(path: string, body: unknown, accept = "application/json") {
  const res = await fetchConReintento(`${SH}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await getToken()}`, "Content-Type": "application/json", Accept: accept },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Copernicus ${path}: ${res.status} ${await res.text()}`);
  return res;
}

export type Observacion = {
  desde: string; // inicio del intervalo (ISO)
  coberturaValida: number; // 0-1: fracción de píxeles sin nubes
  indices: Partial<Record<IndiceId, { media: number; p10: number; p90: number }>>;
  aguaPct: number; // % del lote con agua libre
};

type Stats = { mean: number; sampleCount: number; noDataCount: number; percentiles?: Record<string, number> };
type StatsResp = {
  data: { interval: { from: string }; outputs: Record<string, { bands: Record<string, { stats: Stats }> }> }[];
};

/** Serie de tiempo de todos los índices Sentinel-2 dentro del polígono (Statistical API). */
export async function serieSentinel2(poligono: Poligono, desde: string, hasta: string, cadaDias = 10): Promise<Observacion[]> {
  const res = await post("/statistics", {
    input: {
      bounds: { geometry: poligono, properties: { crs: CRS84 } },
      data: [{ type: "sentinel-2-l2a", dataFilter: { maxCloudCoverage: 70, mosaickingOrder: "leastCC" } }],
    },
    aggregation: {
      timeRange: { from: `${desde}T00:00:00Z`, to: `${hasta}T23:59:59Z` },
      aggregationInterval: { of: `P${cadaDias}D` },
      evalscript: EVALSCRIPT_ESTADISTICAS,
      resx: RES_10M,
      resy: RES_10M,
    },
    calculations: { indices: { statistics: { default: { percentiles: { k: [10, 90] } } } } },
  });
  const j = (await res.json()) as StatsResp;

  return j.data
    .map((d) => {
      const bandas = d.outputs.indices?.bands ?? {};
      const agua = Object.values(d.outputs.agua?.bands ?? {})[0]?.stats;
      const primera = Object.values(bandas)[0]?.stats;
      const total = primera ? primera.sampleCount : 0;
      const validos = primera ? primera.sampleCount - primera.noDataCount : 0;
      const indices: Observacion["indices"] = {};
      for (const [k, v] of Object.entries(bandas)) {
        if (!Number.isFinite(v.stats.mean)) continue;
        indices[k as IndiceId] = {
          media: v.stats.mean,
          p10: v.stats.percentiles?.["10.0"] ?? v.stats.mean,
          p90: v.stats.percentiles?.["90.0"] ?? v.stats.mean,
        };
      }
      return {
        desde: d.interval.from.slice(0, 10),
        coberturaValida: total ? validos / total : 0,
        indices,
        aguaPct: agua && Number.isFinite(agua.mean) ? agua.mean * 100 : 0,
      };
    })
    .filter((o) => o.coberturaValida >= 0.6 && o.indices.NDVI); // sólo fechas con el lote mayormente despejado
}

/** % del lote con agua según radar Sentinel-1 (funciona con nubes), por intervalo. */
export async function serieAguaRadar(poligono: Poligono, desde: string, hasta: string, cadaDias = 12) {
  const res = await post("/statistics", {
    input: {
      bounds: { geometry: poligono, properties: { crs: CRS84 } },
      data: [{ type: "sentinel-1-grd", dataFilter: { acquisitionMode: "IW", polarization: "DV" }, processing: { backCoeff: "GAMMA0_TERRAIN", orthorectify: true } }],
    },
    aggregation: {
      timeRange: { from: `${desde}T00:00:00Z`, to: `${hasta}T23:59:59Z` },
      aggregationInterval: { of: `P${cadaDias}D` },
      evalscript: EVALSCRIPT_S1_AGUA,
      resx: RES_10M * 2,
      resy: RES_10M * 2,
    },
    calculations: { default: {} },
  });
  const j = (await res.json()) as StatsResp;
  return j.data
    .map((d) => ({ desde: d.interval.from.slice(0, 10), aguaPct: (Object.values(d.outputs.agua?.bands ?? {})[0]?.stats.mean ?? NaN) * 100 }))
    .filter((d) => Number.isFinite(d.aguaPct));
}

/** Imagen PNG del lote con un filtro RGB (Process API), mosaico menos nublado del período. */
export async function imagenLote(poligono: Poligono, filtro: FiltroId, desde: string, hasta: string, ancho = 512): Promise<ArrayBuffer> {
  const res = await post(
    "/process",
    {
      input: {
        bounds: { geometry: poligono, properties: { crs: CRS84 } },
        data: [{ type: "sentinel-2-l2a", dataFilter: { timeRange: { from: `${desde}T00:00:00Z`, to: `${hasta}T23:59:59Z` }, maxCloudCoverage: 30, mosaickingOrder: "leastCC" } }],
      },
      output: { width: ancho, height: ancho, responses: [{ identifier: "default", format: { type: "image/png" } }] },
      evalscript: FILTROS_RGB[filtro].evalscript,
    },
    "image/png",
  );
  return res.arrayBuffer();
}
