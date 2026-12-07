"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Pencil, Plus, Search, Users, X } from "lucide-react";
import { deDinero, formatoDinero } from "@/lib/inventario/numeros";
import {
  cambiarEstadoClienteAction,
  crearClienteAction,
  editarClienteAction,
} from "@/app/(app)/clientes/actions";

export type ClienteFila = {
  id: string;
  codigo: string;
  rifCedula: string | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  direccion: string | null;
  limiteCredito: number;
  diasCredito: number;
  notas: string | null;
  activo: boolean;
};

const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan";
const etiqueta = "mb-1.5 mt-3 block text-[13px] font-medium text-ink";

export function ClientesLista({
  clientes,
  puedeEditar,
  codigoSugerido,
}: {
  clientes: ClienteFila[];
  puedeEditar: boolean;
  codigoSugerido: string;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<"activos" | "inactivos">("activos");
  const [aviso, setAviso] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [editando, setEditando] = useState<ClienteFila | null>(null);

  const [codigo, setCodigo] = useState(codigoSugerido);
  const [rifCedula, setRifCedula] = useState("");
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [correo, setCorreo] = useState("");
  const [direccion, setDireccion] = useState("");
  const [limiteCreditoTexto, setLimiteCreditoTexto] = useState("");
  const [diasCredito, setDiasCredito] = useState("0");
  const [notas, setNotas] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clientes.filter((c) => {
      if (filtro === "activos" && !c.activo) return false;
      if (filtro === "inactivos" && c.activo) return false;
      if (!q) return true;
      return (
        c.nombre.toLowerCase().includes(q) ||
        c.codigo.toLowerCase().includes(q) ||
        (c.rifCedula ?? "").toLowerCase().includes(q) ||
        (c.telefono ?? "").toLowerCase().includes(q)
      );
    });
  }, [clientes, busqueda, filtro]);

  function abrirNuevo() {
    setEditando(null);
    setCodigo(codigoSugerido);
    setRifCedula("");
    setNombre("");
    setTelefono("");
    setCorreo("");
    setDireccion("");
    setLimiteCreditoTexto("");
    setDiasCredito("0");
    setNotas("");
    setError("");
    setAbierto(true);
  }

  function abrirEditar(c: ClienteFila) {
    setEditando(c);
    setCodigo(c.codigo);
    setRifCedula(c.rifCedula ?? "");
    setNombre(c.nombre);
    setTelefono(c.telefono ?? "");
    setCorreo(c.correo ?? "");
    setDireccion(c.direccion ?? "");
    setLimiteCreditoTexto(
      c.limiteCredito > 0 ? String(deDinero(c.limiteCredito)).replace(".", ",") : ""
    );
    setDiasCredito(String(c.diasCredito ?? 0));
    setNotas(c.notas ?? "");
    setError("");
    setAbierto(true);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setOcupado(true);
    const payload = {
      codigo,
      rifCedula: rifCedula || null,
      nombre,
      telefono: telefono || null,
      correo: correo || null,
      direccion: direccion || null,
      limiteCreditoTexto: limiteCreditoTexto || null,
      diasCredito: Number(diasCredito) || 0,
      notas: notas || null,
    };
    const res = editando
      ? await editarClienteAction(editando.id, payload)
      : await crearClienteAction(payload);
    setOcupado(false);
    if (!res.ok) return setError(res.mensaje);
    setAbierto(false);
    setAviso(res.mensaje);
    router.refresh();
  }

  async function alternarEstado(c: ClienteFila) {
    setOcupado(true);
    const res = await cambiarEstadoClienteAction(c.id, !c.activo);
    setOcupado(false);
    if (!res.ok) return setError(res.mensaje);
    setAbierto(false);
    setAviso(res.mensaje);
    router.refresh();
  }

  return (
    <div className="pb-24 lg:pb-8">
      {aviso && (
        <p role="status" className="mb-3 rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink">
          {aviso}
        </p>
      )}

      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="flex h-11 flex-1 items-center gap-2.5 rounded-md border border-line-strong bg-card px-3.5 focus-within:ring-2 focus-within:ring-cyan lg:h-10 lg:max-w-md">
          <Search size={18} className="text-ash" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar código, nombre, RIF/cédula o teléfono"
            className="h-full flex-1 bg-transparent text-base text-ink outline-none placeholder:text-warm lg:text-[14px]"
          />
        </div>

        <div className="flex gap-1.5">
          {(
            [
              { clave: "activos", nombre: "Activos" },
              { clave: "inactivos", nombre: "Inactivos" },
            ] as const
          ).map((f) => (
            <button
              key={f.clave}
              type="button"
              onClick={() => setFiltro(f.clave)}
              className={`h-8 rounded-full border px-3.5 text-[12.5px] ${
                filtro === f.clave
                  ? "border-soot bg-soot text-white"
                  : "border-line bg-card text-ink"
              }`}
            >
              {f.nombre}
            </button>
          ))}
        </div>

        {puedeEditar && (
          <button
            type="button"
            onClick={abrirNuevo}
            className="hidden h-10 items-center gap-1.5 rounded-full border border-cyan-edge bg-cyan px-4 text-[13px] font-medium text-white shadow-card lg:ml-auto lg:inline-flex"
          >
            <Plus size={16} strokeWidth={2.2} />
            Nuevo cliente
          </button>
        )}
      </div>

      <p className="mt-2.5 text-[12.5px]">
        {filtrados.length} {filtrados.length === 1 ? "cliente" : "clientes"}
      </p>

      {/* Lista móvil */}
      <ul className="mt-2 rounded-[10px] border border-line bg-card px-3.5 shadow-card lg:hidden">
        {filtrados.map((c) => (
          <li key={c.id} className="border-b border-line last:border-b-0">
            <button
              type="button"
              disabled={!puedeEditar}
              onClick={() => puedeEditar && abrirEditar(c)}
              className="flex w-full items-center gap-3 py-3 text-left"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-canvas text-ink">
                <Users size={17} strokeWidth={1.7} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-ink">{c.nombre}</p>
                <p className="truncate text-[12px] text-warm">
                  <span className="font-medium text-ink">{c.codigo}</span>
                  {c.rifCedula ? ` · ${c.rifCedula}` : ""}
                  {c.telefono ? ` · ${c.telefono}` : ""}
                </p>
                {c.limiteCredito > 0 && (
                  <p className="text-[11.5px] text-ash">
                    Límite: {formatoDinero(c.limiteCredito)}
                    {c.diasCredito > 0 ? ` · ${c.diasCredito} días` : ""}
                  </p>
                )}
              </div>
              {puedeEditar && <ChevronRight size={16} className="shrink-0 text-ash" />}
            </button>
          </li>
        ))}
        {filtrados.length === 0 && (
          <li className="py-8 text-center text-[13px]">
            {clientes.length === 0
              ? "Todavía no hay clientes registrados."
              : "No hay clientes con ese filtro."}
          </li>
        )}
      </ul>

      {/* Tabla Desktop (lg+) */}
      <div className="mt-2 hidden overflow-hidden rounded-[12px] border border-line-strong bg-card shadow-card lg:block">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-line-strong bg-canvas text-[11.5px] font-bold uppercase tracking-[0.04em] text-ink">
            <tr>
              <th className="px-4 py-3 font-bold">Código</th>
              <th className="px-4 py-3 font-bold">Cliente</th>
              <th className="px-4 py-3 font-bold">RIF / Cédula</th>
              <th className="px-4 py-3 font-bold">Teléfono</th>
              <th className="px-4 py-3 text-right font-bold">Límite crédito</th>
              <th className="px-4 py-3 text-right font-bold">Plazo</th>
              {puedeEditar && <th className="px-4 py-3 text-right font-bold">Acción</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtrados.map((c) => (
              <tr key={c.id} className="hover:bg-canvas">
                <td className="px-4 py-3 font-mono text-[12.5px] font-medium text-ink">
                  {c.codigo}
                </td>
                <td className="px-4 py-3 font-medium text-ink">{c.nombre}</td>
                <td className="px-4 py-3 font-mono text-[12.5px] text-warm">{c.rifCedula ?? "—"}</td>
                <td className="px-4 py-3 text-warm">{c.telefono ?? "—"}</td>
                <td className="px-4 py-3 text-right font-medium text-ink">
                  {c.limiteCredito > 0 ? formatoDinero(c.limiteCredito) : "—"}
                </td>
                <td className="px-4 py-3 text-right text-warm">
                  {c.diasCredito > 0 ? `${c.diasCredito} días` : "Contado"}
                </td>
                {puedeEditar && (
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => abrirEditar(c)}
                      className="rounded-full border border-line bg-card px-3 py-1 text-[12px] font-medium text-ink hover:border-cyan-edge"
                    >
                      Editar
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-[13px] text-warm">
                  No hay clientes registrados con ese filtro.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {puedeEditar && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md justify-end px-4 lg:hidden">
          <button
            type="button"
            onClick={abrirNuevo}
            className="pointer-events-auto flex h-12 items-center gap-2 rounded-full border border-cyan-edge bg-cyan px-5 font-medium text-white shadow-float"
          >
            <Plus size={18} strokeWidth={2.2} />
            Nuevo cliente
          </button>
        </div>
      )}

      {/* Hoja crear / editar cliente */}
      <div
        onClick={() => !ocupado && setAbierto(false)}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/25 backdrop-blur-[3px] transition-opacity duration-300 ${
          abierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label={editando ? "Editar cliente" : "Nuevo cliente"}
        inert={!abierto}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] max-w-md flex-col rounded-t-2xl border-t border-line bg-card transition-all duration-300 lg:inset-y-10 lg:h-fit lg:max-h-[86dvh] lg:max-w-lg lg:rounded-2xl lg:border lg:shadow-float ${
          abierto
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-full lg:translate-y-4 lg:opacity-0"
        }`}
      >
        <div className="px-5 pb-2 pt-2 lg:pt-4">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong lg:hidden" />
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[21px] tracking-[-0.02em] text-ink">
              {editando ? "Editar" : "Nuevo"}{" "}
              <span className="rounded bg-wash px-1.5 text-cyan-edge">cliente</span>
            </h2>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label="Cerrar"
              className="grid size-9 place-items-center rounded-full border border-line text-ink"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        <form
          onSubmit={guardar}
          className="flex-1 overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={etiqueta}>Código</label>
              <input
                required
                value={codigo}
                onChange={(e) => setCodigo(e.target.value)}
                placeholder="CLI-01"
                className={`${campo} uppercase`}
              />
            </div>
            <div>
              <label className={etiqueta}>RIF / Cédula</label>
              <input
                value={rifCedula}
                onChange={(e) => setRifCedula(e.target.value)}
                placeholder="V-20123456"
                className={`${campo} uppercase`}
              />
            </div>
          </div>

          <label className={etiqueta}>Nombre / Razón social</label>
          <input
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Abasto La Esquina C.A."
            className={campo}
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={etiqueta}>Teléfono</label>
              <input
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="0414-555-1234"
                className={campo}
              />
            </div>
            <div>
              <label className={etiqueta}>Días de crédito</label>
              <input
                type="number"
                min={0}
                max={365}
                value={diasCredito}
                onChange={(e) => setDiasCredito(e.target.value)}
                className={campo}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={etiqueta}>Límite crédito ($)</label>
              <input
                inputMode="decimal"
                value={limiteCreditoTexto}
                onChange={(e) => setLimiteCreditoTexto(e.target.value)}
                placeholder="0,00"
                className={campo}
              />
            </div>
            <div>
              <label className={etiqueta}>Correo</label>
              <input
                type="email"
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="cliente@correo.com"
                className={campo}
              />
            </div>
          </div>

          <label className={etiqueta}>Dirección</label>
          <input
            value={direccion}
            onChange={(e) => setDireccion(e.target.value)}
            placeholder="Dirección fiscal o de entrega"
            className={campo}
          />

          <label className={etiqueta}>Notas</label>
          <input
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            placeholder="Referencias, horario de recepción..."
            className={campo}
          />

          {error && (
            <p role="alert" className="mt-3 rounded-md border border-line bg-canvas px-3 py-2 text-[13px] text-ink">
              {error}
            </p>
          )}

          <div className="mt-4 space-y-2">
            <button
              type="submit"
              disabled={ocupado}
              className="flex h-[48px] w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan font-medium text-white disabled:opacity-60"
            >
              <Pencil size={16} />
              {ocupado ? "Guardando…" : editando ? "Guardar cambios" : "Crear cliente"}
            </button>
            {editando && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => alternarEstado(editando)}
                className="h-11 w-full rounded-full border border-line bg-card text-[13.5px] text-ink"
              >
                {editando.activo ? "Desactivar cliente" : "Activar cliente"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
