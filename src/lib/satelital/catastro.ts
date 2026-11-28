// =====================================================================
// Verificación catastral: el polígono declarado vs las parcelas oficiales
//
// Córdoba: IDECOR publica el parcelario provincial por WFS abierto
//   https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/wfs  (capa idecor:parcelas)
//   Atributos: nomenclatura catastral, designación, tipo (rural/urbana),
//   superficie de tierra, valuación fiscal. No incluye datos del titular.
// Otras provincias: Mendoza (IDEMendoza) comparte WMS/WFS sólo con organismos
// adheridos; Corrientes no publica un geoservicio de parcelas. Para esas, la
// verificación queda "no disponible" y se apoya en el título/contrato.
//
// Método: se muestrea el lote con una grilla de puntos y se cuenta en qué
// parcela cae cada punto → % del lote en cada parcela, % del lote sin parcela
// rural, y valuación fiscal prorrateada por la superficie usada.
// =====================================================================
import { bbox, dentro, grilla, type Poligono, type Punto } from "./geo";
import { cacheDisco, fetchConReintento } from "./http";

const IDECOR_WFS = "https://idecor-ws.mapascordoba.gob.ar/geoserver/idecor/wfs";

export type ParcelaCatastral = {
  nomenclatura: string;
  designacion: string | null;
  tipo: string | null; // RURAL / URBANA
  estado: string | null; // BALDIO / EDIFICADO …
  superficieHa: number;
  valuacionFiscal: number | null; // ARS
  pctDelLote: number; // % del lote que cae en esta parcela
  pctDeLaParcela: number; // % de la parcela ocupada por el lote
  anillo: Punto[]; // contorno exterior (para dibujarla)
};

export type VerificacionCatastral =
  | { disponible: false; fuente: string; motivo: string }
  | {
      disponible: true;
      fuente: string;
      consultado: string; // fecha ISO
      parcelas: ParcelaCatastral[];
      coberturaPct: number; // % del lote que cae sobre parcelas rurales
      parcelaPrincipalPct: number; // % del lote en la parcela que más ocupa
      valuacionFiscalProrrateada: number | null; // valuación fiscal de la tierra usada por el lote
      resultado: "coincide" | "varias_parcelas" | "parcial" | "fuera_de_catastro";
      lectura: string;
    };

type GeoJsonParcela = {
  type: "Feature";
  geometry: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] };
  properties: Record<string, unknown>;
};

const PROVINCIAS_SIN_SERVICIO: Record<string, string> = {
  Mendoza: "IDEMendoza (ATM) comparte sus geoservicios de parcelas sólo con organismos adheridos.",
  Corrientes: "La Dirección de Catastro de Corrientes no publica un geoservicio de parcelas.",
};

/** Anillos exteriores de un (Multi)Polygon GeoJSON. */
function anillos(g: GeoJsonParcela["geometry"]): Punto[][] {
  return g.type === "Polygon"
    ? [(g.coordinates as number[][][])[0] as Punto[]]
    : (g.coordinates as number[][][][]).map((p) => p[0] as Punto[]);
}

async function parcelasIdecor(p: Poligono): Promise<GeoJsonParcela[]> {
  const [a, b, c, d] = bbox(p);
  // WFS 2.0 con EPSG:4326 usa orden lat,lon en el BBOX
  const url = `${IDECOR_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=idecor:parcelas&outputFormat=application/json&srsName=EPSG:4326&count=200&bbox=${b},${a},${d},${c},urn:ogc:def:crs:EPSG::4326`;
  return cacheDisco(`idecor:${url}`, 30 * 86400_000, async () => {
    const res = await fetchConReintento(url, { headers: { "User-Agent": "AgroScore/1.0 (verificacion catastral)" } });
    if (!res.ok) throw new Error(`IDECOR: ${res.status}`);
    return ((await res.json()) as { features: GeoJsonParcela[] }).features;
  });
}

const num = (v: unknown) => (typeof v === "number" ? v : v == null ? null : Number(v));
const str = (v: unknown) => (v == null || v === "" ? null : String(v));

export async function verificarCatastro(poligono: Poligono, provincia: string | null, hoy = new Date()): Promise<VerificacionCatastral> {
  if (provincia !== "Córdoba") {
    return {
      disponible: false,
      fuente: provincia ? `Catastro de ${provincia}` : "Catastro provincial",
      motivo: PROVINCIAS_SIN_SERVICIO[provincia ?? ""] ?? "La provincia no publica un geoservicio de parcelas abierto (por ahora sólo Córdoba vía IDECOR).",
    };
  }

  const features = await parcelasIdecor(poligono);
  const parcelas = features.map((f) => ({ f, ringsP: anillos(f.geometry) }));

  // Muestreo del lote: grilla de ~2.500 puntos dentro del bbox, nos quedamos con los que caen en el lote
  const { puntos } = grilla(bbox(poligono), 50);
  const enLote = puntos.filter((pt) => dentro(pt, poligono));
  const conteo = new Map<number, number>();
  let cubiertos = 0;
  for (const pt of enLote) {
    const i = parcelas.findIndex(({ f, ringsP }) =>
      String(f.properties.Tipo_Parcela ?? "RURAL").toUpperCase() === "RURAL" && ringsP.some((r) => dentro(pt, { type: "Polygon", coordinates: [r] })),
    );
    if (i >= 0) {
      conteo.set(i, (conteo.get(i) ?? 0) + 1);
      cubiertos++;
    }
  }
  const total = Math.max(enLote.length, 1);
  const haLote = hectareasDe(poligono);

  const usadas: ParcelaCatastral[] = [...conteo.entries()]
    .map(([i, n]) => {
      const pr = parcelas[i].f.properties;
      const supHa = (num(pr.Superficie_Tierra_Rural) ?? 0) / 10_000;
      const pctDelLote = (n / total) * 100;
      const haEnParcela = (pctDelLote / 100) * haLote;
      return {
        nomenclatura: str(pr.Nomenclatura) ?? "—",
        designacion: str(pr.desig_oficial),
        tipo: str(pr.Tipo_Parcela),
        estado: str(pr.Estado),
        superficieHa: Math.round(supHa * 10) / 10,
        valuacionFiscal: num(pr.Valuacion_Tierra_Rural) ?? num(pr.Valuacion),
        pctDelLote: Math.round(pctDelLote * 10) / 10,
        pctDeLaParcela: supHa > 0 ? Math.min(100, Math.round((haEnParcela / supHa) * 1000) / 10) : 0,
        anillo: parcelas[i].ringsP[0].map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6] as Punto),
      };
    })
    .filter((p) => p.pctDelLote >= 1) // descartar roces de borde
    .sort((x, y) => y.pctDelLote - x.pctDelLote);

  const coberturaPct = Math.round((cubiertos / total) * 1000) / 10;
  const principal = usadas[0]?.pctDelLote ?? 0;
  const valuacion = usadas.every((p) => p.valuacionFiscal != null)
    ? Math.round(usadas.reduce((s, p) => s + (p.valuacionFiscal ?? 0) * (p.pctDeLaParcela / 100), 0))
    : null;

  const resultado: Extract<VerificacionCatastral, { disponible: true }>["resultado"] =
    coberturaPct < 50 ? "fuera_de_catastro" : principal >= 85 ? "coincide" : coberturaPct >= 90 ? "varias_parcelas" : "parcial";
  const lectura = {
    coincide: `El lote cae ${principal}% dentro de una sola parcela rural (${usadas[0]?.nomenclatura}). Pedir el título o contrato de esa nomenclatura.`,
    varias_parcelas: `El lote abarca ${usadas.length} parcelas catastrales (la principal tiene el ${principal}%). Pedir título o contrato de cada una.`,
    parcial: `Sólo el ${coberturaPct}% del lote cae sobre parcelas rurales registradas: revisar el polígono dibujado.`,
    fuera_de_catastro: `El ${100 - coberturaPct}% del lote no cae sobre parcelas rurales registradas: el polígono no coincide con el catastro.`,
  }[resultado];

  return {
    disponible: true,
    fuente: "IDECOR · Parcelario de la Provincia de Córdoba (WFS)",
    consultado: hoy.toISOString().slice(0, 10),
    parcelas: usadas,
    coberturaPct,
    parcelaPrincipalPct: principal,
    valuacionFiscalProrrateada: valuacion,
    resultado,
    lectura,
  };
}

function hectareasDe(p: Poligono) {
  const pts = p.coordinates[0];
  const lat0 = (pts.reduce((s, c) => s + c[1], 0) / pts.length) * (Math.PI / 180);
  const kx = 111_320 * Math.cos(lat0), ky = 111_320;
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) s += pts[i][0] * kx * pts[i + 1][1] * ky - pts[i + 1][0] * kx * pts[i][1] * ky;
  return Math.abs(s) / 2 / 10_000;
}
