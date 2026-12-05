"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PESTANAS = [
  { href: "/inventario", nombre: "Productos" },
  { href: "/inventario/movimientos", nombre: "Movimientos" },
  { href: "/inventario/catalogos", nombre: "Catálogos" },
];

export function PestanasInventario() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Secciones de inventario"
      className="mb-4 flex rounded-full border border-line bg-card p-1"
    >
      {PESTANAS.map((p) => {
        const activa = pathname === p.href;
        return (
          <Link
            key={p.href}
            href={p.href}
            aria-current={activa ? "page" : undefined}
            className={`flex h-9 flex-1 items-center justify-center rounded-full text-[13.5px] ${
              activa ? "bg-soot font-medium text-white" : "text-ink"
            }`}
          >
            {p.nombre}
          </Link>
        );
      })}
    </nav>
  );
}
