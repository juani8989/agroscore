// Gráficos SVG livianos (sin librerías) para los tableros de análisis satelital.
// Reglas: un eje por gráfico, marcas finas, grilla recesiva, tooltip nativo (<title>) en cada punto/barra.

export const COLOR = {
  serie: "#2a78d6", // azul: serie principal
  serie2: "#eb6834", // naranja: segunda identidad
  normal: "#a8a7a1", // gris: referencia / normal climática
  grilla: "#e7e5e4",
  texto: "#57534e",
  textoSuave: "#a8a29e",
};

// Estados (fijos): siempre acompañados de ícono + texto
export const ESTADO = {
  bajo: { color: "#0ca30c", fondo: "bg-emerald-50", texto: "text-emerald-800", icono: "●", label: "Bajo" },
  medio: { color: "#fab219", fondo: "bg-amber-50", texto: "text-amber-900", icono: "▲", label: "Medio" },
  alto: { color: "#ec835a", fondo: "bg-orange-50", texto: "text-orange-900", icono: "◆", label: "Alto" },
  "muy alto": { color: "#d03b3b", fondo: "bg-red-50", texto: "text-red-800", icono: "■", label: "Muy alto" },
} as const;
export type NivelEstado = keyof typeof ESTADO;

const fmtFecha = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "2-digit" });
const mesCorto = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { month: "short" }).replace(".", "");

type Banda = { desde: number; hasta: number; label: string; color: string };

/** Línea temporal de un índice (un solo eje). Bandas horizontales de lectura opcionales. */
export function SerieLinea({
  puntos,
  min,
  max,
  unidad = "",
  bandas = [],
  color = COLOR.serie,
  alto = 200,
  titulo,
  destacar = [],
}: {
  puntos: { fecha: string; valor: number }[];
  min: number;
  max: number;
  unidad?: string;
  bandas?: Banda[];
  color?: string;
  alto?: number;
  titulo: string;
  destacar?: { fecha: string; label: string }[];
}) {
  const W = 640, H = alto, ml = 40, mr = 12, mt = 10, mb = 26;
  if (puntos.length === 0) return <p className="text-sm text-stone-500">Sin datos.</p>;
  const t0 = new Date(puntos[0].fecha).getTime();
  const t1 = new Date(puntos[puntos.length - 1].fecha).getTime();
  const x = (f: string) => ml + ((new Date(f).getTime() - t0) / Math.max(t1 - t0, 1)) * (W - ml - mr);
  const y = (v: number) => mt + (1 - (v - min) / (max - min)) * (H - mt - mb);
  const ticksY = [min, min + (max - min) / 2, max];
  // Un tick por mes (el día 1)
  const meses: string[] = [];
  const d = new Date(puntos[0].fecha);
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  while (d.getTime() <= t1) {
    meses.push(d.toISOString().slice(0, 10));
    d.setMonth(d.getMonth() + 1);
  }
  const ruta = puntos.map((p, i) => `${i ? "L" : "M"}${x(p.fecha).toFixed(1)},${y(p.valor).toFixed(1)}`).join(" ");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={titulo}>
      {bandas.map((b) => (
        <g key={b.label}>
          <rect x={ml} width={W - ml - mr} y={y(Math.min(b.hasta, max))} height={y(Math.max(b.desde, min)) - y(Math.min(b.hasta, max))} fill={b.color} opacity={0.08} />
          <text x={W - mr - 4} y={y(Math.min(b.hasta, max)) + 11} textAnchor="end" fontSize="10" fill={COLOR.textoSuave}>
            {b.label}
          </text>
        </g>
      ))}
      {ticksY.map((v) => (
        <g key={v}>
          <line x1={ml} x2={W - mr} y1={y(v)} y2={y(v)} stroke={COLOR.grilla} />
          <text x={ml - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill={COLOR.texto}>
            {v.toFixed(1)}
            {unidad}
          </text>
        </g>
      ))}
      {meses.map((m, i) => (
        <text key={m} x={x(m)} y={H - 8} textAnchor="middle" fontSize="10" fill={COLOR.texto}>
          {i % (meses.length > 8 ? 2 : 1) === 0 ? mesCorto(m) : ""}
        </text>
      ))}
      <path d={ruta} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
      {destacar.map((dd) => {
        const p = puntos.find((pp) => pp.fecha === dd.fecha);
        if (!p) return null;
        return (
          <g key={dd.fecha}>
            <line x1={x(p.fecha)} x2={x(p.fecha)} y1={y(p.valor) - 6} y2={mt} stroke={COLOR.textoSuave} strokeDasharray="2 3" />
            <text x={x(p.fecha)} y={mt + 8} textAnchor="middle" fontSize="10" fontWeight="600" fill={COLOR.texto}>
              {dd.label}
            </text>
          </g>
        );
      })}
      {puntos.map((p) => (
        <g key={p.fecha}>
          <circle cx={x(p.fecha)} cy={y(p.valor)} r={10} fill="transparent">
            <title>{`${fmtFecha(p.fecha)}: ${p.valor.toFixed(2)}${unidad}`}</title>
          </circle>
          <circle cx={x(p.fecha)} cy={y(p.valor)} r={3} fill={color} stroke="white" strokeWidth={1.5} pointerEvents="none" />
        </g>
      ))}
    </svg>
  );
}

/** Barras verticales en el tiempo (p. ej. % del lote con agua por pasada de radar). */
export function BarrasTiempo({ puntos, max, unidad, titulo, umbral }: { puntos: { fecha: string; valor: number }[]; max: number; unidad: string; titulo: string; umbral?: { valor: number; label: string } }) {
  const W = 640, H = 150, ml = 40, mr = 12, mt = 10, mb = 26;
  if (!puntos.length) return <p className="text-sm text-stone-500">Sin datos.</p>;
  const ancho = (W - ml - mr) / puntos.length;
  const y = (v: number) => mt + (1 - Math.min(v, max) / max) * (H - mt - mb);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={titulo}>
      {[0, max / 2, max].map((v) => (
        <g key={v}>
          <line x1={ml} x2={W - mr} y1={y(v)} y2={y(v)} stroke={COLOR.grilla} />
          <text x={ml - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill={COLOR.texto}>
            {v}
            {unidad}
          </text>
        </g>
      ))}
      {umbral && (
        <g>
          <line x1={ml} x2={W - mr} y1={y(umbral.valor)} y2={y(umbral.valor)} stroke={COLOR.texto} strokeDasharray="4 3" />
          <text x={W - mr} y={y(umbral.valor) - 4} textAnchor="end" fontSize="10" fill={COLOR.texto}>
            {umbral.label}
          </text>
        </g>
      )}
      {puntos.map((p, i) => {
        const h = Math.max(y(0) - y(p.valor), p.valor > 0 ? 1.5 : 0);
        return (
          <g key={p.fecha}>
            <rect x={ml + i * ancho} y={mt} width={ancho} height={H - mt - mb} fill="transparent">
              <title>{`${fmtFecha(p.fecha)}: ${p.valor.toFixed(1)}${unidad}`}</title>
            </rect>
            <rect x={ml + i * ancho + 1} y={y(0) - h} width={Math.max(ancho - 2, 1)} height={h} rx={Math.min(2, h / 2)} fill={COLOR.serie} pointerEvents="none" />
            {i % Math.ceil(puntos.length / 8) === 0 && (
              <text x={ml + i * ancho + ancho / 2} y={H - 8} textAnchor="middle" fontSize="10" fill={COLOR.texto}>
                {mesCorto(p.fecha)} {p.fecha.slice(2, 4)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Comparación real vs normal (dos barras horizontales sobre un mismo eje). */
export function Comparacion({ filas, unidad }: { filas: { label: string; valor: number; normal: number }[]; unidad: string }) {
  const max = Math.max(...filas.flatMap((f) => [f.valor, f.normal])) * 1.1 || 1;
  return (
    <div className="space-y-4">
      {filas.map((f) => {
        const dif = f.normal ? Math.round((f.valor / f.normal - 1) * 100) : 0;
        return (
          <div key={f.label}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-stone-700">{f.label}</span>
              <span className="font-medium tabular-nums text-stone-900">
                {f.valor} {unidad}{" "}
                <span className={dif > 15 ? "text-orange-800" : dif < -15 ? "text-sky-800" : "text-stone-500"}>
                  ({dif > 0 ? "+" : ""}
                  {dif}% vs normal)
                </span>
              </span>
            </div>
            <div className="mt-1.5 space-y-1">
              <div className="h-3 rounded-r" style={{ width: `${(f.valor / max) * 100}%`, background: COLOR.serie }} title={`${f.label}: ${f.valor} ${unidad}`} />
              <div className="h-3 rounded-r" style={{ width: `${(f.normal / max) * 100}%`, background: COLOR.normal }} title={`Normal 2016-2025: ${f.normal} ${unidad}`} />
            </div>
          </div>
        );
      })}
      <Leyenda items={[{ color: COLOR.serie, label: "Este año / pronóstico" }, { color: COLOR.normal, label: "Normal 2016-2025" }]} />
    </div>
  );
}

export function Leyenda({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-stone-600">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/** Medidor horizontal 0-100 con zonas de estado. */
export function Medidor({ valor, cortes = [25, 50, 70], etiqueta }: { valor: number; cortes?: number[]; etiqueta?: string }) {
  const zonas: NivelEstado[] = ["bajo", "medio", "alto", "muy alto"];
  const lim = [0, ...cortes, 100];
  return (
    <div>
      <div className="relative h-3 overflow-hidden rounded-full">
        <div className="flex h-full">
          {zonas.map((z, i) => (
            <div key={z} style={{ width: `${lim[i + 1] - lim[i]}%`, background: ESTADO[z].color, opacity: 0.35 }} />
          ))}
        </div>
      </div>
      <div className="relative h-4">
        <div className="absolute -top-4 h-5 w-1 -translate-x-1/2 rounded bg-stone-900" style={{ left: `${Math.min(100, Math.max(0, valor))}%` }} title={etiqueta ?? `${valor}`} />
      </div>
      <div className="flex justify-between text-[10px] text-stone-500">
        <span>0</span>
        {cortes.map((c) => (
          <span key={c}>{c}</span>
        ))}
        <span>100</span>
      </div>
    </div>
  );
}

/** Barra de un componente 0-100. */
export function BarraComponente({ label, valor, detalle }: { label: string; valor: number | null; detalle: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span className="text-stone-700">{label}</span>
        <span className="font-mono tabular-nums text-stone-900">{valor == null ? "—" : `${valor}/100`}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
        {valor != null && <div className="h-full rounded-full" style={{ width: `${valor}%`, background: COLOR.serie }} />}
      </div>
      <p className="mt-1 text-xs text-stone-500">{detalle}</p>
    </div>
  );
}

/**
 * Mapa de la grilla del DEM: color secuencial de un solo tono (más oscuro = más bajo / más expuesto al agua).
 * El lote se marca con borde.
 */
export function MapaGrilla({ n, valores, lote, invertir = false, unidad, titulo }: { n: number; valores: number[]; lote: number[]; invertir?: boolean; unidad: string; titulo: string }) {
  const S = 300, c = S / n;
  const min = Math.min(...valores), max = Math.max(...valores);
  const enLote = new Set(lote);
  // Rampa azul (secuencial) de la paleta de referencia
  const rampa = ["#cde2fb", "#b7d3f6", "#9ec5f4", "#86b6ef", "#6da7ec", "#5598e7", "#3987e5", "#2a78d6", "#256abf", "#1c5cab", "#184f95", "#104281"];
  const color = (v: number) => {
    let t = max > min ? (v - min) / (max - min) : 0.5;
    if (!invertir) t = 1 - t; // por defecto: más bajo = más oscuro
    return rampa[Math.min(rampa.length - 1, Math.floor(t * rampa.length))];
  };
  return (
    <div>
      <svg viewBox={`0 0 ${S} ${S}`} className="h-auto w-full max-w-[300px]" role="img" aria-label={titulo}>
        {valores.map((v, k) => (
          <rect key={k} x={(k % n) * c} y={Math.floor(k / n) * c} width={c + 0.5} height={c + 0.5} fill={color(v)}>
            <title>{`${v}${unidad}${enLote.has(k) ? " (dentro del lote)" : ""}`}</title>
          </rect>
        ))}
        {lote.map((k) => (
          <rect key={`l${k}`} x={(k % n) * c + 1} y={Math.floor(k / n) * c + 1} width={c - 2} height={c - 2} fill="none" stroke="#f59e0b" strokeWidth={2} pointerEvents="none" />
        ))}
        <text x={S - 6} y={14} textAnchor="end" fontSize="11" fontWeight="700" fill="white" stroke="#1c1917" strokeWidth={0.6}>
          N ↑
        </text>
      </svg>
      <div className="mt-2 flex max-w-[300px] items-center gap-2 text-[10px] text-stone-600">
        <span>{invertir ? `${min}${unidad}` : `${max}${unidad}`}</span>
        <div className="h-2 flex-1 rounded" style={{ background: `linear-gradient(90deg, ${rampa[0]}, ${rampa[rampa.length - 1]})` }} />
        <span>{invertir ? `${max}${unidad}` : `${min}${unidad}`}</span>
      </div>
      <p className="mt-1 flex items-center gap-1.5 text-[10px] text-stone-600">
        <span className="inline-block h-2.5 w-2.5 rounded-sm border-2 border-amber-500" /> Celdas del lote
      </p>
    </div>
  );
}
