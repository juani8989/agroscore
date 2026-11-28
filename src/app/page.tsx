import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <div className="flex items-center gap-2">
          <Link
            href="/superadmin"
            className="rounded-lg border border-violet-300 px-3 py-2 text-sm font-medium text-violet-700 hover:bg-violet-50"
          >
            🛡️ Superadmin
          </Link>
          <Link
            href="/login"
            className="rounded-lg bg-campo-600 px-4 py-2 text-sm font-medium text-white hover:bg-campo-700"
          >
            Ingresar
          </Link>
        </div>
      </header>

      <section className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-12 md:grid-cols-2">
        <div>
          <p className="mb-3 text-sm font-medium uppercase tracking-wider text-campo-600">
            Financiamiento para el agro
          </p>
          <h1 className="text-4xl font-semibold leading-tight text-stone-900 md:text-5xl">
            Un score que se puede <span className="text-campo-600">constatar</span>.
          </h1>
          <p className="mt-5 text-lg text-stone-600">
            El emprendedor muestra de dónde viene, dónde está y qué propone. El banco ve el ranking
            y verifica cada peso: origen de los fondos, plan de uso y rendición por hitos.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login?rol=banco"
              className="rounded-lg bg-campo-600 px-5 py-3 font-medium text-white hover:bg-campo-700"
            >
              Soy banco / inversor
            </Link>
            <Link
              href="/login?rol=emprendedor"
              className="rounded-lg border border-stone-300 bg-white px-5 py-3 font-medium text-stone-800 hover:border-campo-500"
            >
              Soy emprendedor
            </Link>
          </div>
        </div>

        <div className="grid gap-4">
          {[
            ["⏪ Para atrás", "Trayectoria, campañas anteriores y origen de los fondos con comprobante."],
            ["▶️ Presente", "Capacidad financiera, riego, seguro y situación del proyecto."],
            ["⏩ Para adelante", "Plan de uso de fondos por hitos y proyección de ingresos."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
              <p className="font-semibold text-stone-900">{t}</p>
              <p className="mt-1 text-stone-600">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
