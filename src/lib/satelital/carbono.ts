// =====================================================================
// Huella de carbono estimada por lote (IPCC 2019, Nivel 1 / Tier 1)
//
// Emisiones anuales en t CO2e (GWP100 del AR6: CH4 = 27, N2O = 273):
//   Cultivos   fertilizante N (N2O directo+indirecto, fabricación y CO2 de la urea)
//              + gasoil de labores y cosecha + N2O de rastrojos + agroquímicos/semilla
//   Ganadería  CH4 entérico por cabeza + estiércol en pastoreo (CH4 y N2O)
//              (tambo: + efluentes)
//   Forestal   CAPTURA de CO2 por crecimiento (valor negativo) − manejo
//   Frutales / viñedo  fertilizante + gasoil + bombeo de riego − leña perenne
//
// Es una estimación de orden de magnitud (± 40%) para comparar proyectos,
// no una certificación. Para un reporte formal: Tier 2 con datos del productor
// (dosis reales, cabezas, rindes) y verificación de terceros.
// =====================================================================

const GWP_CH4 = 27;
const GWP_N2O = 273;
const N2O_N = 44 / 28;
// kg CO2e por kg de N aplicado: N2O directo (EF1 1%) + indirecto (0,25%) + fabricación (~3,5) + CO2 de la urea (~1,6)
const KG_CO2E_POR_KG_N = 0.0125 * N2O_N * GWP_N2O + 3.5 + 1.6;
const KG_CO2E_POR_L_GASOIL = 2.7;

type Fuente = { fuente: string; tco2e: number };

export type HuellaCarbono = {
  sistema: string; // ej. "Soja o maíz de verano (siembra directa)"
  base: "satélite" | "declarado";
  hectareas: number;
  totalTco2e: number; // por año (negativo = captura neta)
  porHa: number;
  desglose: Fuente[];
  intensidad: { valor: number; unidad: string } | null; // por unidad de producto
  nivel: "captura" | "bajo" | "medio" | "alto";
  referencia: string; // contra qué se compara
  supuestos: string[];
};

type Cultivo = { nombre: string; nKgHa: number; gasoilLHa: number; nRastrojoKgHa: number; otrosT: number; rindeTHa: number; producto: string };
const CULTIVOS: Record<string, Cultivo> = {
  soja: { nombre: "Soja (siembra directa)", nKgHa: 0, gasoilLHa: 45, nRastrojoKgHa: 45, otrosT: 0.1, rindeTHa: 3.2, producto: "kg de grano" },
  maiz: { nombre: "Maíz (siembra directa)", nKgHa: 120, gasoilLHa: 55, nRastrojoKgHa: 60, otrosT: 0.12, rindeTHa: 8.5, producto: "kg de grano" },
  trigo: { nombre: "Trigo o cebada", nKgHa: 90, gasoilLHa: 45, nRastrojoKgHa: 30, otrosT: 0.1, rindeTHa: 3.5, producto: "kg de grano" },
  girasol: { nombre: "Girasol", nKgHa: 40, gasoilLHa: 45, nRastrojoKgHa: 35, otrosT: 0.1, rindeTHa: 2.2, producto: "kg de grano" },
  algodon: { nombre: "Algodón", nKgHa: 60, gasoilLHa: 70, nRastrojoKgHa: 40, otrosT: 0.2, rindeTHa: 2.4, producto: "kg de algodón en bruto" },
  doble: { nombre: "Trigo + soja de segunda", nKgHa: 90, gasoilLHa: 85, nRastrojoKgHa: 75, otrosT: 0.18, rindeTHa: 6.0, producto: "kg de grano" },
};

// Ganado: CH4 entérico (kg/cabeza/año, IPCC 2019 América Latina) y N excretado en pastoreo (kg N/cabeza/año)
const GANADO = {
  carne: { nombre: "bovinos para carne", ch4: 56, nExc: 50, kgProducto: 110, producto: "kg de carne (peso vivo)" },
  tambo: { nombre: "vacas lecheras", ch4: 78, nExc: 80, kgProducto: 6500, producto: "litro de leche" },
  bufalo: { nombre: "búfalos", ch4: 55, nExc: 50, kgProducto: 100, producto: "kg de carne (peso vivo)" },
} as const;

const r2 = (x: number) => Math.round(x * 100) / 100;

function cultivoDesde(texto: string): keyof typeof CULTIVOS | null {
  const t = texto.toLowerCase();
  if (/trigo.*soja|doble/.test(t)) return "doble";
  if (/algod/.test(t)) return "algodon";
  if (/girasol/.test(t)) return "girasol";
  if (/ma[ií]z/.test(t) && !/soja/.test(t)) return "maiz";
  if (/soja/.test(t)) return "soja";
  if (/trigo|cebada|fina/.test(t)) return "trigo";
  return null;
}

export type EntradaHuella = {
  actividad: string; // actividad del proyecto (agricultura, ganaderia, tambo, forestal, frutihorticultura…)
  proyecto: string; // nombre del proyecto (de acá se leen cabezas: "120 vacas")
  usoActual: string | null; // uso declarado del lote
  claseSatelital?: string | null; // cultivo detectado por fenología (si hay)
  hectareas: number;
  /** Superficie total del proyecto: para repartir entre lotes las cabezas declaradas */
  hectareasProyecto?: number | null;
  tieneRiego?: boolean;
};

export function estimarHuella(e: EntradaHuella): HuellaCarbono | null {
  const ha = e.hectareas;
  const texto = `${e.claseSatelital ?? ""} ${e.usoActual ?? ""} ${e.proyecto}`.toLowerCase();
  const base: HuellaCarbono["base"] = e.claseSatelital ? "satélite" : "declarado";
  const supuestos: string[] = [];
  const desglose: Fuente[] = [];
  let sistema = "";
  let intensidad: HuellaCarbono["intensidad"] = null;
  let referencia = "";

  // ---------- Forestal: captura ----------
  if (e.actividad === "forestal" || /pino|eucalipto|forest|bosque/.test(texto)) {
    const nueva = /campo limpio|forestar|nuev/.test(texto);
    const crecimiento = nueva ? 8 : 25; // m3/ha/año (pino taeda en Misiones: 25-35; plantación joven: menos)
    // m3 → t CO2: densidad 0,42 · expansión de biomasa 1,3 · raíces 1,25 · 47% C · 44/12
    const captura = crecimiento * 0.42 * 1.3 * 1.25 * 0.47 * (44 / 12);
    sistema = nueva ? "Forestación nueva (pino, primeros años)" : "Plantación forestal en crecimiento (pino)";
    desglose.push({ fuente: "Captura por crecimiento de la madera", tco2e: -captura * ha });
    desglose.push({ fuente: "Manejo (gasoil, podas, raleos)", tco2e: 0.3 * ha });
    supuestos.push(`Crecimiento ${crecimiento} m³/ha/año; la captura se revierte en parte al cosechar (rotación ~15-20 años).`);
    referencia = "Una plantación de pino en Misiones captura 25-40 t CO2/ha/año mientras crece.";
  }
  // ---------- Ganadería / tambo ----------
  else if (["ganaderia", "tambo"].includes(e.actividad) || /pastura|pastizal|pasto|ganado|bañado|gatton|búfalo|bufalo|vaca|tambo/.test(texto)) {
    const tipo = /tambo|lech|orde/.test(texto) ? "tambo" : /b[uú]falo/.test(texto) ? "bufalo" : "carne";
    const g = GANADO[tipo];
    const declaradas = Number(texto.match(/(\d+)\s*(vacas|cabezas|búfalos|bufalos|novillos|terneros)/)?.[1]);
    // Carga por defecto (cabezas/ha): tambo pampeano 1,2 · cría NEA 0,6 · recría a pasto NOA 0,8
    const carga = tipo === "tambo" ? 1.2 : /salta|recr[ií]a|gatton/.test(texto) ? 0.8 : 0.6;
    // Cabezas declaradas para todo el proyecto: a este lote le toca su parte de la superficie
    const parte = e.hectareasProyecto && e.hectareasProyecto > ha ? ha / e.hectareasProyecto : 1;
    const cabezas = Number.isFinite(declaradas) ? Math.round(declaradas * (tipo === "tambo" ? 1.5 : 1) * parte) : Math.round(carga * ha);
    supuestos.push(
      Number.isFinite(declaradas)
        ? `${declaradas} ${tipo === "tambo" ? "vacas en ordeñe (+50% de reposición y secas)" : "cabezas declaradas"} en el proyecto${parte < 1 ? `; a este lote le corresponde el ${Math.round(parte * 100)}% de la superficie` : ""} → ${cabezas} cabezas.`
        : `Carga estimada de ${carga} cabezas/ha → ${cabezas} cabezas (sin dato declarado).`,
    );
    const enterico = (cabezas * g.ch4 * GWP_CH4) / 1000;
    const estiercolN2O = (cabezas * g.nExc * 0.004 * N2O_N * GWP_N2O) / 1000 * 1.3; // directo + indirecto
    const estiercolCH4 = (cabezas * (tipo === "tambo" ? 12 : 1) * GWP_CH4) / 1000; // tambo: efluentes
    sistema = tipo === "tambo" ? "Tambo (leche) a base pastoril" : tipo === "bufalo" ? "Cría de búfalos en pastizal" : "Ganadería bovina a pasto";
    desglose.push({ fuente: `Metano entérico de ${g.nombre}`, tco2e: enterico });
    desglose.push({ fuente: tipo === "tambo" ? "Estiércol y efluentes (CH4)" : "Estiércol en pastoreo (CH4)", tco2e: estiercolCH4 });
    desglose.push({ fuente: "Orina y bosta en el suelo (N2O)", tco2e: estiercolN2O });
    desglose.push({ fuente: "Gasoil y manejo de pasturas", tco2e: 0.08 * ha });
    const total = enterico + estiercolN2O + estiercolCH4 + 0.08 * ha;
    const producto = cabezas * g.kgProducto * (tipo === "tambo" ? 1 / 1.5 : 1);
    intensidad = { valor: r2((total * 1000) / producto), unidad: `kg CO2e por ${g.producto}` };
    if (tipo === "tambo") supuestos.push("No incluye el alimento comprado (granos, silo, balanceado), que suele sumar 20-40%.");
    referencia = tipo === "tambo" ? "Leche pastoril argentina: ~0,9-1,3 kg CO2e/litro." : "Carne a pasto: ~12-25 kg CO2e/kg de peso vivo.";
  }
  // ---------- Frutales / viñedo / horticultura ----------
  else if (e.actividad === "frutihorticultura" || /vi[ñn]|malbec|frut|manzan|pera|hort|hidrop/.test(texto)) {
    const hidroponia = /hidrop|invernad/.test(texto);
    if (hidroponia) {
      sistema = "Horticultura hidropónica / bajo cubierta";
      desglose.push({ fuente: "Energía (bombeo, climatización, iluminación)", tco2e: 3.2 * ha });
      desglose.push({ fuente: "Fertilizantes y sustratos", tco2e: 1.5 * ha });
      desglose.push({ fuente: "Plásticos e insumos", tco2e: 0.8 * ha });
      supuestos.push("Hidroponía con energía de red; con paneles solares baja ~50%.");
      intensidad = { valor: r2((5.5 * 1000) / 60_000), unidad: "kg CO2e por kg de hortaliza" };
      referencia = "Hortalizas bajo cubierta: 0,1-0,3 kg CO2e/kg.";
    } else {
      sistema = /vi[ñn]|malbec/.test(texto) ? "Viñedo" : "Frutales de pepita/carozo";
      desglose.push({ fuente: "Fertilizante nitrogenado (40 kg N/ha)", tco2e: (40 * KG_CO2E_POR_KG_N * ha) / 1000 });
      desglose.push({ fuente: "Gasoil (pulverizaciones, labores)", tco2e: (110 * KG_CO2E_POR_L_GASOIL * ha) / 1000 });
      if (e.tieneRiego !== false) desglose.push({ fuente: "Bombeo para riego", tco2e: 0.15 * ha });
      desglose.push({ fuente: "Carbono en madera perenne y restos de poda", tco2e: -0.6 * ha });
      const rinde = /vi[ñn]|malbec/.test(texto) ? 9 : 35; // t/ha uva / fruta
      const totalHa = (40 * KG_CO2E_POR_KG_N + 110 * KG_CO2E_POR_L_GASOIL) / 1000 + 0.15 - 0.6;
      intensidad = { valor: r2(totalHa / rinde), unidad: `kg CO2e por kg de ${/vi[ñn]|malbec/.test(texto) ? "uva" : "fruta"}` };
      referencia = "Uva para vino: ~0,1-0,3 kg CO2e/kg (sin contar bodega).";
    }
  }
  // ---------- Cultivos extensivos ----------
  else {
    // Primero lo que se ve / declara en el lote; el nombre del proyecto sólo como último recurso
    const id = cultivoDesde(`${e.claseSatelital ?? ""} ${e.usoActual ?? ""}`) ?? cultivoDesde(e.proyecto);
    const c = CULTIVOS[id ?? "soja"];
    sistema = c.nombre;
    if (!id) supuestos.push("Cultivo no identificado: se asume soja de siembra directa.");
    if (c.nKgHa) desglose.push({ fuente: `Fertilizante nitrogenado (${c.nKgHa} kg N/ha)`, tco2e: (c.nKgHa * KG_CO2E_POR_KG_N * ha) / 1000 });
    desglose.push({ fuente: `Gasoil de siembra, pulverización y cosecha (${c.gasoilLHa} L/ha)`, tco2e: (c.gasoilLHa * KG_CO2E_POR_L_GASOIL * ha) / 1000 });
    desglose.push({ fuente: "N2O de los rastrojos", tco2e: (c.nRastrojoKgHa * 0.0125 * N2O_N * GWP_N2O * ha) / 1000 });
    desglose.push({ fuente: "Semilla y agroquímicos (fabricación)", tco2e: c.otrosT * ha });
    const totalHa = (c.nKgHa * KG_CO2E_POR_KG_N + c.gasoilLHa * KG_CO2E_POR_L_GASOIL + c.nRastrojoKgHa * 0.0125 * N2O_N * GWP_N2O) / 1000 + c.otrosT;
    intensidad = { valor: r2(totalHa / c.rindeTHa), unidad: `kg CO2e por ${c.producto}` };
    supuestos.push(`Rinde de referencia ${c.rindeTHa} t/ha; siembra directa (sin quema ni cambio de uso del suelo).`);
    referencia = "Granos en Argentina con siembra directa: ~0,15-0,35 kg CO2e/kg.";
  }

  const total = desglose.reduce((s, d) => s + d.tco2e, 0);
  const porHa = total / ha;
  // Nivel por hectárea respecto de sistemas típicos
  const nivel: HuellaCarbono["nivel"] = porHa < 0 ? "captura" : porHa < 1 ? "bajo" : porHa < 2.5 ? "medio" : "alto";

  return {
    sistema,
    base,
    hectareas: ha,
    totalTco2e: Math.round(total),
    porHa: r2(porHa),
    desglose: desglose.map((d) => ({ ...d, tco2e: Math.round(d.tco2e * 10) / 10 })),
    intensidad,
    nivel,
    referencia,
    supuestos,
  };
}

/** Equivalencias fáciles de entender para 1 año de emisiones. */
export function equivalencias(tco2e: number) {
  const t = Math.abs(tco2e);
  return {
    autos: Math.round(t / 2.0), // auto particular ~2 t CO2/año (12.000 km)
    hogares: Math.round(t / 1.5), // consumo eléctrico de un hogar argentino ~1,5 t CO2/año
  };
}
