"use client";

// Mapa interactivo de la cartera del inversor: lotes financiados (verde) y en evaluación (celeste).
// - Pasar el mouse por un lote (en el mapa o en la lista) muestra de qué se trata.
// - Click: vuela hasta el lote, lo resalta y abre la ficha resumida.
// - Filtros por tipo, "Ver todos", ampliar a toda la ventana y pantalla completa opcional.
// - Cualquier botón de la página puede pedir "ver en mapa" con el evento `ver-en-mapa-cartera`.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Expand, Layers, LocateFixed, Maximize2, X } from "lucide-react";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, Map as LMap, Polygon, TileLayer } from "leaflet";

export type LoteCartera = {
  id: string;
  nombre: string;
  hectareas: number;
  anillo: [number, number][] | null;
  lat: number | null;
  lng: number | null;
  tipo: "cartera" | "evaluacion";
  solicitudId: string;
  productor: string;
  proyecto: string;
  provincia: string | null;
  score: number | null;
  categoria: string | null;
  monto: number;
  verificado: string;
  satelite: string | null;
};

export const EVENTO_VER_EN_MAPA = "ver-en-mapa-cartera";

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const TIPO = {
  cartera: { color: "#10b981", label: "En tu cartera", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", punto: "bg-emerald-500" },
  evaluacion: { color: "#0ea5e9", label: "En evaluación", chip: "bg-sky-50 text-sky-700 ring-sky-200", punto: "bg-sky-500" },
} as const;
const VERIF: Record<string, string> = { verificado: "Tenencia verificada", declarado: "Tenencia declarada", rechazado: "Tenencia rechazada" };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const millones = (n: number) => `$ ${(n / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
const ha = (n: number) => `${n.toLocaleString("es-AR")} ha`;

function fichaHtml(l: LoteCartera, conLink: boolean) {
  const t = TIPO[l.tipo];
  return `<div style="min-width:220px;font-family:inherit">
    <div style="display:flex;align-items:center;gap:6px;font-size:11px;font-weight:600;color:${t.color};text-transform:uppercase;letter-spacing:.03em">
      <span style="width:8px;height:8px;border-radius:9999px;background:${t.color}"></span>${t.label}</div>
    <div style="margin-top:4px;font-size:14px;font-weight:600;color:#1c1917">${esc(l.nombre)} · ${ha(l.hectareas)}</div>
    <div style="font-size:12px;color:#57534e">${esc(l.productor)} · ${esc(l.proyecto)}</div>
    <div style="margin-top:6px;display:grid;grid-template-columns:auto 1fr;gap:2px 10px;font-size:12px;color:#44403c">
      <span style="color:#78716c">Score</span><span><b>${l.score ?? "—"}</b>/1000 ${l.categoria ? `· Cat. ${l.categoria}` : ""}</span>
      <span style="color:#78716c">Pide</span><span>${millones(l.monto)}</span>
      ${l.provincia ? `<span style="color:#78716c">Zona</span><span>${esc(l.provincia)}</span>` : ""}
      <span style="color:#78716c">Tierra</span><span>${VERIF[l.verificado] ?? l.verificado}</span>
      ${l.satelite ? `<span style="color:#78716c">Satélite</span><span>${esc(l.satelite)}</span>` : ""}
    </div>
    ${conLink ? `<a href="/banco/solicitud/${l.solicitudId}" style="display:inline-block;margin-top:8px;font-size:12px;font-weight:600;color:#0369a1">Ver ficha completa →</a>` : `<div style="margin-top:6px;font-size:11px;color:#a8a29e">Click para acercar</div>`}
  </div>`;
}

export function MapaCartera({ lotes }: { lotes: LoteCartera[] }) {
  const caja = useRef<HTMLDivElement>(null);
  const div = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const mapa = useRef<LMap | null>(null);
  const capas = useRef(new Map<string, { poly: Polygon | null; dot: CircleMarker }>());
  const fondos = useRef<{ sat: TileLayer; calles: TileLayer } | null>(null);

  const [filtro, setFiltro] = useState({ cartera: true, evaluacion: true });
  const [sel, setSel] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [grande, setGrande] = useState(false);
  const [enFull, setEnFull] = useState(false);
  const [fondo, setFondo] = useState<"sat" | "calles">("sat");

  const visibles = lotes.filter((l) => filtro[l.tipo]);

  const boundsDe = useCallback((ids: string[]) => {
    const L = (window as unknown as { L?: typeof import("leaflet") }).L;
    if (!L) return null;
    const b = L.latLngBounds([]);
    for (const id of ids) {
      const c = capas.current.get(id);
      if (!c) continue;
      if (c.poly) b.extend(c.poly.getBounds());
      else b.extend(c.dot.getLatLng());
    }
    return b.isValid() ? b : null;
  }, []);

  const verTodos = useCallback(() => {
    const b = boundsDe(visibles.map((l) => l.id));
    if (b) mapa.current?.flyToBounds(b, { padding: [40, 40], duration: 0.8, maxZoom: 14 });
    setSel(null);
    mapa.current?.closePopup();
  }, [boundsDe, visibles]);

  const irA = useCallback(
    (ids: string[], abrir = true) => {
      const m = mapa.current;
      const b = boundsDe(ids);
      if (!m || !b) return;
      m.flyToBounds(b, { padding: [40, 40], duration: 0.9, maxZoom: 16 });
      setSel(ids[0]);
      const c = capas.current.get(ids[0]);
      if (abrir && c) m.once("moveend", () => (c.poly ?? c.dot).openPopup(c.poly ? b.getCenter() : undefined));
      lista.current?.querySelector(`[data-id="${ids[0]}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    },
    [boundsDe],
  );

  // Crear el mapa y las capas una sola vez
  useEffect(() => {
    let cancelado = false;
    (async () => {
      const L = (await import("leaflet")).default;
      (window as unknown as { L: typeof L }).L = L;
      if (cancelado || !div.current || mapa.current) return;
      const sat = L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, attribution: "Imágenes © Esri, Maxar" });
      const calles = L.tileLayer(`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, attribution: "© Esri" });
      const nombres = L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19 });
      fondos.current = { sat, calles };
      const m = L.map(div.current, { layers: [sat, nombres], scrollWheelZoom: false, zoomControl: true });
      L.control.scale({ metric: true, imperial: false }).addTo(m);

      for (const l of lotes) {
        const color = TIPO[l.tipo].color;
        let poly: Polygon | null = null;
        if (l.anillo?.length) {
          poly = L.polygon(l.anillo.map(([lng, lat]) => [lat, lng] as [number, number]), { color, weight: 3, fillColor: color, fillOpacity: 0.22 });
          poly.bindTooltip(fichaHtml(l, false), { sticky: true, opacity: 1 }).bindPopup(fichaHtml(l, true), { maxWidth: 300 });
          poly.on("mouseover", () => { setHover(l.id); poly!.setStyle({ weight: 5, fillOpacity: 0.4 }); });
          poly.on("mouseout", () => { setHover(null); poly!.setStyle({ weight: 3, fillOpacity: 0.22 }); });
          poly.on("click", () => irA([l.id]));
        }
        const centro = poly ? poly.getBounds().getCenter() : L.latLng(l.lat!, l.lng!);
        const dot = L.circleMarker(centro, { radius: 8, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 });
        dot.bindTooltip(fichaHtml(l, false), { direction: "top", offset: [0, -8], opacity: 1 }).bindPopup(fichaHtml(l, true), { maxWidth: 300 });
        dot.on("mouseover", () => { setHover(l.id); dot.setRadius(11); });
        dot.on("mouseout", () => { setHover(null); dot.setRadius(8); });
        dot.on("click", () => irA([l.id]));
        capas.current.set(l.id, { poly, dot });
      }
      mapa.current = m;
      const b = boundsDe(lotes.map((l) => l.id));
      if (b) m.fitBounds(b, { padding: [40, 40], maxZoom: 14 });
      else m.setView([-34.6, -63.5], 5);
      setFiltro((f) => ({ ...f })); // dispara el efecto de filtros con el mapa listo
    })();
    const capasActuales = capas.current;
    return () => {
      cancelado = true;
      mapa.current?.remove();
      mapa.current = null;
      capasActuales.clear();
    };
  }, [lotes, boundsDe, irA]);

  // Mostrar u ocultar según los filtros
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    for (const l of lotes) {
      const c = capas.current.get(l.id);
      if (!c) continue;
      for (const capa of [c.poly, c.dot]) {
        if (!capa) continue;
        if (filtro[l.tipo]) capa.addTo(m);
        else capa.remove();
      }
    }
  }, [filtro, lotes]);

  // Resaltar el lote seleccionado / con el mouse en la lista
  useEffect(() => {
    capas.current.forEach((c, id) => {
      const activo = id === sel || id === hover;
      c.poly?.setStyle({ weight: activo ? 5 : 3, fillOpacity: activo ? 0.4 : 0.22 });
      c.dot.setRadius(activo ? 11 : 8);
      if (activo) c.dot.bringToFront();
    });
  }, [sel, hover]);

  // Fondo satélite / calles
  useEffect(() => {
    const m = mapa.current, f = fondos.current;
    if (!m || !f) return;
    if (fondo === "sat") { f.calles.remove(); f.sat.addTo(m).bringToBack(); }
    else { f.sat.remove(); f.calles.addTo(m).bringToBack(); }
  }, [fondo]);

  // Ampliar: recalcular tamaño, zoom con rueda, Esc para cerrar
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

  // "Ver en mapa" desde otras partes de la página (tabla de créditos)
  useEffect(() => {
    const ver = (e: Event) => {
      const solicitudId = (e as CustomEvent<string>).detail;
      const ids = lotes.filter((l) => l.solicitudId === solicitudId).map((l) => l.id);
      if (!ids.length) return;
      const tipo = lotes.find((l) => l.id === ids[0])!.tipo;
      setFiltro((f) => ({ ...f, [tipo]: true }));
      caja.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => irA(ids), 450);
    };
    window.addEventListener(EVENTO_VER_EN_MAPA, ver);
    return () => window.removeEventListener(EVENTO_VER_EN_MAPA, ver);
  }, [lotes, irA]);

  const pantallaCompleta = async () => {
    setGrande(true);
    try { await caja.current?.requestFullscreen(); } catch { /* sin Fullscreen API: queda ampliado */ }
  };
  const cerrar = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    setGrande(false);
  };

  const tot = (t: "cartera" | "evaluacion") => {
    const xs = lotes.filter((l) => l.tipo === t);
    return `${xs.length} lote(s) · ${ha(xs.reduce((s, l) => s + l.hectareas, 0))}`;
  };

  return (
    <section
      id="mapa-cartera"
      ref={caja}
      className={grande ? "fixed inset-0 z-[2000] flex flex-col bg-stone-950 p-3 text-white sm:p-5" : "rounded-2xl border border-stone-200 bg-white p-5"}
      role={grande ? "dialog" : undefined}
      aria-label={grande ? "Mapa de la cartera ampliado" : undefined}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={`font-semibold ${grande ? "text-lg text-white" : "text-stone-900"}`}>Dónde está tu plata</h2>
          <p className={`text-sm ${grande ? "text-stone-300" : "text-stone-500"}`}>
            Pasá el mouse por un lote para ver de qué se trata; hacé click para acercarte y abrir su ficha.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(["cartera", "evaluacion"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setFiltro((f) => ({ ...f, [t]: !f[t] }))}
              aria-pressed={filtro[t]}
              title={filtro[t] ? "Ocultar en el mapa" : "Mostrar en el mapa"}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
                filtro[t] ? TIPO[t].chip : "bg-stone-100 text-stone-400 ring-stone-200 line-through"
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${filtro[t] ? TIPO[t].punto : "bg-stone-300"}`} />
              {TIPO[t].label} · {tot(t)}
            </button>
          ))}
          {grande && (
            <>
              {!enFull && (
                <button type="button" onClick={pantallaCompleta} className="inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20">
                  <Expand className="h-4 w-4" aria-hidden /> Pantalla completa
                </button>
              )}
              <button type="button" onClick={cerrar} className="inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-1.5 text-sm font-medium text-stone-900 hover:bg-stone-200">
                <X className="h-4 w-4" aria-hidden /> Cerrar
              </button>
            </>
          )}
        </div>
      </div>

      <div className={`mt-4 grid gap-4 lg:grid-cols-[1fr_300px] ${grande ? "min-h-0 flex-1" : ""}`}>
        <div className={`relative overflow-hidden rounded-xl ${grande ? "h-full min-h-[300px]" : ""}`}>
          <div ref={div} style={{ height: grande ? "100%" : 420 }} className="w-full bg-stone-200" aria-label="Mapa de los lotes de la cartera" />
          <div className="absolute right-[10px] top-[10px] z-[1000] flex flex-col gap-2">
            {!grande && (
              <button type="button" onClick={() => setGrande(true)} title="Ampliar el mapa" aria-label="Ampliar el mapa"
                className="grid h-9 w-9 place-items-center rounded-lg bg-white/95 text-stone-800 shadow hover:bg-white">
                <Maximize2 className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button type="button" onClick={verTodos} title="Ver todos los lotes" aria-label="Ver todos los lotes"
              className="grid h-9 w-9 place-items-center rounded-lg bg-white/95 text-stone-800 shadow hover:bg-white">
              <LocateFixed className="h-4 w-4" aria-hidden />
            </button>
            <button type="button" onClick={() => setFondo((f) => (f === "sat" ? "calles" : "sat"))}
              title={fondo === "sat" ? "Ver mapa de calles" : "Ver imagen satelital"} aria-label="Cambiar fondo del mapa"
              className="grid h-9 w-9 place-items-center rounded-lg bg-white/95 text-stone-800 shadow hover:bg-white">
              <Layers className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>

        <ul ref={lista} className={`space-y-1.5 overflow-y-auto pr-1 ${grande ? "max-h-full" : "max-h-[420px]"}`}>
          {visibles.length === 0 && <li className="p-4 text-sm text-stone-400">Activá un filtro para ver lotes.</li>}
          {visibles.map((l) => {
            const activo = sel === l.id;
            return (
              <li key={l.id} data-id={l.id}>
                <button
                  type="button"
                  onClick={() => irA([l.id])}
                  onMouseEnter={() => setHover(l.id)}
                  onMouseLeave={() => setHover(null)}
                  className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                    activo
                      ? "border-stone-900 bg-stone-900 text-white"
                      : grande
                        ? "border-white/10 bg-white/5 text-white hover:bg-white/10"
                        : "border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50"
                  }`}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${TIPO[l.tipo].punto}`} />
                      <span className="truncate text-sm font-medium">{l.nombre}</span>
                    </span>
                    <span className={`shrink-0 text-xs tabular-nums ${activo || grande ? "text-stone-300" : "text-stone-500"}`}>{ha(l.hectareas)}</span>
                  </span>
                  <span className={`mt-0.5 block truncate pl-[18px] text-xs ${activo || grande ? "text-stone-300" : "text-stone-500"}`}>
                    {l.productor} · score {l.score ?? "—"} · {millones(l.monto)}
                  </span>
                  {activo && (
                    <Link href={`/banco/solicitud/${l.solicitudId}`} onClick={(e) => e.stopPropagation()} className="mt-1.5 inline-block pl-[18px] text-xs font-semibold text-sky-300 hover:underline">
                      Ver ficha completa →
                    </Link>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/** Botón chico para la tabla: lleva al lote en el mapa de la cartera. */
export function VerEnMapa({ solicitudId }: { solicitudId: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_VER_EN_MAPA, { detail: solicitudId }))}
      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50"
    >
      <LocateFixed className="h-3.5 w-3.5" aria-hidden /> Ver en mapa
    </button>
  );
}
