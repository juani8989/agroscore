import { Logo } from "@/components/Logo";
import { LoginForm } from "../LoginForm";

export default function LoginInversorPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 bg-gradient-to-b from-sky-50 to-background px-4 py-12">
      <Logo />
      <LoginForm tipo="banco" />
    </main>
  );
}
