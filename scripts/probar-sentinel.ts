// Prueba rápida de Copernicus (sin Open-Meteo): serie Sentinel-2 y radar Sentinel-1 de un lote.
//   npx tsx --env-file=.env.local scripts/probar-sentinel.ts
import { serieAguaRadar, serieSentinel2 } from "../src/lib/satelital/copernicus";
import { clasificarCultivo, crecimiento } from "../src/lib/satelital/fenologia";
import { cuadradoDesde } from "../src/lib/satelital/geo";

async function main() {
  const lote = cuadradoDesde(-32.664, -62.071, 150); // La Esperanza (demo)
  const hoy = new Date().toISOString().slice(0, 10);
  const desde = new Date(Date.now() - 400 * 86400_000).toISOString().slice(0, 10);

  console.time("Sentinel-2");
  const obs = await serieSentinel2(lote, desde, hoy);
  console.timeEnd("Sentinel-2");
  console.log(`Fechas despejadas: ${obs.length}`);
  for (const o of obs) console.log(o.desde, "NDVI", o.indices.NDVI?.media.toFixed(2), "NDMI", o.indices.NDMI?.media.toFixed(2), "agua%", o.aguaPct.toFixed(1));
  if (obs.length >= 8) console.log("Cultivo:", clasificarCultivo(obs, "Soja 1ra / maíz"));
  if (obs.length) console.log("Crecimiento:", crecimiento(obs));

  console.time("Sentinel-1");
  const radar = await serieAguaRadar(lote, new Date(Date.now() - 365 * 86400_000).toISOString().slice(0, 10), hoy);
  console.timeEnd("Sentinel-1");
  console.log(`Pasadas radar: ${radar.length}`, radar.slice(-5));
}

main().catch((e) => { console.error(e); process.exit(1); });
