import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Satellite } from "lucide-react";
import { BotonVolver } from "@/components/BotonVolver";

export default function AnalisisLayout({ children }: LayoutProps<"/analisis">) {
  return (
    <div className="flex flex-1 flex-col bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Logo href="/" />
            <Link href="/analisis" className="inline-flex items-center gap-1.5 rounded-md bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800">
              <Satellite className="h-4 w-4 text-sky-700" aria-hidden />
              Análisis satelital
            </Link>
          </div>
          <div className="flex items-center gap-4">
            <span className="hidden text-xs text-stone-500 lg:block">Datos de demo · Sentinel-1/2, Copernicus DEM, ERA5, ECMWF, NOAA</span>
            <BotonVolver />
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</div>
    </div>
  );
}
