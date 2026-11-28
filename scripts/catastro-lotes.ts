// Agrega la verificación catastral a los lotes ya analizados (data/analisis/*.json).
// Una consulta WFS por lote (IDECOR, Córdoba); el resto queda "no disponible".
//   npx tsx scripts/catastro-lotes.ts
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { verificarCatastro } from "../src/lib/satelital/catastro";

async function main() {
  for (const archivo of readdirSync("data/analisis").filter((a) => a.endsWith(".json"))) {
    const ruta = `data/analisis/${archivo}`;
    const r = JSON.parse(readFileSync(ruta, "utf8"));
    const v = await verificarCatastro(r.poligono, r.lote.provincia);
    r.catastro = v;
    writeFileSync(ruta, JSON.stringify(r, null, 1));
    if (!v.disponible) console.log(`○ ${r.lote.nombre}: no disponible · ${v.motivo}`);
    else {
      console.log(`✓ ${r.lote.nombre}: ${v.resultado} · cobertura ${v.coberturaPct}% · principal ${v.parcelaPrincipalPct}% · valuación $${v.valuacionFiscalProrrateada?.toLocaleString("es-AR")}`);
      for (const p of v.parcelas) console.log(`   ${p.nomenclatura} (${p.designacion}) ${p.superficieHa} ha · ${p.pctDelLote}% del lote · ${p.pctDeLaParcela}% de la parcela`);
      console.log(`   → ${v.lectura}`);
    }
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
