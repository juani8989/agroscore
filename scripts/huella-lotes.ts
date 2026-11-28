// Agrega la huella de carbono estimada (IPCC Tier 1) a los lotes analizados. No consulta APIs.
//   npx tsx scripts/huella-lotes.ts
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { estimarHuella } from "../src/lib/satelital/carbono";

const seed = readFileSync("supabase/seed.sql", "utf8");
const escapar = (s: string) => s.replace(/[.*+?^()|[\]\\{}$]/g, ".");
const campo = (p: string, k: string) =>
  seed.match(new RegExp('"proyecto":"' + escapar(p) + '".*?"' + k + '":([a-z0-9"]+)'))?.[1]?.replace(/"/g, "");

for (const archivo of readdirSync("data/analisis").filter((a) => a.endsWith(".json"))) {
  const ruta = `data/analisis/${archivo}`;
  const r = JSON.parse(readFileSync(ruta, "utf8"));
  r.huella = estimarHuella({
    actividad: campo(r.proyecto, "actividad") ?? "agricultura",
    proyecto: r.proyecto,
    usoActual: r.lote.uso_actual,
    claseSatelital: r.satelite?.fenologia?.clase ?? null,
    hectareas: r.haPoligono ?? r.lote.hectareas,
    hectareasProyecto: Number(campo(r.proyecto, "ha")) || null,
    tieneRiego: campo(r.proyecto, "riego") === "true",
  });
  writeFileSync(ruta, JSON.stringify(r, null, 1));
  console.log(`${r.lote.nombre}: ${r.huella.totalTco2e} t CO2e/año (${r.huella.porHa} t/ha, ${r.huella.nivel}) · ${r.huella.sistema}`);
}
