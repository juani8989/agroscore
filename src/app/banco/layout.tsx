import { AppHeader } from "@/components/AppHeader";

export default function BancoLayout({ children }: LayoutProps<"/banco">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader
        inicio="/banco"
        etiqueta="Panel inversor"
        tono="azul"
        tabs={[
          { href: "/banco/radar", label: "Radar" },
          { href: "/banco", label: "Ranking", exacto: true },
          { href: "/banco/historial", label: "Historial" },
          { href: "/banco/cartera", label: "Cartera" },
          { href: "/banco/perfil", label: "Mi perfil" },
        ]}
      />
      <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</div>
    </div>
  );
}
