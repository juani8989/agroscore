// Corre el análisis satelital de los lotes y lo GUARDA en la base (tabla lote_analisis),
// igual que el botón "Analizar lotes" de la ficha, pero de a uno y sin límite de tiempo.
// Usa la cuenta banco demo de .env.local (DEMO_BANCO_EMAIL / DEMO_BANCO_PASSWORD).
//
//   npm run guardar-analisis                 → lotes sin análisis todavía
//   npm run guardar-analisis -- --todos      → todos los lotes
//   npm run guardar-analisis -- Esperanza    → los que contienen ese texto
import { createClient } from "@supabase/supabase-js";
import { VERSION_MODELO, analizarLote } from "../src/lib/satelital/analizar";
import { nombreCultivo } from "../src/lib/satelital/fenologia";

const args = process.argv.slice(2);
const todos = args.includes("--todos");
const filtros = args.filter((a) => !a.startsWith("--")).map((a) => a.toLowerCase());

async function main() {
  const s = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const l = await s.auth.signInWithPassword({ email: process.env.DEMO_BANCO_EMAIL!, password: process.env.DEMO_BANCO_PASSWORD! });
  if (l.error) throw new Error("Login banco: " + l.error.message);

  const { data: lotes, error } = await s.from("lotes").select("*, proyectos(solicitudes(id))");
  if (error) throw error;
  const { data: hechos } = await s.from("lote_analisis").select("lote_id");
  const yaHecho = new Set((hechos ?? []).map((h) => h.lote_id));

  const pendientes = (lotes ?? []).filter(
    (x) => (todos || !yaHecho.has(x.id)) && (!filtros.length || filtros.some((f) => x.nombre.toLowerCase().includes(f))),
  );
  console.log(`Lotes a analizar: ${pendientes.length}`);

  const solicitudes = new Set<string>();
  for (const x of pendientes) {
    try {
      const a = await analizarLote({
        id: x.id, nombre: x.nombre, hectareas: Number(x.hectareas), provincia: x.provincia, uso_actual: x.uso_actual,
        lat: x.lat == null ? null : Number(x.lat), lng: x.lng == null ? null : Number(x.lng), poligono: x.poligono,
      });
      const { error: e } = await s.from("lote_analisis").insert({
        lote_id: x.id,
        version_modelo: VERSION_MODELO,
        riesgo_inundacion: a.riesgo.puntaje,
        categoria_riesgo: a.riesgo.categoria,
        cultivo_detectado: a.satelite?.fenologia ? nombreCultivo(a.satelite.fenologia.clase) : null,
        coincide_declarado: a.satelite?.fenologia?.coincideConDeclarado ?? null,
        ndvi_actual: a.satelite?.crecimiento.ndviActual ?? null,
        terreno: a.terreno, clima: a.clima, satelite: a.satelite,
        factores: a.riesgo.factores, alertas: a.alertas,
      });
      if (e) throw e;
      for (const sol of x.proyectos?.solicitudes ?? []) solicitudes.add(sol.id);
      console.log(`✓ ${x.nombre}: riesgo ${a.riesgo.puntaje} ${a.riesgo.categoria}${a.satelite?.fenologia ? ` · ${nombreCultivo(a.satelite.fenologia.clase)} (${a.satelite.fenologia.coincideConDeclarado ? "coincide" : "NO coincide"})` : " · sin Sentinel"}`);
    } catch (e) {
      console.log(`✗ ${x.nombre}: ${(e as Error).message}`);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  for (const id of solicitudes) await s.rpc("calcular_score", { p_solicitud_id: id });
  console.log(`Scores recalculados: ${solicitudes.size}`);
}

main();
