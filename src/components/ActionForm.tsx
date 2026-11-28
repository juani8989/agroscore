"use client";

import { useActionState } from "react";

type Resultado = { ok: boolean; mensaje: string } | null;

// Formulario genérico para server actions con mensaje de resultado y confirmación opcional
export function ActionForm({
  action,
  children,
  boton,
  confirmar,
  className = "",
  botonClass = "rounded-md bg-campo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-campo-700",
}: {
  action: (p: Resultado, f: FormData) => Promise<Resultado>;
  children?: React.ReactNode;
  boton: string;
  confirmar?: string;
  className?: string;
  botonClass?: string;
}) {
  const [estado, run, pendiente] = useActionState<Resultado, FormData>(action, null);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
      className={className}
    >
      {children}
      <button disabled={pendiente} className={`${botonClass} disabled:opacity-60`}>
        {pendiente ? "…" : boton}
      </button>
      {estado && (
        <span className={`text-xs ${estado.ok ? "text-campo-700" : "text-red-700"}`}>{estado.mensaje}</span>
      )}
    </form>
  );
}
