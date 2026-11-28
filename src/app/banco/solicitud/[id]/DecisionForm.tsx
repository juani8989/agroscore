"use client";

import { useActionState, useState } from "react";
import { decidir, type EstadoDecision } from "../../actions";

export function DecisionForm({ solicitudId, plazo }: { solicitudId: string; plazo: number }) {
  const [estado, action, pendiente] = useActionState<EstadoDecision, FormData>(decidir, null);
  const [resultado, setResultado] = useState("aprobada");
  const input =
    "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-campo-500";

  const opciones = [
    { v: "aprobada", t: "Aprobar", c: "border-emerald-500 bg-emerald-50 text-emerald-800" },
    { v: "info_requerida", t: "Pedir info", c: "border-amber-500 bg-amber-50 text-amber-800" },
    { v: "rechazada", t: "Rechazar", c: "border-red-500 bg-red-50 text-red-800" },
  ];

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="solicitud_id" value={solicitudId} />
      <input type="hidden" name="resultado" value={resultado} />
      <div className="grid grid-cols-3 gap-2">
        {opciones.map((o) => (
          <button
            type="button"
            key={o.v}
            onClick={() => setResultado(o.v)}
            className={`rounded-lg border px-2 py-2 text-sm font-medium ${
              resultado === o.v ? o.c : "border-stone-300 text-stone-600"
            }`}
          >
            {o.t}
          </button>
        ))}
      </div>
      {resultado === "aprobada" && (
        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">
            <span className="mb-1 block text-stone-600">Tasa anual (%)</span>
            <input name="tasa_anual" type="number" step="0.1" defaultValue={38} className={input} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-stone-600">Plazo (meses)</span>
            <input name="plazo_meses" type="number" defaultValue={plazo} className={input} />
          </label>
        </div>
      )}
      <textarea
        name="comentario"
        rows={3}
        placeholder={resultado === "info_requerida" ? "¿Qué información le falta?" : "Comentario para el emprendedor / productor"}
        className={input}
      />
      <button
        disabled={pendiente}
        className="w-full rounded-lg bg-campo-600 py-2.5 font-medium text-white hover:bg-campo-700 disabled:opacity-60"
      >
        {pendiente ? "Guardando…" : "Registrar decisión"}
      </button>
      {estado && (
        <p className={`text-sm ${estado.ok ? "text-campo-700" : "text-red-700"}`}>{estado.mensaje}</p>
      )}
    </form>
  );
}
