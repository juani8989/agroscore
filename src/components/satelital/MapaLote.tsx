"use client";

// Mapa interactivo (Leaflet) con el lote delimitado sobre imagen satelital,
// rutas y nombres de localidades. Se puede alejar para ubicarlo en la región.
// Capas de Esri (gratuitas con atribución); no requieren clave.
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { Map as LMap, LatLngBoundsExpression } from "leaflet";

type Props = {
  nombre: string;
  /** Anillo exterior del polígono en [lng, lat] (GeoJSON) */
  anillo: [number, number][];
  alto?: number;
  /** Parcelas catastrales oficiales para dibujar debajo del lote */
  parcelas?: { anillo: [number, number][]; etiqueta: string }[];
};

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

export function MapaLote({ nombre, anillo, alto = 420, parcelas = [] }: Props) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<LMap | null>(null);
  const [vista, setVista] = useState<"lote" | "region">("lote");

  useEffect(() => {
    let cancelado = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelado || !div.current || mapa.current) return;
      const latlngs = anillo.map(([lng, lat]) => [lat, lng] as [number, number]);

      const satelite = L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, {
        maxZoom: 19,
        attribution: "Imágenes © Esri, Maxar, Earthstar Geographics",
      });
      const calles = L.tileLayer(`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, attribution: "© Esri" });
      const rutas = L.tileLayer(`${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19 });
      const nombres = L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19 });

      const m = L.map(div.current, { layers: [satelite, rutas, nombres], scrollWheelZoom: false, zoomControl: true });
      L.control.layers({ "Satélite": satelite, "Mapa de calles": calles }, { Rutas: rutas, "Localidades y límites": nombres }, { collapsed: true }).addTo(m);
      L.control.scale({ metric: true, imperial: false }).addTo(m);

      for (const p of parcelas) {
        L.polygon(p.anillo.map(([lng, lat]) => [lat, lng] as [number, number]), { color: "#ffffff", weight: 2, dashArray: "6 5", fill: false })
          .bindTooltip(p.etiqueta, { sticky: true })
          .addTo(m);
      }
      const poligono = L.polygon(latlngs, { color: "#f59e0b", weight: 3, fillColor: "#f59e0b", fillOpacity: 0.18 }).addTo(m);
      poligono.bindTooltip(nombre, { permanent: true, direction: "top", className: "font-semibold" });
      m.fitBounds(poligono.getBounds(), { padding: [40, 40] });
      mapa.current = m;
    })();
    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
    };
  }, [anillo, nombre, parcelas]);

  const ir = (v: "lote" | "region") => {
    const m = mapa.current;
    if (!m) return;
    const lats = anillo.map((p) => p[1]), lngs = anillo.map((p) => p[0]);
    const b: LatLngBoundsExpression = [[Math.min(...lats), Math.min(...lngs)], [Math.max(...lats), Math.max(...lngs)]];
    if (v === "lote") m.fitBounds(b, { padding: [40, 40] });
    else m.setView([(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2], 10);
    setVista(v);
  };

  return (
    <div className="relative overflow-hidden rounded-xl">
      <div ref={div} style={{ height: alto }} className="w-full bg-stone-200" aria-label={`Mapa del lote ${nombre}`} />
      <div className="absolute bottom-3 left-1/2 z-[1000] flex -translate-x-1/2 gap-1 rounded-lg bg-white/95 p-1 text-xs font-medium shadow">
        {(["lote", "region"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => ir(v)}
            className={`rounded-md px-3 py-1.5 ${vista === v ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100"}`}
          >
            {v === "lote" ? "Ver el lote" : "Ver la zona (~40 km)"}
          </button>
        ))}
      </div>
    </div>
  );
}
