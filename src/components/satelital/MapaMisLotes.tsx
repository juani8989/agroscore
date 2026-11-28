"use client";

// Mapa con todos los lotes de un productor sobre imagen satelital.
// Color según el estado: verde = verificado, ámbar = cargado (falta verificar), rojo = rechazado.
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

export type LoteMapa = {
  id: string;
  nombre: string;
  hectareas: number;
  estado: "declarado" | "verificado" | "rechazado" | string;
  /** Anillo exterior en [lng, lat] (GeoJSON) */
  anillo?: [number, number][] | null;
  lat?: number | null;
  lng?: number | null;
  satelite?: string | null;
};

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
export const COLOR_ESTADO: Record<string, string> = { verificado: "#10b981", rechazado: "#ef4444", declarado: "#f59e0b" };

export function MapaMisLotes({ lotes, alto = 260 }: { lotes: LoteMapa[]; alto?: number }) {
  const div = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let m: import("leaflet").Map | null = null;
    let cancelado = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelado || !div.current) return;
      m = L.map(div.current, {
        layers: [
          L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, attribution: "Imágenes © Esri, Maxar" }),
          L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19 }),
        ],
        scrollWheelZoom: false,
        attributionControl: true,
      });
      const grupo = L.featureGroup().addTo(m);
      for (const l of lotes) {
        const color = COLOR_ESTADO[l.estado] ?? COLOR_ESTADO.declarado;
        const texto = `<strong>${l.nombre}</strong><br/>${l.hectareas.toLocaleString("es-AR")} ha${l.satelite ? `<br/>Satélite: ${l.satelite}` : ""}`;
        if (l.anillo?.length) {
          const p = L.polygon(l.anillo.map(([lng, lat]) => [lat, lng] as [number, number]), { color, weight: 3, fillColor: color, fillOpacity: 0.25 })
            .bindTooltip(texto, { sticky: true })
            .addTo(grupo);
          p.on("click", () => m?.flyToBounds(p.getBounds(), { padding: [20, 20], duration: 0.8, maxZoom: 17 }));
        } else if (l.lat != null && l.lng != null) {
          L.circleMarker([l.lat, l.lng], { radius: 9, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 }).bindTooltip(texto).addTo(grupo);
        }
      }
      const b = grupo.getBounds();
      if (b.isValid()) m.fitBounds(b, { padding: [30, 30], maxZoom: 15 });
      else m.setView([-34.6, -63.5], 5);
    })();
    return () => {
      cancelado = true;
      m?.remove();
    };
  }, [lotes]);

  return <div ref={div} style={{ height: alto }} className="w-full overflow-hidden rounded-xl bg-stone-200" aria-label="Mapa de mis lotes" />;
}
