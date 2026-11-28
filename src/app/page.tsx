import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, FileCheck2, Landmark, Leaf, Satellite, ShieldCheck, Sprout } from "lucide-react";
import { Logo } from "@/components/Logo";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <Link href="/login" className="text-sm font-medium text-stone-600 hover:text-stone-900">
          Ingresar
        </Link>
      </header>

      <section className="mx-auto grid min-h-[calc(100svh-84px)] w-full max-w-6xl flex-1 items-center gap-12 px-6 py-10 md:grid-cols-[1.05fr_1fr]">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-campo-50 px-3 py-1 text-sm font-medium text-campo-700">
            <Satellite className="h-4 w-4" aria-hidden /> Scoring + satélite para el agro
          </p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-stone-900 md:text-6xl">
            Un score que se puede <span className="text-campo-600">constatar</span>.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-stone-600">
            Los bancos e inversores ven a cada productor con datos duros: su historia, el origen comprobado de sus fondos y lo
            que el satélite ve en su campo.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login/inversor"
              className="inline-flex items-center gap-2 rounded-lg bg-sky-700 px-5 py-3 font-medium text-white shadow-sm hover:bg-sky-800"
            >
              <Landmark className="h-5 w-5" aria-hidden /> Soy banco / inversor
            </Link>
            <Link
              href="/login/emprendedor"
              className="inline-flex items-center gap-2 rounded-lg bg-campo-600 px-5 py-3 font-medium text-white shadow-sm hover:bg-campo-700"
            >
              <Sprout className="h-5 w-5" aria-hidden /> Soy emprendedor / productor
            </Link>
          </div>
          <ul className="mt-8 grid max-w-xl gap-2 text-sm text-stone-600 sm:grid-cols-3">
            <li className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-campo-600" aria-hidden /> Fondos con comprobante</li>
            <li className="flex items-center gap-2"><Satellite className="h-4 w-4 text-campo-600" aria-hidden /> Lote visto por satélite</li>
            <li className="flex items-center gap-2"><Leaf className="h-4 w-4 text-campo-600" aria-hidden /> Huella de carbono</li>
          </ul>
        </div>

        {/* Vista previa del producto: lo primero que se ve es el score y el satélite */}
        <div className="relative">
          <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-xl shadow-stone-900/5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-stone-400">Ficha del productor</p>
                <p className="mt-1 text-lg font-semibold text-stone-900">La Esperanza · Marcos Juárez</p>
                <p className="text-sm text-stone-500">Soja y maíz · 250 ha</p>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-right text-4xl font-semibold tabular-nums text-stone-900">
                  913<span className="text-base text-stone-400">/1000</span>
                </p>
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-600 text-2xl font-bold text-white">A</span>
              </div>
            </div>

            <div className="relative mt-4 overflow-hidden rounded-2xl">
              <Image
                src="/analisis/la-esperanza/area_color_real.png"
                alt="Imagen satelital Sentinel-2 del área del lote"
                width={768}
                height={768}
                priority
                className="h-56 w-full object-cover"
              />
              <span className="absolute left-[42%] top-[38%] h-[24%] w-[22%] rounded-sm border-[3px] border-amber-400 bg-amber-400/15" />
              <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-stone-800 shadow">
                <Satellite className="h-3.5 w-3.5 text-sky-700" aria-hidden /> Sentinel-2 · imagen real
              </span>
              <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white shadow">
                <Check className="h-3.5 w-3.5" aria-hidden /> Declaró soja · el satélite ve soja
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {[
                ["Capacidad financiera", 92, "bg-emerald-500"],
                ["Transparencia de fondos", 85, "bg-emerald-500"],
                ["Riesgo clima / zona", 62, "bg-lime-500"],
              ].map(([t, v, c]) => (
                <div key={t as string}>
                  <div className="flex justify-between text-xs">
                    <span className="text-stone-600">{t}</span>
                    <span className="tabular-nums text-stone-900">{v}%</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-100">
                    <div className={`h-full rounded-full ${c}`} style={{ width: `${v}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="absolute -bottom-9 -left-5 hidden items-center gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm shadow-lg md:flex">
            <FileCheck2 className="h-5 w-5 text-emerald-600" aria-hidden />
            <span className="font-medium text-stone-800">$ 40 M de fondos propios verificados</span>
          </div>
        </div>
      </section>

      <footer className="mx-auto mt-16 flex w-full max-w-6xl items-center justify-between border-t border-stone-200 px-6 py-6 text-xs text-stone-400">
        <span>AgroScore · Aleph Hackathon 2026 · Datos de demo</span>
        <span className="flex items-center gap-4">
          <Link href="/analisis" className="inline-flex items-center gap-1 hover:text-stone-700">
            Análisis satelital <ArrowRight className="h-3 w-3" aria-hidden />
          </Link>
          <Link href="/superadmin" className="inline-flex items-center gap-1 hover:text-violet-700"><ShieldCheck className="h-3 w-3" aria-hidden /> Superadmin</Link>
        </span>
      </footer>
    </main>
  );
}
