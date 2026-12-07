"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { FormClave } from "@/components/form-clave";

const tarjeta = "rounded-[10px] border border-line bg-card p-[18px] shadow-card";
const titulo = "text-[10.5px] font-medium uppercase tracking-[0.06em] text-ash";

type Props = {
  nombre: string;
  usuario: string;
  rol: string;
  iniciales: string;
  ultimoAcceso: string;
  modulos: string[];
};

export function MiPerfil({ nombre, usuario, rol, iniciales, ultimoAcceso, modulos }: Props) {
  const router = useRouter();
  const [nuevoNombre, setNuevoNombre] = useState(nombre);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState("");

  async function guardarNombre(e: React.FormEvent) {
    e.preventDefault();
    const limpio = nuevoNombre.trim().replace(/\s+/g, " ");
    if (limpio.length < 3) return setAviso("Escribe tu nombre completo.");
    if (limpio === nombre) return setAviso("No hay cambios para guardar.");
    setGuardando(true);
    const { error } = await authClient.updateUser({ name: limpio });
    setGuardando(false);
    if (error) return setAviso(error.message ?? "No se pudo guardar.");
    setAviso("Nombre actualizado.");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4 lg:max-w-2xl">
      {aviso && (
        <p role="status" className="rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink">
          {aviso}
        </p>
      )}

      {/* Resumen */}
      <div className={`${tarjeta} flex items-center gap-3.5`}>
        <div className="grid size-14 shrink-0 place-items-center rounded-full bg-soot text-lg font-medium text-white">
          {iniciales}
        </div>
        <div className="min-w-0">
          <p className="truncate font-display text-2xl leading-tight tracking-[-0.02em] text-ink">{nombre}</p>
          <p className="truncate text-[13px]">@{usuario}</p>
          <span className="mt-1 inline-block rounded-full border border-line bg-card px-2.5 text-[11px] leading-[1.8] text-ink">
            {rol}
          </span>
        </div>
      </div>

      {/* Datos */}
      <div className={tarjeta}>
        <p className={titulo}>Mis datos</p>
        <form onSubmit={guardarNombre} className="flex flex-col">
          <label htmlFor="mp-nombre" className="mb-1.5 mt-3 text-[13px] font-medium text-ink">
            Nombre completo
          </label>
          <input
            id="mp-nombre"
            value={nuevoNombre}
            onChange={(e) => setNuevoNombre(e.target.value)}
            className="h-11 rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan"
          />
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
            <dt>Usuario</dt>
            <dd className="text-right text-ink">@{usuario}</dd>
            <dt>Rol</dt>
            <dd className="text-right text-ink">{rol}</dd>
            <dt>Último acceso</dt>
            <dd className="text-right text-ink">{ultimoAcceso}</dd>
          </dl>
          <p className="mt-3 text-[12px]">El usuario y el rol solo los cambia el administrador.</p>
          <button
            type="submit"
            disabled={guardando}
            className="mt-4 h-11 rounded-full border border-line bg-card text-ink disabled:opacity-60"
          >
            {guardando ? "Guardando…" : "Guardar nombre"}
          </button>
        </form>
      </div>

      {/* Módulos */}
      <div className={tarjeta}>
        <p className={titulo}>Puedo usar</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {modulos.map((m) => (
            <span key={m} className="rounded-full border border-line bg-canvas px-2.5 text-[12px] leading-[1.9] text-ink">
              {m}
            </span>
          ))}
        </div>
      </div>

      {/* Contraseña */}
      <div className={tarjeta}>
        <p className={titulo}>Cambiar contraseña</p>
        <p className="mt-2 text-[13px]">Al cambiarla se cerrará tu sesión en los demás dispositivos.</p>
        <FormClave onListo={() => setAviso("Contraseña cambiada correctamente.")} />
      </div>
    </div>
  );
}
