export type Rol = "emprendedor" | "banco" | "superadmin";
export type EstadoVerificacion = "declarado" | "con_comprobante" | "verificado" | "rechazado";
export type EstadoSolicitud = "pendiente" | "en_revision" | "info_requerida" | "aprobada" | "rechazada";
export type Categoria = "A" | "B" | "C" | "D";

export type Pilar = { puntos: number; max: number };
export type Desglose = Record<
  "capacidad_financiera" | "proyecto" | "experiencia" | "riesgo" | "cumplimiento" | "transparencia",
  Pilar
>;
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
