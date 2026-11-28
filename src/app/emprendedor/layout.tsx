import { AppHeader } from "@/components/AppHeader";

export default function EmprendedorLayout({ children }: LayoutProps<"/emprendedor">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader
        inicio="/emprendedor"
        etiqueta="Emprendedor / productor"
        tabs={[
          { href: "/emprendedor", label: "Mi score", exacto: true },
          { href: "/emprendedor/cargar", label: "Cargar mis datos" },
        ]}
      />
      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">{children}</div>
    </div>
  );
}
