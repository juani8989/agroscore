export type Rol = "emprendedor" | "banco" | "superadmin";
export type EstadoVerificacion = "declarado" | "con_comprobante" | "verificado" | "rechazado";
export type EstadoSolicitud = "pendiente" | "en_revision" | "info_requerida" | "aprobada" | "rechazada";
export type Categoria = "A" | "B" | "C" | "D";

export type Pilar = { puntos: number; max: number };
export type Desglose = Record<
  "capacidad_financiera" | "proyecto" | "experiencia" | "riesgo" | "cumplimiento" | "transparencia",
  Pilar
> & { lotes?: Pilar }; // "lotes" no viene en proyectos sin tierra
export type Tenencia = "propio" | "arrendado" | "aparceria" | "comodato" | "otro";
export type RiesgoHidrico = "bajo" | "medio" | "alto";
export type Lote = {
  id: string;
  proyecto_id: string;
  nombre: string;
  hectareas: number;
  tenencia: Tenencia;
  contrato_hasta: string | null;
  uso_actual: string | null;
  provincia: string | null;
  localidad: string | null;
  lat: number | null;
  lng: number | null;
  poligono: { type: "Polygon"; coordinates: [number, number][][] } | null;
  indice_productivo: number | null;
  riesgo_hidrico: RiesgoHidrico | null;
  estado_verificacion: EstadoVerificacion;
};
export type Recomendacion = { texto: string; puntos: number };

export type FilaRanking = {
  solicitud_id: string;
  emprendedor_id: string;
  emprendedor: string;
  provincia: string | null;
  proyecto: string;
  actividad: string;
  hectareas: number | null;
  monto: number;
  plazo_meses: number;
  estado: EstadoSolicitud;
  score: number | null;
  categoria: Categoria | null;
  desglose: Desglose | null;
  created_at: string;
};

export type Actividad = {
  id: number;
  created_at: string;
  actor_id: string | null;
  actor_nombre: string | null;
  accion: string;
  solicitud_id: string | null;
  detalle: Record<string, unknown>;
};
