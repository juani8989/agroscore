import { AlertTriangle, Check, OctagonX, Satellite } from "lucide-react";
import type { Clima } from "@/lib/satelital/clima";
import { CULTIVO, nombreCultivo, type Clase } from "@/lib/satelital/fenologia";
import type { Terreno } from "@/lib/satelital/terreno";

export type FilaAnalisis = {
  lote_id: string;
  fecha: string;
  created_at: string;
  version_modelo: string;
  riesgo_inundacion: number;
  categoria_riesgo: "bajo" | "medio" | "alto" | "muy alto";
  cultivo_detectado: string | null;
  coincide_declarado: boolean | null;
  ndvi_actual: number | null;
  terreno: Terreno;
  clima: Clima;
  factores: { texto: string; peso: "alto" | "medio" | "bajo" }[];
  alertas: { nivel: "alta" | "media"; texto: string }[];
};

const COLOR: Record<FilaAnalisis["categoria_riesgo"], { barra: string; texto: string; fondo: string }> = {
  bajo: { barra: "bg-emerald-500", texto: "text-emerald-800", fondo: "bg-emerald-50" },
  medio: { barra: "bg-amber-400", texto: "text-amber-800", fondo: "bg-amber-50" },
  alto: { barra: "bg-orange-500", texto: "text-orange-800", fondo: "bg-orange-50" },
  "muy alto": { barra: "bg-red-600", texto: "text-red-800", fondo: "bg-red-50" },
};

const n = (x: number | null | undefined, d = 0) => (x == null ? "—" : Number(x).toLocaleString("es-AR", { maximumFractionDigits: d }));

// Resultado del análisis de terreno + clima (+ satélite si hay Copernicus) de un lote
export function AnalisisLote({ a }: { a: FilaAnalisis }) {
  const c = COLOR[a.categoria_riesgo];
  const t = a.terreno;
  const cl = a.clima;
  return (
    <div className={`mt-3 rounded-lg ${c.fondo} p-3`}>
      <div className="flex items-center justify-between gap-2">
        <p className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${c.texto}`}><Satellite className="h-4 w-4" aria-hidden /> Riesgo de inundación</p>
        <p className={`text-sm font-semibold ${c.texto}`}>
          {a.riesgo_inundacion}/100 · {a.categoria_riesgo.toUpperCase()}
        </p>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/70">
        <div className={`h-full rounded-full ${c.barra}`} style={{ width: `${a.riesgo_inundacion}%` }} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-stone-700">
        <span>Lluvia 90 días</span>
        <span className="text-right font-medium">
          {n(cl.lluvia90d)} mm <span className="text-stone-500">(normal {n(cl.lluvia90dNormal)}, {cl.anomalia90d >= 1 ? "+" : ""}{Math.round((cl.anomalia90d - 1) * 100)}%)</span>
        </span>
        <span>Próximos 90 días</span>
        <span className="text-right font-medium">{n(cl.lluvia90dEstacional)} mm <span className="text-stone-500">({cl.probLluviaSobreNormal}% prob. sobre normal)</span></span>
        <span>Suelo</span>
        <span className="text-right font-medium">{Math.round(cl.saturacion * 100)}% saturado</span>
        <span>Pendiente / altura s/ drenaje</span>
        <span className="text-right font-medium">{n(t.pendienteMedia, 2)}% · {n(t.hand, 1)} m</span>
        <span>Agua que le llega de afuera</span>
        <span className="text-right font-medium">{n(t.cuencaAporteHa)} ha{t.esBajoSinSalida ? " · bajo sin salida" : ""}</span>
        {cl.enso && (
          <>
            <span>ENSO</span>
            <span className="text-right font-medium">{cl.enso.fase}{cl.enso.intensidad ? ` ${cl.enso.intensidad}` : ""} (ONI {cl.enso.oni})</span>
          </>
        )}
        {a.cultivo_detectado && (
          <>
            <span>Cultivo detectado</span>
            <span
              className={`text-right font-medium ${a.coincide_declarado === false ? "text-red-700" : ""}`}
              title={CULTIVO[a.cultivo_detectado as Clase]?.explicacion}
            >
              {nombreCultivo(a.cultivo_detectado)}{a.coincide_declarado === false ? " ≠ declarado" : a.coincide_declarado ? <Check className="ml-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : null}
            </span>
          </>
        )}
        {a.ndvi_actual != null && (
          <>
            <span>NDVI actual</span>
            <span className="text-right font-medium">{n(a.ndvi_actual, 2)}</span>
          </>
        )}
      </div>

      {a.factores.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-stone-600">
          {a.factores.slice(0, 3).map((f) => (
            <li key={f.texto}>• {f.texto}</li>
          ))}
        </ul>
      )}
      {a.alertas.filter((x) => !x.texto.startsWith("Riesgo de inundación")).map((x) => (
        <p key={x.texto} className={`mt-1 text-xs font-medium ${x.nivel === "alta" ? "text-red-700" : "text-amber-800"}`}>
          {x.nivel === "alta" ? <OctagonX className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> : <AlertTriangle className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />}{x.texto}
        </p>
      ))}
      <p className="mt-2 text-[10px] text-stone-400">
        Modelo {a.version_modelo} · {new Date(a.created_at).toLocaleString("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
        {!a.cultivo_detectado && " · sin Sentinel (falta cuenta Copernicus): terreno + clima"}
      </p>
    </div>
  );
}
