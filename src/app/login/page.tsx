import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12">
      <Logo />
      <Suspense fallback={<div className="h-96 w-full max-w-md rounded-2xl bg-white" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
