import type { ResultadoGuardado } from "@/lib/satelital/lotesDemo";
import { mPorGradoLng } from "@/lib/satelital/geo";
import { MapaLote } from "./MapaLote";
import { VerEnGoogle } from "./VerEnGoogle";

/**
 * Ubicación del lote, de cerca a lejos:
 *  1) Mapa interactivo con el contorno del lote (satélite + rutas + localidades), con zoom libre.
 *  2) Exportar el contorno a Google Earth / Google My Maps (KML) y abrir la zona en Google.
 *  3) Vistas Sentinel-2: regional (~100 km) y panorama (~10 km).
 */
export function Ubicacion({ r }: { r: ResultadoGuardado }) {
  const anillo = r.poligono.coordinates[0] as [number, number][];
  return (
    <section className="space-y-4">
      <div className="rounded-2xl border border-stone-200 bg-white p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold text-stone-900">📍 Dónde está el campo</h2>
          <p className="text-xs text-stone-500">
            Contorno en naranja · {r.haPoligono.toLocaleString("es-AR")} ha · {r.lote.provincia}
            {r.poligonoAproximado && " · área aproximada (el lote no tiene polígono cargado)"}
          </p>
        </div>
        <MapaLote nombre={r.lote.nombre} anillo={anillo} />
        <div className="mt-4">
          <VerEnGoogle anillo={anillo} kmlHref={`/analisis/${r.id}/kml`} />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {r.region && r.imagenes.includes("region_color_real") && (
          <figure className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
            <Vista r={r} vista="region" />
            <figcaption className="p-3 text-sm">
              <span className="font-medium text-stone-900">Ubicación regional</span>
              <span className="text-stone-500">
                {" "}
                · {r.region.radioKm * 2} × {r.region.radioKm * 2} km · Sentinel-2
              </span>
            </figcaption>
          </figure>
        )}
        <Panorama r={r} />
      </div>
    </section>
  );
}

function centro(r: ResultadoGuardado): [number, number] {
  const pts = r.poligono.coordinates[0];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}

export function Panorama({ r, compacto = false }: { r: ResultadoGuardado; compacto?: boolean }) {
  if (!r.area || !r.imagenes.includes("area_color_real")) return null;
  if (compacto) return <Vista r={r} vista="area" compacto />;
  return (
    <figure className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <Vista r={r} vista="area" />
      <figcaption className="p-3 text-sm">
        <span className="font-medium text-stone-900">Panorama del área</span>
        <span className="text-stone-500">
          {" "}
          · {r.area.radioKm * 2} × {r.area.radioKm * 2} km · Sentinel-2 color real · lote en naranja
        </span>
      </figcaption>
    </figure>
  );
}

/** Imagen satelital con el lote marcado, escala y norte. */
function Vista({ r, vista, compacto = false }: { r: ResultadoGuardado; vista: "area" | "region"; compacto?: boolean }) {
  const caja = vista === "area" ? r.area! : r.region!;
  const [a, b, c, d] = caja.bbox;
  const S = 1000;
  const px = (lng: number) => ((lng - a) / (c - a)) * S;
  const py = (lat: number) => ((d - lat) / (d - b)) * S;
  const contorno = r.poligono.coordinates[0].map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(" ");
  const [cx, cy] = centro(r);
  const escalaKm = vista === "area" ? 2 : 20;
  const kmPx = (1000 / mPorGradoLng((b + d) / 2) / (c - a)) * S;
  const ancho = kmPx * escalaKm;

  return (
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/analisis/${r.id}/${vista}_color_real.png`}
        alt={`Vista satelital ${vista === "area" ? "del área" : "regional"} alrededor de ${r.lote.nombre}`}
        className="aspect-square w-full object-cover"
      />
      <svg viewBox={`0 0 ${S} ${S}`} className="absolute inset-0 h-full w-full" aria-hidden>
        {vista === "area" ? (
          <polygon points={contorno} fill="#f59e0b" fillOpacity={0.15} stroke="#f59e0b" strokeWidth={compacto ? 8 : 5} />
        ) : (
          <>
            {/* En la vista regional el lote es diminuto: se marca con mira y círculo */}
            <circle cx={px(cx)} cy={py(cy)} r={34} fill="none" stroke="#f59e0b" strokeWidth={6} />
            <circle cx={px(cx)} cy={py(cy)} r={7} fill="#f59e0b" stroke="white" strokeWidth={3} />
            {/* Recuadro del panorama de 10 km */}
            {r.area && (
              <rect
                x={px(r.area.bbox[0])}
                y={py(r.area.bbox[3])}
                width={px(r.area.bbox[2]) - px(r.area.bbox[0])}
                height={py(r.area.bbox[1]) - py(r.area.bbox[3])}
                fill="none"
                stroke="white"
                strokeWidth={3}
                strokeDasharray="10 8"
              />
            )}
          </>
        )}
        {!compacto && (
          <>
            <text x={px(cx)} y={py(cy) - (vista === "area" ? 72 : 56)} textAnchor="middle" fontSize="32" fontWeight="700" fill="white" stroke="#1c1917" strokeWidth={1.5} paintOrder="stroke">
              {r.lote.nombre}
            </text>
            <g transform={`translate(40 ${S - 50})`}>
              <rect x={-12} y={-34} width={ancho + 24} height={52} rx={6} fill="#1c1917" opacity={0.55} />
              <line x1={0} x2={ancho} y1={0} y2={0} stroke="white" strokeWidth={5} />
              <line x1={0} x2={0} y1={-8} y2={8} stroke="white" strokeWidth={4} />
              <line x1={ancho} x2={ancho} y1={-8} y2={8} stroke="white" strokeWidth={4} />
              <text x={ancho / 2} y={-12} textAnchor="middle" fontSize="24" fill="white">
                {escalaKm} km
              </text>
            </g>
            <text x={S - 30} y={50} textAnchor="end" fontSize="30" fontWeight="700" fill="white" stroke="#1c1917" strokeWidth={1.2} paintOrder="stroke">
              N ↑
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
