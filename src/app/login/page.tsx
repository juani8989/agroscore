import Link from "next/link";
import { Logo } from "@/components/Logo";

// Elegí por dónde entrar: cada tipo de usuario tiene su propio acceso
export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12">
      <Logo />
      <h1 className="text-2xl font-semibold text-stone-900">¿Cómo querés ingresar?</h1>
      <div className="grid w-full max-w-2xl gap-4 md:grid-cols-2">
        <Link href="/login/inversor" className="rounded-2xl border-2 border-sky-200 bg-white p-6 hover:border-sky-500">
          <p className="text-3xl">🏦</p>
          <p className="mt-2 text-lg font-semibold text-sky-900">Inversor o banco</p>
          <p className="text-sm text-stone-500">Ranking, fichas verificables, historial y cartera.</p>
        </Link>
        <Link href="/login/emprendedor" className="rounded-2xl border-2 border-campo-100 bg-white p-6 hover:border-campo-500">
          <p className="text-3xl">🌱</p>
          <p className="mt-2 text-lg font-semibold text-campo-900">Emprendedor / productor</p>
          <p className="text-sm text-stone-500">Cargá tu proyecto y tus fondos, y mirá tu score.</p>
        </Link>
      </div>
      <Link href="/superadmin" className="text-sm text-stone-400 hover:text-violet-700">🛡️ Acceso del equipo</Link>
    </main>
  );
}
