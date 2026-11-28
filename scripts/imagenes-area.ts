// Agrega a los lotes ya analizados una imagen satelital del área (paneo general con menos zoom).
// Sólo usa Copernicus (no vuelve a consultar Open-Meteo).
//   npx tsx --env-file=.env.local scripts/imagenes-area.ts [km de radio, default 5]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { imagenLote } from "../src/lib/satelital/copernicus";
import { bbox, expandir, type Poligono } from "../src/lib/satelital/geo";

const radioKm = Number(process.argv[2]) || 5;

async function main() {
  for (const archivo of readdirSync("data/analisis").filter((a) => a.endsWith(".json"))) {
    const ruta = `data/analisis/${archivo}`;
    const r = JSON.parse(readFileSync(ruta, "utf8"));
    const [a, b, c, d] = expandir(bbox(r.poligono as Poligono), radioKm * 1000);
    // Cuadrado en metros alrededor del lote
    const area: Poligono = { type: "Polygon", coordinates: [[[a, b], [c, b], [c, d], [a, d], [a, b]]] };
    const desde = new Date(Date.now() - 60 * 86400_000).toISOString().slice(0, 10);
    const png = await imagenLote(area, "color_real", desde, r.fecha, 768);
    writeFileSync(`public/analisis/${r.id}/area_color_real.png`, Buffer.from(png));
    r.area = { bbox: [a, b, c, d], radioKm };

    // Vista regional (~100 km de lado) para ubicar el lote en la provincia
    const R = expandir(bbox(r.poligono as Poligono), 50_000);
    const region: Poligono = { type: "Polygon", coordinates: [[[R[0], R[1]], [R[2], R[1]], [R[2], R[3]], [R[0], R[3]], [R[0], R[1]]]] };
    writeFileSync(`public/analisis/${r.id}/region_color_real.png`, Buffer.from(await imagenLote(region, "color_real", desde, r.fecha, 768)));
    r.region = { bbox: R, radioKm: 50 };
    if (!r.imagenes.includes("region_color_real")) r.imagenes.push("region_color_real");
    if (!r.imagenes.includes("area_color_real")) r.imagenes.push("area_color_real");
    writeFileSync(ruta, JSON.stringify(r, null, 1));
    console.log(`✓ ${r.lote.nombre}: área de ${radioKm * 2} km de lado`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
