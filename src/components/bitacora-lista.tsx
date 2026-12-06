"use client";

import { useMemo, useState } from "react";
import { Building2, KeyRound, LogIn, Package, ShieldAlert, ShoppingBag, UserCog } from "lucide-react";
import { tiempoRelativo } from "@/lib/tiempo";

export type Evento = {
  id: string;
  fecha: string;
  ms: number;
  accion: string;
  categoria: string;
  actor: string;
  objetivo: string;
  detalle: string;
  ip: string;
};

const FILTROS = [
  { clave: "todo", nombre: "Todo" },
  { clave: "compras", nombre: "Compras" },
  { clave: "inventario", nombre: "Inventario" },
  { clave: "contactos", nombre: "Contactos" },
  { clave: "usuarios", nombre: "Usuarios" },
  { clave: "accesos", nombre: "Accesos" },
  { clave: "seguridad", nombre: "Seguridad" },
];

// Convierte cada código en una frase
function frase(e: Evento) {
  const textos: Record<string, string> = {
    "usuario.creado": `${e.actor} creó a ${e.objetivo}`,
    "usuario.editado": `${e.actor} editó los datos de ${e.objetivo}`,
    "usuario.rol": `${e.actor} cambió el rol de ${e.objetivo}`,
    "usuario.clave_restablecida": `${e.actor} restableció la contraseña de ${e.objetivo}`,
    "usuario.desactivado": `${e.actor} desactivó a ${e.objetivo}`,
    "usuario.activado": `${e.actor} activó a ${e.objetivo}`,
    "usuario.eliminado": `${e.actor} eliminó a ${e.objetivo || "un usuario"}`,
    "perfil.editado": `${e.actor} actualizó su nombre`,
    "sesion.iniciada": `${e.actor} inició sesión`,
    "sesion.cerrada": `${e.actor} cerró sesión`,
    "sesion.fallida": `Intento fallido de entrar como ${e.objetivo}`,
    "sesion.desactivado": `Usuario desactivado intentó entrar: ${e.objetivo}`,
    "clave.cambiada": `${e.actor} cambió su contraseña`,
    "bloqueo.ultimo_admin": `Bloqueado: ${e.actor} intentó quitar el acceso de administrador a ${e.objetivo}`,
    "inventario.entrada": `${e.actor} registró una entrada de ${e.objetivo}`,
    "inventario.salida": `${e.actor} registró una salida de ${e.objetivo}`,
    "inventario.ajuste": `${e.actor} registró un ajuste en ${e.objetivo}`,
    "inventario.traslado": `${e.actor} trasladó ${e.objetivo}`,
    "inventario.anulacion": `${e.actor} anuló un movimiento de ${e.objetivo}`,
    "inventario.producto_creado": `${e.actor} creó el producto ${e.objetivo}`,
    "inventario.producto_editado": `${e.actor} editó el producto ${e.objetivo}`,
    "inventario.producto_activado": `${e.actor} activó el producto ${e.objetivo}`,
    "inventario.producto_desactivado": `${e.actor} desactivó el producto ${e.objetivo}`,
    "inventario.categoria_creada": `${e.actor} creó la categoría ${e.objetivo}`,
    "inventario.almacen_creado": `${e.actor} creó el almacén ${e.objetivo}`,
    "compras.creada": `${e.actor} guardó la compra ${e.objetivo} como pendiente`,
    "compras.procesada": `${e.actor} procesó la compra ${e.objetivo}`,
    "compras.editada": `${e.actor} editó la compra ${e.objetivo}`,
    "compras.anulada": `${e.actor} anuló la compra ${e.objetivo}`,
    "contactos.proveedor_creado": `${e.actor} creó al proveedor ${e.objetivo}`,
    "contactos.proveedor_editado": `${e.actor} editó al proveedor ${e.objetivo}`,
    "contactos.cliente_creado": `${e.actor} creó al cliente ${e.objetivo}`,
    "contactos.cliente_editado": `${e.actor} editó al cliente ${e.objetivo}`,
  };
  return textos[e.accion] ?? e.accion;
}

function Icono({ e }: { e: Evento }) {
  const alerta = e.accion === "sesion.fallida" || e.accion === "sesion.desactivado" || e.categoria === "seguridad";
  const Comp =
    e.categoria === "compras"
      ? ShoppingBag
      : e.categoria === "contactos"
        ? Building2
        : e.categoria === "inventario"
          ? Package
          : e.categoria === "usuarios"
            ? UserCog
            : e.accion.startsWith("clave")
              ? KeyRound
              : alerta
                ? ShieldAlert
                : LogIn;
  return (
    <span
      className={`grid size-[30px] shrink-0 place-items-center rounded-full border ${
        alerta ? "border-cyan-edge bg-wash text-cyan-edge" : "border-line bg-canvas text-ink"
      }`}
    >
      <Comp size={15} strokeWidth={1.7} />
    </span>
  );
}

export function BitacoraLista({ eventos, ahora }: { eventos: Evento[]; ahora: number }) {
  const [filtro, setFiltro] = useState("todo");
  const visibles = useMemo(
    () => (filtro === "todo" ? eventos : eventos.filter((e) => e.categoria === filtro)),
    [filtro, eventos]
  );

  return (
    <div className="pb-6">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {FILTROS.map((f) => (
          <button
            key={f.clave}
            onClick={() => setFiltro(f.clave)}
            className={`h-8 shrink-0 rounded-full border px-3.5 text-[12.5px] ${
              filtro === f.clave ? "border-soot bg-soot text-white" : "border-line bg-card text-ink"
            }`}
          >
            {f.nombre}
          </button>
        ))}
      </div>

      <p className="mt-3 text-[12.5px]">
        {visibles.length} {visibles.length === 1 ? "movimiento" : "movimientos"} · los más recientes primero
      </p>

      <ul className="mt-2 rounded-[10px] border border-line bg-card px-3.5 shadow-card">
        {visibles.map((e) => (
          <li key={e.id} className="flex gap-3 border-b border-line py-3 last:border-b-0">
            <Icono e={e} />
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] leading-snug text-ink">{frase(e)}</p>
              {e.detalle && <p className="mt-0.5 text-[12px]">{e.detalle}</p>}
              <p className="mt-1 text-[11.5px] text-ash" title={e.fecha}>
                {tiempoRelativo(e.ms, ahora)} · {e.fecha}
                {e.ip && ` · IP ${e.ip}`}
              </p>
            </div>
          </li>
        ))}
        {visibles.length === 0 && <li className="py-6 text-center text-[13px]">Aún no hay movimientos.</li>}
      </ul>
    </div>
  );
}
