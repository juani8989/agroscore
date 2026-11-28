"use client";

// Mapa interactivo con los lotes de un productor sobre imagen satelital.
// Color según el estado: verde = verificado, ámbar = cargado (falta verificar), rojo = rechazado.
// Pasar el mouse muestra de qué se trata; click (en el mapa o en la lista) acerca al lote;
// se puede ampliar a toda la ventana o a pantalla completa.
import { useCallback, useEffect, useRef, useState } from "react";
import { Expand, Layers, LocateFixed, Maximize2, X } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, LatLngBounds, Map as LMap, Polygon, TileLayer } from "leaflet";

export type LoteMapa = {
  id: string;
  nombre: string;
  hectareas: number;
  estado: "declarado" | "verificado" | "rechazado" | string;
  /** Anillo exterior en [lng, lat] (GeoJSON) */
  anillo?: [number, number][] | null;
  lat?: number | null;
  lng?: number | null;
  uso?: string | null;
  tenencia?: string | null;
  satelite?: string | null;
  /** true si el satélite coincide con lo declarado, false si no, null sin dato */
  coincide?: boolean | null;
};

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
export const COLOR_ESTADO: Record<string, string> = { verificado: "#10b981", rechazado: "#ef4444", declarado: "#f59e0b" };
const ESTADO_LABEL: Record<string, string> = { verificado: "Verificado", declarado: "Cargado · falta verificar", rechazado: "Rechazado" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const ha = (n: number) => `${n.toLocaleString("es-AR")} ha`;
const colorDe = (l: LoteMapa) => COLOR_ESTADO[l.estado] ?? COLOR_ESTADO.declarado;

function fichaHtml(l: LoteMapa, pie: string) {
  const c = colorDe(l);
  return `<div style="min-width:200px;font-family:inherit">
    <div style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:600;color:${c};text-transform:uppercase;letter-spacing:.03em">
      <span style="width:8px;height:8px;border-radius:9999px;background:${c}"></span>${ESTADO_LABEL[l.estado] ?? esc(l.estado)}</div>
    <div style="margin-top:4px;font-size:14px;font-weight:600;color:#1c1917">${esc(l.nombre)} · ${ha(l.hectareas)}</div>
    <div style="margin-top:4px;display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:12px;color:#44403c">
      ${l.uso ? `<span style="color:#78716c">Declarado</span><span>${esc(l.uso)}</span>` : ""}
      ${l.tenencia ? `<span style="color:#78716c">Tenencia</span><span>${esc(l.tenencia)}</span>` : ""}
      ${l.satelite ? `<span style="color:#78716c">Satélite</span><span style="color:${l.coincide === false ? "#b45309" : "#44403c"}">${esc(l.satelite)}${l.coincide == null ? "" : l.coincide ? " ✓" : " · no coincide"}</span>` : `<span style="color:#78716c">Satélite</span><span>todavía sin análisis</span>`}
      ${l.anillo?.length ? "" : `<span style="color:#78716c">Mapa</span><span>solo la ubicación (falta el contorno)</span>`}
    </div>
    <div style="margin-top:6px;font-size:11px;color:#a8a29e">${pie}</div>
  </div>`;
}

export function MapaMisLotes({ lotes, alto = 260 }: { lotes: LoteMapa[]; alto?: number }) {
  const caja = useRef<HTMLDivElement>(null);
  const div = useRef<HTMLDivElement>(null);
  const mapa = useRef<LMap | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const capas = useRef(new Map<string, { poly: Polygon | null; dot: CircleMarker }>());
  const fondos = useRef<{ sat: TileLayer; calles: TileLayer } | null>(null);

  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [grande, setGrande] = useState(false);
  const [enFull, setEnFull] = useState(false);
  const [fondo, setFondo] = useState<"sat" | "calles">("sat");

  const ubicable = (l: LoteMapa) => !!(l.anillo?.length || (l.lat != null && l.lng != null));
  const hayMapa = lotes.some(ubicable);

  const boundsDe = useCallback((ids: string[]): LatLngBounds | null => {
    const L = leaflet.current;
    if (!L) return null;
    const b = L.latLngBounds([]);
    for (const id of ids) {
      const c = capas.current.get(id);
      if (c?.poly) b.extend(c.poly.getBounds());
      else if (c) b.extend(c.dot.getLatLng());
    }
    return b.isValid() ? b : null;
  }, []);

  const irA = useCallback(
    (id: string) => {
      const m = mapa.current, c = capas.current.get(id), b = boundsDe([id]);
      if (!m || !c || !b) return;
      if (c.poly) m.flyToBounds(b, { padding: [24, 24], duration: 0.9, maxZoom: 17 });
      else m.flyTo(b.getCenter(), 16, { duration: 0.9 });
      setSel(id);
      m.once("moveend", () => c.dot.openPopup());
    },
    [boundsDe],
  );

  const verTodos = useCallback(() => {
    const b = boundsDe([...capas.current.keys()]);
    if (b) mapa.current?.flyToBounds(b, { padding: [30, 30], duration: 0.8, maxZoom: 15 });
    mapa.current?.closePopup();
    setSel(null);
  }, [boundsDe]);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      const L = (await import("leaflet")).default;
      leaflet.current = L;
      if (cancelado || !div.current || mapa.current) return;
      const sat = L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, attribution: "Imágenes © Esri, Maxar" });
      const calles = L.tileLayer(`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, attribution: "© Esri" });
      const nombres = L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19 });
      fondos.current = { sat, calles };
      const m = L.map(div.current, { layers: [sat, nombres], scrollWheelZoom: false });

      for (const l of lotes) {
        if (!(l.anillo?.length || (l.lat != null && l.lng != null))) continue;
        const color = colorDe(l);
        let poly: Polygon | null = null;
        if (l.anillo?.length) {
          poly = L.polygon(l.anillo.map(([lng, lat]) => [lat, lng] as [number, number]), { color, weight: 3, fillColor: color, fillOpacity: 0.22 })
            .bindTooltip(fichaHtml(l, "Click para acercar"), { sticky: true, opacity: 1 })
            .addTo(m);
          poly.on("mouseover", () => setHover(l.id));
          poly.on("mouseout", () => setHover(null));
          poly.on("click", () => irA(l.id));
        }
        const centro = poly ? poly.getBounds().getCenter() : L.latLng(l.lat!, l.lng!);
        const dot = L.circleMarker(centro, { radius: 8, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 })
          .bindTooltip(fichaHtml(l, "Click para acercar"), { direction: "top", offset: [0, -8], opacity: 1 })
          .bindPopup(fichaHtml(l, "Usá el botón de “ver todos” para volver"), { maxWidth: 280 })
          .addTo(m);
        dot.on("mouseover", () => setHover(l.id));
        dot.on("mouseout", () => setHover(null));
        dot.on("click", () => irA(l.id));
        capas.current.set(l.id, { poly, dot });
      }
      mapa.current = m;
      const b = boundsDe([...capas.current.keys()]);
      if (b) m.fitBounds(b, { padding: [30, 30], maxZoom: 15 });
      else m.setView([-34.6, -63.5], 5);
    })();
    const capasActuales = capas.current;
    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
      capasActuales.clear();
    };
  }, [lotes, boundsDe, irA]);

  useEffect(() => {
    capas.current.forEach((c, id) => {
      const activo = id === sel || id === hover;
      c.poly?.setStyle({ weight: activo ? 5 : 3, fillOpacity: activo ? 0.4 : 0.22 });
      c.dot.setRadius(activo ? 11 : 8);
    });
  }, [sel, hover]);

  useEffect(() => {
    const m = mapa.current, f = fondos.current;
    if (!m || !f) return;
    if (fondo === "sat") { f.calles.remove(); f.sat.addTo(m).bringToBack(); }
    else { f.sat.remove(); f.calles.addTo(m).bringToBack(); }
  }, [fondo]);

  useEffect(() => {
    const m = mapa.current;
    const t = setTimeout(() => {
      m?.invalidateSize();
      if (grande) m?.scrollWheelZoom.enable();
      else m?.scrollWheelZoom.disable();
    }, 60);
    document.body.style.overflow = grande ? "hidden" : "";
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && setGrande(false);
    window.addEventListener("keydown", tecla, true);
    return () => { clearTimeout(t); window.removeEventListener("keydown", tecla, true); document.body.style.overflow = ""; };
  }, [grande]);

  useEffect(() => {
    const cambio = () => {
      setEnFull(!!document.fullscreenElement);
      if (!document.fullscreenElement) setGrande(false);
      setTimeout(() => mapa.current?.invalidateSize(), 60);
    };
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);

  const pantallaCompleta = async () => {
    setGrande(true);
    try { await caja.current?.requestFullscreen(); } catch { /* sin Fullscreen API: queda ampliado */ }
  };
  const cerrar = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    setGrande(false);
  };

  const boton = "grid h-8 w-8 place-items-center rounded-lg bg-white/95 text-stone-800 shadow hover:bg-white";

  return (
    <div
      ref={caja}
      className={grande ? "fixed inset-0 z-[2000] flex flex-col bg-stone-950 p-3 text-white sm:p-5" : ""}
      role={grande ? "dialog" : undefined}
      aria-label={grande ? "Mapa de mis lotes ampliado" : undefined}
    >
      {grande && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">Tus lotes</p>
            <p className="text-xs text-stone-300">Verde: verificado · Ámbar: falta verificar · Rojo: rechazado · Rueda del mouse para hacer zoom</p>
          </div>
          <div className="flex gap-2">
            {!enFull && (
              <button type="button" onClick={pantallaCompleta} className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">
                <Expand className="h-4 w-4" aria-hidden /> Pantalla completa
              </button>
            )}
            <button type="button" onClick={cerrar} className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-sm font-medium text-stone-900 hover:bg-stone-200">
              <X className="h-4 w-4" aria-hidden /> Cerrar
            </button>
          </div>
        </div>
      )}

      <div className={grande ? "grid min-h-0 flex-1 gap-4 lg:grid-cols-[1fr_300px]" : ""}>
        <div className={`relative overflow-hidden rounded-xl ${grande ? "h-full min-h-[300px]" : ""}`}>
          {hayMapa ? (
            <div ref={div} style={{ height: grande ? "100%" : alto }} className="w-full bg-stone-200" aria-label="Mapa de mis lotes" />
          ) : (
            <div className="grid h-40 place-items-center rounded-xl border border-dashed border-stone-300 bg-stone-50 px-4 text-center text-sm text-stone-500">
              Tus lotes todavía no tienen ubicación en el mapa.
            </div>
          )}
          {hayMapa && (
            <div className="absolute right-[10px] top-[10px] z-[1000] flex flex-col gap-1.5">
              {!grande && (
                <button type="button" onClick={() => setGrande(true)} title="Ampliar el mapa" aria-label="Ampliar el mapa" className={boton}>
                  <Maximize2 className="h-4 w-4" aria-hidden />
                </button>
              )}
              <button type="button" onClick={verTodos} title="Ver todos mis lotes" aria-label="Ver todos mis lotes" className={boton}>
                <LocateFixed className="h-4 w-4" aria-hidden />
              </button>
              <button type="button" onClick={() => setFondo((f) => (f === "sat" ? "calles" : "sat"))}
                title={fondo === "sat" ? "Ver mapa de calles" : "Ver imagen satelital"} aria-label="Cambiar fondo del mapa" className={boton}>
                <Layers className="h-4 w-4" aria-hidden />
              </button>
            </div>
          )}
        </div>

        <ul className={`space-y-1.5 ${grande ? "overflow-y-auto" : "mt-3"}`}>
          {lotes.map((l) => {
            const activo = sel === l.id;
            const sePuede = ubicable(l);
            return (
              <li key={l.id}>
                <button
                  type="button"
                  disabled={!sePuede}
                  onClick={() => irA(l.id)}
                  onMouseEnter={() => setHover(l.id)}
                  onMouseLeave={() => setHover(null)}
                  title={sePuede ? "Ver en el mapa" : "Sin ubicación en el mapa"}
                  className={`w-full rounded-xl border px-3 py-2 text-left text-sm transition disabled:cursor-default ${
                    activo
                      ? "border-stone-900 bg-stone-900 text-white"
                      : grande
                        ? "border-white/10 bg-white/5 text-white hover:bg-white/10"
                        : "border-stone-200 hover:border-stone-300 hover:bg-stone-50"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorDe(l) }} />
                      <span className="truncate font-medium">{l.nombre}</span>
                    </span>
                    <span className={`shrink-0 text-xs ${activo || grande ? "text-stone-300" : "text-stone-500"}`}>{ha(l.hectareas)}</span>
                  </span>
                  <span className={`mt-0.5 block pl-[18px] text-xs ${activo || grande ? "text-stone-300" : "text-stone-500"}`}>
                    {ESTADO_LABEL[l.estado] ?? l.estado}
                    {l.satelite && (
                      <span className={l.coincide === false ? (activo || grande ? "text-amber-300" : "text-amber-700") : ""}>
                        {" · "}Satélite: {l.satelite}{l.coincide === false ? " (no coincide)" : ""}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
