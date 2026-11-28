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

/** Superficie aproximada de un anillo [lng, lat] en hectáreas. */
function hectareasAnillo(anillo: [number, number][]) {
  const lat0 = ((anillo.reduce((s, p) => s + p[1], 0) / anillo.length) * Math.PI) / 180;
  const kx = 111_320 * Math.cos(lat0), ky = 111_320;
  let s = 0;
  for (let i = 0; i < anillo.length - 1; i++) s += anillo[i][0] * kx * anillo[i + 1][1] * ky - anillo[i + 1][0] * kx * anillo[i][1] * ky;
  return Math.abs(s) / 2 / 10_000;
}

export function MapaLote({ nombre, anillo, alto = 420, parcelas = [] }: Props) {
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<LMap | null>(null);
  const [vista, setVista] = useState<"lote" | "region">("lote");
  const caja = useRef<HTMLDivElement>(null);
  const [grande, setGrande] = useState(false);
  const [enFull, setEnFull] = useState(false);

  // Al ampliar o achicar, Leaflet necesita recalcular su tamaño; en grande se habilita el zoom con la rueda
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    const t = setTimeout(() => {
      m.invalidateSize();
      if (grande) m.scrollWheelZoom.enable();
      else m.scrollWheelZoom.disable();
    }, 60);
    document.body.style.overflow = grande ? "hidden" : "";
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && setGrande(false);
    window.addEventListener("keydown", esc, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", esc, true);
      document.body.style.overflow = "";
    };
  }, [grande]);

  // Si el usuario sale de pantalla completa con Esc, volvemos al tamaño normal
  useEffect(() => {
    const salir = () => {
      setEnFull(!!document.fullscreenElement);
      if (!document.fullscreenElement) setGrande(false);
      setTimeout(() => mapa.current?.invalidateSize(), 60);
    };
    document.addEventListener("fullscreenchange", salir);
    return () => document.removeEventListener("fullscreenchange", salir);
  }, []);

  const pantallaCompleta = async () => {
    setGrande(true);
    try {
      await caja.current?.requestFullscreen();
    } catch {
      // Sin Fullscreen API (p. ej. iPhone): queda ampliado a toda la ventana
    }
  };
  const cerrar = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    setGrande(false);
  };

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
          .bindTooltip(`Catastro oficial · ${p.etiqueta}`, { sticky: true })
          .addTo(m);
      }
      const poligono = L.polygon(latlngs, { color: "#f59e0b", weight: 3, fillColor: "#f59e0b", fillOpacity: 0.18 }).addTo(m);
      poligono.bindTooltip(nombre, { permanent: true, direction: "top", className: "font-semibold" });
      // Hover: aclarar que el contorno naranja es lo que declaró el productor
      const haDeclaradas = hectareasAnillo(anillo).toLocaleString("es-AR", { maximumFractionDigits: 1 });
      poligono.on("mouseover", () => {
        poligono.setTooltipContent(`<strong>Terreno declarado por el productor</strong><br/>${nombre} · ${haDeclaradas} ha<br/><em>Click para acercar</em>`);
        poligono.setStyle({ fillOpacity: 0.3 });
      });
      // Click en el área declarada: zoom animado centrado en ese terreno
      poligono.on("click", () => {
        m.flyToBounds(poligono.getBounds(), { padding: [24, 24], duration: 0.8, maxZoom: 18 });
      });
      poligono.on("mouseout", () => {
        poligono.setTooltipContent(nombre);
        poligono.setStyle({ fillOpacity: 0.18 });
      });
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
    <div
      ref={caja}
      className={grande ? "fixed inset-0 z-[2000] flex flex-col bg-stone-950 p-3 sm:p-5" : "relative overflow-hidden rounded-xl"}
      role={grande ? "dialog" : undefined}
      aria-label={grande ? `Mapa ampliado del lote ${nombre}` : undefined}
    >
      {grande && (
        <div className="mb-3 flex items-center justify-between gap-3 text-white">
          <div>
            <p className="text-lg font-semibold">{nombre}</p>
            <p className="text-xs text-stone-300">
              Naranja: terreno declarado por el productor{parcelas.length ? " · Blanco punteado: catastro oficial" : ""} · Rueda del mouse para hacer zoom
            </p>
          </div>
          <div className="flex gap-2">
            {!enFull && (
              <button type="button" onClick={pantallaCompleta} className="rounded-md bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">
                ⛶ Pantalla completa
              </button>
            )}
            <button type="button" onClick={cerrar} className="rounded-md bg-white px-3 py-1.5 text-sm font-medium text-stone-900 hover:bg-stone-200">
              ✕ Cerrar
            </button>
          </div>
        </div>
      )}
      <div className={grande ? "relative flex-1 overflow-hidden rounded-xl" : "relative"}>
      <div ref={div} style={{ height: grande ? "100%" : alto }} className="w-full bg-stone-200" aria-label={`Mapa del lote ${nombre}`} />
      {!grande && (
        <div className="absolute right-3 top-[60px] z-[1000] flex flex-col gap-1">
          <button
            type="button"
            onClick={() => setGrande(true)}
            title="Ampliar el mapa a toda la ventana"
            className="rounded-md bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-stone-800 shadow hover:bg-white"
          >
            ⤢ Ampliar
          </button>
          <button
            type="button"
            onClick={pantallaCompleta}
            title="Ver el mapa en pantalla completa"
            className="rounded-md bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-stone-800 shadow hover:bg-white"
          >
            ⛶ Pantalla completa
          </button>
        </div>
      )}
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
    </div>
  );
}
