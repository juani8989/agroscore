import Link from "next/link";
import { SuperadminLogin } from "./SuperadminLogin";

export default function SuperadminPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 bg-stone-950 px-4 py-12">
      <SuperadminLogin />
      <Link href="/" className="text-sm text-stone-500 hover:text-stone-300">← Volver al inicio</Link>
    </main>
  );
}
