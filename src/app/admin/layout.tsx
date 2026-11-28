import { AppHeader } from "@/components/AppHeader";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <AppHeader
        inicio="/admin"
        etiqueta="Superadmin"
        tono="violeta"
        tabs={[
          { href: "/admin", label: "Resumen", exacto: true },
          { href: "/admin/usuarios", label: "Usuarios" },
          { href: "/admin/emprendedores", label: "Emprendedores / productores" },
          { href: "/admin/permisos", label: "Permisos" },
        ]}
      />
      <div className="mx-auto w-full max-w-7xl flex-1 px-6 py-8">{children}</div>
    </div>
  );
}
