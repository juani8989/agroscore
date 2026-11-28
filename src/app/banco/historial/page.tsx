import { Suspense } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireBanco } from "@/lib/auth";
import { ACCIONES } from "@/lib/format";
import { Check, MailQuestion } from "lucide-react";
import { SELECT_ACTIVIDAD, Timeline, aItems } from "@/components/Timeline";

export default function HistorialPage({ searchParams }: PageProps<"/banco/historial">) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-stone-900">Historial</h1>
        <p className="text-stone-500">Todo lo que pasó: aprobaciones, rechazos, pedidos de información y verificaciones.</p>
      </div>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-stone-200/60" />}>
        <Historial searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Historial({ searchParams }: { searchParams: Promise<{ accion?: string; mias?: string }> }) {
  const perfil = await requireBanco();
  const f = await searchParams;
  const supabase = await createClient();

  const { data: todas } = await supabase
    .from("actividad")
    .select(SELECT_ACTIVIDAD)
    .order("created_at", { ascending: false })
    .limit(300);
  const items = aItems(todas);
  const visibles = items.filter(
    (i) => (!f.accion || i.accion === f.accion) && (!f.mias || i.actor_nombre?.startsWith(perfil.nombre ?? "~")),
  );

  const cuenta = (acc: string) => items.filter((i) => i.accion === acc).length;
  const filtros = [
    { k: "", label: "Todo", n: items.length },
    { k: "decision_aprobada", label: "Aprobadas", n: cuenta("decision_aprobada") },
    { k: "decision_rechazada", label: "Rechazadas", n: cuenta("decision_rechazada") },
    { k: "decision_info_requerida", label: "Pedidos de info", n: cuenta("decision_info_requerida") },
    { k: "verificacion", label: "Verificaciones", n: cuenta("verificacion") },
    { k: "solicitud_creada", label: "Solicitudes nuevas", n: cuenta("solicitud_creada") },
  ];

  // Pedidos de info pendientes: el último estado de la solicitud sigue siendo info_requerida
  const { data: pendientes } = await supabase
    .from("ranking")
    .select("solicitud_id, emprendedor, proyecto, monto")
    .eq("estado", "info_requerida");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {filtros.map((x) => {
            const activo = (f.accion ?? "") === x.k;
            const qs = new URLSearchParams({ ...(x.k ? { accion: x.k } : {}), ...(f.mias ? { mias: "1" } : {}) });
            return (
              <Link
                key={x.k}
                href={`/banco/historial${qs.size ? `?${qs}` : ""}`}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  activo ? "border-campo-500 bg-campo-50 text-campo-700" : "border-stone-300 bg-white text-stone-600"
                }`}
              >
                {x.k ? (() => { const I = ACCIONES[x.k].icono; return <I className={`mr-1 inline h-4 w-4 align-[-3px] ${ACCIONES[x.k].color}`} aria-hidden />; })() : null}
                {x.label} <span className="text-stone-400">{x.n}</span>
              </Link>
            );
          })}
          <Link
            href={`/banco/historial?${new URLSearchParams({ ...(f.accion ? { accion: f.accion } : {}), ...(f.mias ? {} : { mias: "1" }) })}`}
            className={`ml-auto rounded-full border px-3 py-1.5 text-sm ${f.mias ? "border-sky-500 bg-sky-50 text-sky-800" : "border-stone-300 bg-white text-stone-600"}`}
          >
            {f.mias ? <><Check className="mr-1 inline h-4 w-4 align-[-3px]" aria-hidden />Sólo mis acciones</> : "Sólo mis acciones"}
          </Link>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-6">
          <Timeline items={visibles} />
        </div>
      </div>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <h2 className="flex items-center gap-2 font-semibold text-amber-900"><MailQuestion className="h-5 w-5" aria-hidden /> Esperando información</h2>
          <p className="text-xs text-amber-800">Solicitudes a las que se les pidió info y todavía no respondieron.</p>
          <ul className="mt-3 space-y-2 text-sm">
            {(pendientes ?? []).map((p) => (
              <li key={p.solicitud_id}>
                <Link href={`/banco/solicitud/${p.solicitud_id}`} className="font-medium text-amber-950 hover:underline">
                  {p.emprendedor}
                </Link>
                <p className="text-xs text-amber-800">{p.proyecto}</p>
              </li>
            ))}
            {(pendientes ?? []).length === 0 && <li className="text-amber-800">Ninguna por ahora</li>}
          </ul>
        </div>
      </aside>
    </div>
  );
}
