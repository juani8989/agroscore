import Link from "next/link";
import { Logo } from "@/components/Logo";

// Placeholder: el panel del emprendedor lo arma otro integrante del equipo.
export default function EmprendedorPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
      <Logo />
      <h1 className="text-2xl font-semibold text-stone-900">Panel del emprendedor</h1>
      <p className="max-w-md text-stone-600">
        Acá vas a cargar tu proyecto, el origen de tus fondos y tu plan de uso, y ver tu score. En construcción 🚧
      </p>
      <Link href="/" className="text-campo-700 underline">Volver al inicio</Link>
    </main>
  );
}
