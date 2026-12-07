"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, House, LogOut, Menu, Plus, X } from "lucide-react";
import { MODULOS, SECCIONES } from "@/modules";
import { authClient } from "@/lib/auth-client";

type Props = {
  nombre: string;
  usuario: string;
  rol: string;
  iniciales: string;
  permitidos: string[];
  puedeCrearCompra: boolean;
  children: React.ReactNode;
};

function fila(activo: boolean) {
  return `flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-[13.5px] transition-colors ${
    activo ? "bg-soot font-medium text-white" : "text-ink hover:bg-canvas"
  }`;
}

function circulo(activo: boolean) {
  return `grid size-[28px] shrink-0 place-items-center rounded-full border ${
    activo ? "border-white/20" : "border-line"
  }`;
}

export function AppShell({
  nombre,
  usuario,
  rol,
  iniciales,
  permitidos,
  puedeCrearCompra,
  children,
}: Props) {
  const [abierto, setAbierto] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const cerrar = () => setAbierto(false);

  // Con el menú móvil abierto: tecla Escape lo cierra y el fondo no se desplaza
  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [abierto]);

  const visibles = MODULOS.filter((m) => permitidos.includes(m.key));
  const actual = MODULOS.find((m) => pathname.startsWith(m.href));
  const titulo =
    pathname === "/" ? "Inicio" : pathname === "/perfil" ? "Mi perfil" : actual?.nombre ?? "";

  async function salir() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  const contenidoMenu = (esDesktop: boolean) => (
    <>
      {/* Tarjeta del usuario: lleva a "Mi perfil" */}
      <Link
        href="/perfil"
        onClick={esDesktop ? undefined : cerrar}
        className="mb-3 mt-1 flex items-center gap-3 rounded-[10px] border border-line bg-canvas p-3 transition-colors hover:border-line-strong"
      >
        <div className="grid size-11 shrink-0 place-items-center rounded-full bg-soot text-sm font-medium text-white">
          {iniciales}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-medium leading-tight text-ink">{nombre}</p>
          <p className="truncate text-[12px] text-warm">@{usuario}</p>
          <span className="mt-1 inline-block rounded-full border border-line bg-card px-2 text-[10.5px] leading-[1.7] text-ink">
            {rol}
          </span>
        </div>
        <ChevronRight size={14} className="shrink-0 text-ash" />
      </Link>

      {/* Secciones */}
      <div className="flex-1 overflow-y-auto pr-0.5">
        <Link
          href="/"
          onClick={esDesktop ? undefined : cerrar}
          className={fila(pathname === "/")}
        >
          <span className={circulo(pathname === "/")}>
            <House size={16} strokeWidth={1.7} />
          </span>
          <span className="flex-1">Inicio</span>
        </Link>

        {SECCIONES.map((seccion) => {
          const items = visibles.filter((m) => m.seccion === seccion);
          if (items.length === 0) return null;
          return (
            <div key={seccion}>
              <p className="px-2.5 pb-1 pt-3 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ash">
                {seccion}
              </p>
              <div className="space-y-0.5">
                {items.map((m) => {
                  const Icono = m.icono;
                  const activo = pathname.startsWith(m.href);
                  if (!m.disponible) {
                    return (
                      <div key={m.key} className={`${fila(false)} text-ash hover:bg-transparent`} aria-disabled>
                        <span className={circulo(false)}>
                          <Icono size={16} strokeWidth={1.6} />
                        </span>
                        <span className="flex-1 truncate">{m.nombre}</span>
                        <span className="rounded-full border border-line px-1.5 text-[9.5px] leading-[1.6]">
                          Pronto
                        </span>
                      </div>
                    );
                  }
                  return (
                    <Link
                      key={m.key}
                      href={m.href}
                      onClick={esDesktop ? undefined : cerrar}
                      className={fila(activo)}
                    >
                      <span className={circulo(activo)}>
                        <Icono size={16} strokeWidth={1.7} />
                      </span>
                      <span className="flex-1 truncate">{m.nombre}</span>
                      {!esDesktop && <ChevronRight size={15} className="text-ash" />}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Cerrar sesión */}
      <div className="mt-2 border-t border-line pt-2">
        <button type="button" onClick={salir} className={fila(false)}>
          <span className={circulo(false)}>
            <LogOut size={16} strokeWidth={1.7} />
          </span>
          <span className="flex-1">Cerrar sesión</span>
        </button>
        <p className="px-2.5 pt-1 text-[11px] text-ash">Sistema de Gestión · v1.2</p>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* Sidebar fijo en computadora (lg+) */}
      <aside
        aria-label="Menú lateral"
        className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-line lg:bg-card lg:px-3.5 lg:py-4 print:hidden"
      >
        {contenidoMenu(true)}
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64 print:pl-0">
        {/* Barra superior móvil (< lg) */}
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur lg:hidden print:hidden">
          <div className="mx-auto flex h-14 max-w-md items-center px-3">
            <button
              type="button"
              onClick={() => setAbierto(true)}
              aria-label="Abrir menú"
              className="grid size-10 place-items-center rounded-full border border-line bg-card text-ink"
            >
              <Menu size={20} strokeWidth={1.6} />
            </button>
            <h1 className="flex-1 text-center font-display text-lg tracking-[-0.017em] text-ink">
              {titulo}
            </h1>
            <span className="size-10" />
          </div>
        </header>

        {/* Barra superior computadora (lg+) */}
        <header className="sticky top-0 z-20 hidden h-16 items-center justify-between border-b border-line bg-canvas/95 px-8 backdrop-blur lg:flex print:hidden">
          <h1 className="font-display text-2xl tracking-[-0.02em] text-ink">{titulo}</h1>
          <div className="flex items-center gap-3">
            {puedeCrearCompra && pathname !== "/compras/nueva" && (
              <Link
                href="/compras/nueva"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-cyan-edge bg-cyan px-4 text-[13px] font-medium text-white shadow-card transition-opacity hover:opacity-95"
              >
                <Plus size={15} strokeWidth={2.2} />
                Nueva compra
              </Link>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-md px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5 lg:max-w-7xl lg:px-8 lg:py-6 print:max-w-none print:px-0 print:py-0">
          {children}
        </main>
      </div>

      {/* Fondo difuminado (solo móvil) */}
      <div
        onClick={cerrar}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/25 backdrop-blur-[5px] transition-opacity duration-300 lg:hidden ${
          abierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      {/* Drawer móvil (< lg) */}
      <nav
        aria-label="Menú principal"
        inert={!abierto}
        className={`fixed inset-y-0 left-0 z-50 flex w-[85%] max-w-[320px] flex-col border-r border-line bg-card px-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] shadow-float transition-transform duration-300 lg:hidden ${
          abierto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex justify-end">
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar menú"
            className="grid size-9 place-items-center rounded-full border border-line text-ink"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>
        {contenidoMenu(false)}
      </nav>
    </div>
  );
}
