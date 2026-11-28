// =====================================================================
// Clima: lluvia acumulada vs normal, humedad de suelo, pronóstico y ENSO
//
// Fuentes (gratis, sin clave):
//   · Open-Meteo Archive (ERA5): lluvia diaria histórica → normal 2016-2025
//   · Open-Meteo Forecast: lluvia 16 días + humedad de suelo por capas
//   · Open-Meteo Seasonal (ECMWF SEAS5, 51 miembros): lluvia próximos 90 días
//   · NOAA CPC: índice ONI (El Niño ≥ +0.5 · fuerte ≥ +1.5)
//
// El Niño en Argentina: lluvias por encima de lo normal en primavera-verano
// sobre el Litoral, NEA y región pampeana (más fuerte en Entre Ríos,
// Corrientes, Santa Fe, norte de Buenos Aires y este de Córdoba/Chaco).
// =====================================================================

const ARCHIVE = "https://archive-api.open-meteo.com/v1/archive";
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const SEASONAL = "https://seasonal-api.open-meteo.com/v1/seasonal";
const ONI_URL = "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt";

import { cache, fetchConReintento } from "./http";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const suma = (xs: (number | null)[]) => xs.reduce<number>((s, x) => s + (x ?? 0), 0);

async function json<T>(url: string): Promise<T> {
  const res = await fetchConReintento(url);
  if (!res.ok) throw new Error(`${new URL(url).host}: ${res.status}`);
  return res.json() as Promise<T>;
}

export type Enso = { oni: number; trimestre: string; fase: "niña" | "neutral" | "niño"; intensidad: "débil" | "moderado" | "fuerte" | "muy fuerte" | null };

let ensoCache: { valor: Enso; vence: number } | null = null;

/** Último valor del ONI publicado por NOAA. */
export async function enso(): Promise<Enso> {
  if (ensoCache && ensoCache.vence > Date.now()) return ensoCache.valor;
  const res = await fetchConReintento(ONI_URL);
  if (!res.ok) throw new Error(`NOAA ONI: ${res.status}`);
  const filas = (await res.text()).trim().split("\n").slice(1).map((l) => l.trim().split(/\s+/));
  const [seas, yr, , anom] = filas[filas.length - 1];
  const oni = Number(anom);
  const abs = Math.abs(oni);
  const valor: Enso = {
    oni,
    trimestre: `${seas} ${yr}`,
    fase: oni >= 0.5 ? "niño" : oni <= -0.5 ? "niña" : "neutral",
    intensidad: abs < 0.5 ? null : abs < 1 ? "débil" : abs < 1.5 ? "moderado" : abs < 2 ? "fuerte" : "muy fuerte",
  };
  ensoCache = { valor, vence: Date.now() + 6 * 3600_000 };
  return valor;
}

/** Provincias donde El Niño aumenta claramente la lluvia de primavera-verano (factor de sensibilidad 0-1). */
export const SENSIBILIDAD_NINO: Record<string, number> = {
  "Entre Ríos": 1, Corrientes: 1, Misiones: 0.8, "Santa Fe": 0.9, Chaco: 0.8, Formosa: 0.8,
  "Buenos Aires": 0.7, Córdoba: 0.6, "La Pampa": 0.4, "Santiago del Estero": 0.5,
  Salta: 0.3, Tucumán: 0.3, Jujuy: 0.2, Mendoza: 0.1, Neuquén: 0.2, "San Juan": 0.1,
};

export type Clima = {
  lluvia90d: number; // mm últimos 90 días
  lluvia90dNormal: number; // mm promedio del mismo período 2016-2025
  anomalia90d: number; // lluvia90d / normal (1 = normal)
  lluvia16dPronostico: number; // mm próximos 16 días
  lluvia90dEstacional: number; // mm próximos 90 días (media del ensamble ECMWF)
  lluvia90dEstacionalNormal: number; // mm normales para esos 90 días
  probLluviaSobreNormal: number; // % de miembros del ensamble por encima de la normal
  humedadSuelo: number; // m³/m³, capa 9-27 cm, hoy
  humedadSueloProfunda: number; // m³/m³, capa 27-81 cm, hoy
  saturacion: number; // 0-1: humedad actual relativa a saturación típica (0.45 m³/m³)
  enso: Enso;
};

// La serie histórica de 10 años es la consulta más pesada: se cachea por celda de 0.25° (~25 km)
const historico = cache<{ daily: { time: string[]; precipitation_sum: (number | null)[] } }>(24 * 3600_000);

export async function analizarClima(lat: number, lng: number, hoy = new Date()): Promise<Clima> {
  const ll = `latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}`;
  const hace90 = new Date(hoy.getTime() - 90 * 86400_000);
  const ayer = new Date(hoy.getTime() - 2 * 86400_000); // ERA5 tiene ~2 días de demora
  const en90 = new Date(hoy.getTime() + 90 * 86400_000);

  const [hist, reciente, pron, estacional, e] = await Promise.all([
    historico(`${Math.round(lat * 4) / 4},${Math.round(lng * 4) / 4}`, () =>
      json(`${ARCHIVE}?latitude=${(Math.round(lat * 4) / 4).toFixed(2)}&longitude=${(Math.round(lng * 4) / 4).toFixed(2)}&start_date=2016-01-01&end_date=2025-12-31&daily=precipitation_sum&timezone=auto`),
    ),
    json<{ daily: { precipitation_sum: (number | null)[] } }>(
      `${ARCHIVE}?${ll}&start_date=${iso(hace90)}&end_date=${iso(ayer)}&daily=precipitation_sum&timezone=auto`,
    ),
    json<{ daily: { precipitation_sum: (number | null)[] }; hourly: { time: string[]; soil_moisture_9_to_27cm: (number | null)[]; soil_moisture_27_to_81cm: (number | null)[] } }>(
      `${FORECAST}?${ll}&daily=precipitation_sum&hourly=soil_moisture_9_to_27cm,soil_moisture_27_to_81cm&forecast_days=16&timezone=auto`,
    ),
    json<{ daily: Record<string, (number | null)[]> }>(`${SEASONAL}?${ll}&daily=precipitation_sum&forecast_days=90`).catch(() => null),
    enso(),
  ]);

  // Normal climatológica para una ventana de día-del-año (promedio de los 10 años)
  const normal = (desde: Date, hasta: Date) => {
    const md = (d: Date) => (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    const a = md(desde), b = md(hasta);
    const enVentana = (t: string) => {
      const x = Number(t.slice(5, 7)) * 100 + Number(t.slice(8, 10));
      return a <= b ? x >= a && x <= b : x >= a || x <= b;
    };
    return suma(hist.daily.time.map((t, i) => (enVentana(t) ? hist.daily.precipitation_sum[i] : 0))) / 10;
  };

  const lluvia90d = suma(reciente.daily.precipitation_sum);
  const lluvia90dNormal = normal(hace90, ayer);

  let lluvia90dEstacional = NaN, probSobre = NaN;
  const normalFutura = normal(hoy, en90);
  if (estacional) {
    const miembros = Object.entries(estacional.daily).filter(([k]) => k.startsWith("precipitation_sum")).map(([, v]) => suma(v));
    lluvia90dEstacional = miembros.reduce((s, x) => s + x, 0) / miembros.length;
    probSobre = (miembros.filter((m) => m > normalFutura).length / miembros.length) * 100;
  }

  // Humedad de suelo: la hora actual del pronóstico
  const ahora = hoy.toISOString().slice(0, 13);
  const h = Math.max(0, pron.hourly.time.findIndex((t) => t.startsWith(ahora)));
  const sm = pron.hourly.soil_moisture_9_to_27cm[h] ?? NaN;
  const smProf = pron.hourly.soil_moisture_27_to_81cm[h] ?? NaN;

  return {
    lluvia90d: Math.round(lluvia90d),
    lluvia90dNormal: Math.round(lluvia90dNormal),
    anomalia90d: Number((lluvia90d / Math.max(lluvia90dNormal, 1)).toFixed(2)),
    lluvia16dPronostico: Math.round(suma(pron.daily.precipitation_sum)),
    lluvia90dEstacional: Math.round(lluvia90dEstacional),
    lluvia90dEstacionalNormal: Math.round(normalFutura),
    probLluviaSobreNormal: Math.round(probSobre),
    humedadSuelo: sm,
    humedadSueloProfunda: smProf,
    saturacion: Number(Math.min(1, ((sm + smProf) / 2) / 0.45).toFixed(2)),
    enso: e,
  };
}
