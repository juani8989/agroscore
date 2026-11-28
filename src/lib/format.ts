import type { Categoria, EstadoSolicitud, EstadoVerificacion, RiesgoHidrico, Tenencia } from "./types";

const ars = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

export const pesos = (n: number | null | undefined) => (n == null ? "—" : ars.format(n));

export const millones = (n: number | null | undefined) =>
  n == null ? "—" : `$${(n / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;

export const ACTIVIDADES: Record<string, string> = {
  agricultura: "Agricultura",
  ganaderia: "Ganadería",
  tambo: "Tambo",
  frutihorticultura: "Frutihorticultura",
  avicultura: "Avicultura",
  apicultura: "Apicultura",
  forestal: "Forestal",
  agtech: "Agtech",
  otra: "Otra",
};

export const FUENTES: Record<string, string> = {
  ahorros: "Ahorros",
  venta_cosecha: "Venta de cosecha",
  venta_hacienda: "Venta de hacienda",
  herencia: "Herencia",
  socio_inversor: "Socio inversor",
  prestamo: "Préstamo",
  subsidio: "Subsidio",
  otro: "Otro",
};

export const PILARES: Record<string, string> = {
  capacidad_financiera: "Capacidad financiera",
  proyecto: "Proyecto productivo",
  experiencia: "Experiencia",
  riesgo: "Riesgo clima / zona",
  cumplimiento: "Cumplimiento",
  transparencia: "Transparencia",
  lotes: "Lotes",
};

export const TENENCIA: Record<Tenencia, string> = {
  propio: "Propio",
  arrendado: "Arrendado",
  aparceria: "Aparcería",
  comodato: "Comodato",
  otro: "Otro",
};

export const RIESGO_HIDRICO: Record<RiesgoHidrico, { label: string; className: string }> = {
  bajo: { label: "Riesgo hídrico bajo", className: "text-emerald-700" },
  medio: { label: "Riesgo hídrico medio", className: "text-amber-700" },
  alto: { label: "Riesgo hídrico alto", className: "text-red-700" },
};

export const ESTADO_SOLICITUD: Record<EstadoSolicitud, { label: string; className: string }> = {
  pendiente: { label: "Pendiente", className: "bg-stone-100 text-stone-700" },
  en_revision: { label: "En revisión", className: "bg-sky-100 text-sky-800" },
  info_requerida: { label: "Info requerida", className: "bg-amber-100 text-amber-800" },
  aprobada: { label: "Aprobada", className: "bg-emerald-100 text-emerald-800" },
  rechazada: { label: "Rechazada", className: "bg-red-100 text-red-800" },
};

export const ESTADO_VERIF: Record<EstadoVerificacion, { label: string; className: string }> = {
  declarado: { label: "Declarado", className: "bg-stone-100 text-stone-600 ring-stone-300" },
  con_comprobante: { label: "Con comprobante", className: "bg-sky-50 text-sky-800 ring-sky-300" },
  verificado: { label: "✓ Verificado", className: "bg-emerald-50 text-emerald-800 ring-emerald-400" },
  rechazado: { label: "✗ Rechazado", className: "bg-red-50 text-red-800 ring-red-300" },
};

export const CATEGORIA: Record<Categoria, { className: string; texto: string }> = {
  A: { className: "bg-emerald-600 text-white", texto: "Riesgo bajo" },
  B: { className: "bg-lime-500 text-white", texto: "Riesgo moderado" },
  C: { className: "bg-amber-500 text-white", texto: "Riesgo medio-alto" },
  D: { className: "bg-red-600 text-white", texto: "Riesgo alto" },
};

export const ACCIONES: Record<string, { label: string; icono: string; className: string }> = {
  solicitud_creada: { label: "Nueva solicitud", icono: "📝", className: "bg-stone-100 text-stone-700" },
  decision_aprobada: { label: "Aprobó", icono: "✅", className: "bg-emerald-100 text-emerald-800" },
  decision_rechazada: { label: "Rechazó", icono: "⛔", className: "bg-red-100 text-red-800" },
  decision_info_requerida: { label: "Pidió info", icono: "📨", className: "bg-amber-100 text-amber-800" },
  verificacion: { label: "Verificación", icono: "🔎", className: "bg-sky-100 text-sky-800" },
  respuesta_info: { label: "Respondió el pedido de info", icono: "💬", className: "bg-violet-100 text-violet-800" },
};

export const ROLES: Record<string, { label: string; className: string }> = {
  superadmin: { label: "Superadmin", className: "bg-violet-100 text-violet-800" },
  banco: { label: "Banco", className: "bg-sky-100 text-sky-800" },
  emprendedor: { label: "Emprendedor / productor", className: "bg-campo-100 text-campo-700" },
};

export const fechaHora = (s: string) =>
  new Date(s).toLocaleString("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
