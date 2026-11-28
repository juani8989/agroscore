import { Logo } from "@/components/Logo";
import { LoginForm } from "../LoginForm";

export default function LoginEmprendedorPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 bg-gradient-to-b from-campo-50 to-background px-4 py-12">
      <Logo />
      <LoginForm tipo="emprendedor" />
    </main>
  );
}
