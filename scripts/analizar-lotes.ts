// Corre el análisis sobre los lotes de demo (los toma de supabase/seed_lotes.sql)
// y muestra un resumen. No escribe en la base.
//
//   npm run analizar                 → todos los lotes
//   npm run analizar -- Esperanza    → sólo los que contienen "Esperanza" (se pueden pasar varios)
//   npm run analizar -- --max=3      → los primeros 3
//   npm run analizar -- --json       → resultado completo en JSON
//   npm run analizar -- --guardar    → guarda data/analisis/<lote>.json + imágenes en public/analisis/<lote>/ (para el tablero)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { analizarLote, type LoteEntrada } from "../src/lib/satelital/analizar";
import { copernicusConfigurado, imagenLote } from "../src/lib/satelital/copernicus";
import type { FiltroId } from "../src/lib/satelital/indices";
import { cuadradoDesde } from "../src/lib/satelital/geo";

const args = process.argv.slice(2);
const json = args.includes("--json");
const guardar = args.includes("--guardar");
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const FILTROS: FiltroId[] = ["color_real", "falso_color", "ndvi", "ndmi", "agua"];
const filtros = args.filter((a) => !a.startsWith("--")).map((a) => a.toLowerCase());
const max = Number(args.find((a) => a.startsWith("--max="))?.slice(6)) || Infinity;

const sql = readFileSync(new URL("../supabase/seed_lotes.sql", import.meta.url), "utf8");
const filas = JSON.parse(sql.split("$json$")[1]) as [string, string, number, string, string | null, string, string, string, number, number, number, string, string, boolean][];

const lotes: LoteEntrada[] = filas
  .filter((f) => !filtros.length || filtros.some((q) => f[1].toLowerCase().includes(q) || f[0].toLowerCase().includes(q)))
  .slice(0, max)
  .map((f) => ({ proyecto: f[0], nombre: f[1], hectareas: f[2], uso_actual: f[5], provincia: f[7], lat: f[8], lng: f[9], poligono: f[13] ? cuadradoDesde(f[8], f[9], f[2]) : null })); // mismo polígono que genera el seed

console.log(`Lotes: ${lotes.length} · Sentinel (Copernicus): ${copernicusConfigurado() ? "sí" : "no configurado, sólo terreno + clima"}\n`);

async function main() {
let enso = "";
const pasosPorLote = copernicusConfigurado() ? 4 : 2;
for (const [n, l] of lotes.entries()) {
  try {
    let paso = 0;
    const a = await analizarLote(l, new Date(), (p) => {
      const pct = Math.round(((n * pasosPorLote + paso++) / (lotes.length * pasosPorLote)) * 100);
      console.error(`[${String(pct).padStart(3)}%] lote ${n + 1}/${lotes.length} ${l.nombre}: ${p}…`);
    });
    if (guardar) {
      const id = slug(l.nombre);
      const imagenes: string[] = [];
      if (copernicusConfigurado()) {
        mkdirSync(`public/analisis/${id}`, { recursive: true });
        const desde = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10);
        for (const f of FILTROS) {
          try {
            const png = await imagenLote(a.poligono, f, desde, a.fecha, 384);
            writeFileSync(`public/analisis/${id}/${f}.png`, Buffer.from(png));
            imagenes.push(f);
          } catch (e) {
            console.error(`  imagen ${f}: ${(e as Error).message.slice(0, 120)}`);
          }
        }
      }
      mkdirSync("data/analisis", { recursive: true });
      const { proyecto, ...lote } = l as typeof l & { proyecto: string };
      writeFileSync(`data/analisis/${id}.json`, JSON.stringify({ id, proyecto, lote, imagenes, ...a }, null, 1));
      console.error(`  guardado data/analisis/${id}.json (${imagenes.length} imágenes)`);
    }
    if (json) { console.log(JSON.stringify({ lote: l.nombre, ...a }, null, 2)); continue; }
    if (!enso) {
      enso = `ENSO: ${a.clima.enso.fase} ${a.clima.enso.intensidad ?? ""} (ONI ${a.clima.enso.oni}, ${a.clima.enso.trimestre})`;
      console.log(enso + "\n");
    }
    const t = a.terreno, c = a.clima, r = a.riesgo;
    console.log(`■ ${l.nombre} · ${l.provincia} · ${l.hectareas} ha`);
    console.log(`  Terreno: ${t.elevacionMedia} m · pendiente ${t.pendienteMedia}% (máx ${t.pendienteMax}%) · HAND ${t.hand} m · TWI ${t.twi} · posición ${t.posicionRelativa} · aporte ${t.cuencaAporteHa} ha${t.esBajoSinSalida ? " · BAJO SIN SALIDA" : ""} · escorrentía ${t.escorrentia}`);
    console.log(`  Clima: lluvia 90d ${c.lluvia90d} mm (normal ${c.lluvia90dNormal}, x${c.anomalia90d}) · próx 16d ${c.lluvia16dPronostico} mm · próx 90d ${c.lluvia90dEstacional} mm (normal ${c.lluvia90dEstacionalNormal}, ${c.probLluviaSobreNormal}% prob. sobre normal) · suelo ${Math.round(c.saturacion * 100)}% sat.`);
    console.log(`  Riesgo inundación: ${r.puntaje}/100 ${r.categoria.toUpperCase()} (terreno ${r.componentes.terreno} · clima ${r.componentes.clima}${r.componentes.historial != null ? ` · historial ${r.componentes.historial}` : ""})`);
    for (const f of r.factores.slice(0, 4)) console.log(`    - [${f.peso}] ${f.texto}`);
    if (a.satelite) {
      const s = a.satelite;
      if (s.fenologia) console.log(`  Cultivo: ${s.fenologia.clase} (${s.fenologia.confianza}) · declarado "${l.uso_actual}" → ${s.fenologia.coincideConDeclarado ? "coincide" : "NO coincide"}`);
      console.log(`  Crecimiento: NDVI ${s.crecimiento.ndviActual} (${s.crecimiento.estado}) · NDMI ${s.crecimiento.ndmiActual} · agua hoy ${s.crecimiento.aguaPctActual}%`);
    }
    for (const al of a.alertas) console.log(`  ${al.nivel === "alta" ? "⛔" : "⚠️"} ${al.texto}`);
    console.log("");
    await new Promise((r) => setTimeout(r, 1500)); // ser amables con las APIs gratuitas
  } catch (e) {
    console.error(`[${Math.round(((n + 1) / lotes.length) * 100)}%] ${l.nombre}: error`);
    console.log(`■ ${l.nombre}: error → ${(e as Error).message}\n`);
  }
}
}

main();
