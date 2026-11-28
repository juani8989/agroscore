"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavTabs({ tabs }: { tabs: { href: string; label: string; exacto?: boolean }[] }) {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {tabs.map((t) => {
        const activo = t.exacto ? path === t.href : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${
              activo ? "bg-campo-50 text-campo-700" : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
