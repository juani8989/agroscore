"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

/** Vuelve a la página anterior de AgroScore; si se entró directo, va a `fallback`. */
export function BotonVolver({ fallback = "/" }: { fallback?: string }) {
  const router = useRouter();
  const volver = () => {
    // En el detalle de un lote, sin historial, vuelve a la lista de análisis
    const destino = location.pathname.split("/").filter(Boolean).length > 1 ? "/analisis" : fallback;
    let mismoSitio = false;
    try {
      mismoSitio = !!document.referrer && new URL(document.referrer).origin === location.origin;
    } catch {}
    if (mismoSitio && history.length > 1) router.back();
    else router.push(destino);
  };
  return (
    <button
      type="button"
      onClick={volver}
      className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:border-stone-300 hover:bg-stone-50"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden /> Volver
    </button>
  );
}
