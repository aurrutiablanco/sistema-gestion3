"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight, House, LogOut, Menu, X } from "lucide-react";
import { MODULOS, SECCIONES } from "@/modules";
import { authClient } from "@/lib/auth-client";

type Props = {
  nombre: string;
  usuario: string;
  rol: string;
  iniciales: string;
  permitidos: string[];
  children: React.ReactNode;
};

function fila(activo: boolean) {
  return `flex h-11 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm ${
    activo ? "bg-soot text-white" : "text-ink"
  }`;
}

function circulo(activo: boolean) {
  return `grid size-[30px] shrink-0 place-items-center rounded-full border ${
    activo ? "border-white/20" : "border-line"
  }`;
}

export function AppShell({ nombre, usuario, rol, iniciales, permitidos, children }: Props) {
  const [abierto, setAbierto] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const cerrar = () => setAbierto(false);

  // Con el menú abierto: tecla Escape lo cierra y el fondo no se desplaza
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
    pathname === "/" ? "Inicio" : pathname === "/perfil" ?
"Mi perfil" : actual?.nombre ?? "";

  async function salir() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      {/* Barra superior */}
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-md items-center px-3">
          <button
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

      <main className="mx-auto max-w-md px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-5">
        {children}
      </main>

      {/* Fondo difuminado */}
      <div
        onClick={cerrar}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/25 backdrop-blur-[5px] transition-opacity duration-300 ${
          abierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      {/* Menú lateral */}
      <nav
        aria-label="Menú principal"
        inert={!abierto}
        className={`fixed inset-y-0 left-0 z-50 flex w-[85%] max-w-[320px] flex-col border-r border-line bg-card px-3.5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] shadow-float transition-transform duration-300 ${
          abierto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex justify-end">
          <button
            onClick={cerrar}
            aria-label="Cerrar menú"
            className="grid size-9 place-items-center rounded-full border border-line text-ink"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        {/* Tarjeta del usuario: lleva a "Mi perfil" */}
        <Link
          href="/perfil"
          onClick={cerrar}
          className="mb-3 mt-1 flex items-center gap-3 rounded-[10px] border border-line bg-canvas p-3.5"
        >
          <div className="grid size-12 shrink-0 place-items-center rounded-full bg-soot font-medium text-white">
            {iniciales}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium leading-tight text-ink">{nombre}</p>
            <p className="truncate text-[12.5px]">@{usuario}</p>
            <span className="mt-1 inline-block rounded-full border border-line bg-card px-2.5 text-[11px] leading-[1.8] text-ink">
              {rol}
            </span>
          </div>
          <span className="flex items-center text-[12px] text-ash">
            Mi perfil
            <ChevronRight size={14} />
          </span>
        </Link>

        {/* Secciones */}
        <div className="flex-1 overflow-y-auto">
          <Link href="/" onClick={cerrar} className={fila(pathname === "/")}>
            <span className={circulo(pathname === "/")}>
              <House size={18} strokeWidth={1.6} />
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
                {items.map((m) => {
                  const Icono = m.icono;
                  const activo = pathname.startsWith(m.href);
                  if (!m.disponible) {
                    return (
                      <div key={m.key} className={`${fila(false)} text-ash`} aria-disabled>
                        <span className={circulo(false)}>
<Icono size={18} strokeWidth={1.6} />
                        </span>
                        <span className="flex-1">{m.nombre}</span>
                        <span className="rounded-full border border-line px-2 text-[9.5px] leading-[1.7]">
                          Pronto
                        </span>
                      </div>
                    );
                  }
                  return (
                    <Link key={m.key} href={m.href} onClick={cerrar} className={fila(activo)}>
                      <span className={circulo(activo)}>
                        <Icono size={18} strokeWidth={1.6} />
                      </span>
                      <span className="flex-1">{m.nombre}</span>
                      <ChevronRight size={16} className="text-ash" />
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Cerrar sesión */}
        <div className="border-t border-line pt-2">
          <button onClick={salir} className={fila(false)}>
            <span className={circulo(false)}>
              <LogOut size={18} strokeWidth={1.6} />
            </span>
            <span className="flex-1">Cerrar sesión</span>
          </button>
          <p className="px-2.5 pt-1 text-[11px] text-ash">Versión 1.0</p>
        </div>
      </nav>
    </>
  );
}
