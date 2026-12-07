"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Tag, Warehouse } from "lucide-react";
import {
  cambiarEstadoAlmacenAction,
  cambiarEstadoCategoriaAction,
  crearAlmacenAction,
  crearCategoriaAction,
} from "@/app/(app)/inventario/actions";

type CategoriaItem = { id: string; nombre: string; activo: boolean };
type AlmacenItem = { id: string; nombre: string; descripcion: string | null; activo: boolean };

const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan";

export function InventarioCatalogos({
  categorias,
  almacenes,
  puedeEditar,
}: {
  categorias: CategoriaItem[];
  almacenes: AlmacenItem[];
  puedeEditar: boolean;
}) {
  const router = useRouter();
  const [catNombre, setCatNombre] = useState("");
  const [almNombre, setAlmNombre] = useState("");
  const [almDesc, setAlmDesc] = useState("");
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function agregarCategoria(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAviso("");
    setOcupado(true);
    const res = await crearCategoriaAction(catNombre);
    setOcupado(false);
    if (!res.ok) return setError(res.mensaje);
    setCatNombre("");
    setAviso(res.mensaje);
    router.refresh();
  }

  async function agregarAlmacen(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setAviso("");
    setOcupado(true);
    const res = await crearAlmacenAction(almNombre, almDesc);
    setOcupado(false);
    if (!res.ok) return setError(res.mensaje);
    setAlmNombre("");
    setAlmDesc("");
    setAviso(res.mensaje);
    router.refresh();
  }

  async function alternarCat(c: CategoriaItem) {
    setError("");
    setOcupado(true);
    const res = await cambiarEstadoCategoriaAction(c.id, !c.activo);
    setOcupado(false);
    if (!res.ok) return setError(res.mensaje);
    setAviso(res.mensaje);
    router.refresh();
  }

  async function alternarAlm(a: AlmacenItem) {
    setError("");
    setOcupado(true);
    const res = await cambiarEstadoAlmacenAction(a.id, !a.activo);
    setOcupado(false);
    if (!res.ok) return setError(res.mensaje);
    setAviso(res.mensaje);
    router.refresh();
  }

  return (
    <div className="space-y-6 pb-8">
      {aviso && (
        <p role="status" className="rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink">
          {aviso}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-line bg-canvas px-3 py-2.5 text-[13px] text-ink">
          {error}
        </p>
      )}

      <div className="space-y-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
      {/* Categorías */}
      <section>
        <h2 className="font-display text-[20px] tracking-[-0.02em] text-ink">
          Categorías <span className="rounded bg-wash px-1.5 text-cyan-edge">productos</span>
        </h2>
        <p className="text-[12.5px]">Agrupa tus productos para filtrarlos más rápido (ej. Víveres, Bebidas, Limpieza).</p>

        {puedeEditar && (
          <form onSubmit={agregarCategoria} className="mt-3 flex gap-2">
            <input
              value={catNombre}
              onChange={(e) => setCatNombre(e.target.value)}
              placeholder="Nueva categoría…"
              className={campo}
            />
            <button
              type="submit"
              disabled={ocupado}
              className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-cyan-edge bg-cyan px-4 text-[13.5px] font-medium text-white disabled:opacity-60"
            >
              <Plus size={17} strokeWidth={2} /> Agregar
            </button>
          </form>
        )}

        <ul className="mt-3 rounded-[10px] border border-line bg-card px-3.5 shadow-card">
          {categorias.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
              <div className="flex items-center gap-2.5">
                <Tag size={15} className="text-ash" />
                <span className={c.activo ? "font-medium text-ink" : "text-ash line-through"}>
                  {c.nombre}
                </span>
              </div>
              {puedeEditar && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => alternarCat(c)}
                  className="rounded-full border border-line bg-canvas px-3 py-1 text-[12px] text-ink"
                >
                  {c.activo ? "Desactivar" : "Activar"}
                </button>
              )}
            </li>
          ))}
          {categorias.length === 0 && (
            <li className="py-5 text-center text-[13px]">Aún no has creado categorías.</li>
          )}
        </ul>
      </section>

      {/* Almacenes */}
      <section>
        <h2 className="font-display text-[20px] tracking-[-0.02em] text-ink">
          Tus <span className="rounded bg-wash px-1.5 text-cyan-edge">almacenes</span>
        </h2>
        <p className="text-[12.5px]">Controla el stock por tienda, depósito o sucursal.</p>

        {puedeEditar && (
          <form onSubmit={agregarAlmacen} className="mt-3 space-y-2">
            <input
              value={almNombre}
              onChange={(e) => setAlmNombre(e.target.value)}
              placeholder="Nombre del almacén (ej. Depósito 2)"
              className={campo}
            />
            <div className="flex gap-2">
              <input
                value={almDesc}
                onChange={(e) => setAlmDesc(e.target.value)}
                placeholder="Descripción opcional…"
                className={campo}
              />
              <button
                type="submit"
                disabled={ocupado}
                className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-cyan-edge bg-cyan px-4 text-[13.5px] font-medium text-white disabled:opacity-60"
              >
                <Plus size={17} strokeWidth={2} /> Agregar
              </button>
            </div>
          </form>
        )}

        <ul className="mt-3 rounded-[10px] border border-line bg-card px-3.5 shadow-card">
          {almacenes.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Warehouse size={15} className="shrink-0 text-ash" />
                  <span className={`truncate ${a.activo ? "font-medium text-ink" : "text-ash line-through"}`}>
                    {a.nombre}
                  </span>
                </div>
                {a.descripcion && <p className="mt-0.5 truncate text-[12px] text-ash">{a.descripcion}</p>}
              </div>
              {puedeEditar && a.id !== "principal" && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => alternarAlm(a)}
                  className="shrink-0 rounded-full border border-line bg-canvas px-3 py-1 text-[12px] text-ink"
                >
                  {a.activo ? "Desactivar" : "Activar"}
                </button>
              )}
              {a.id === "principal" && (
                <span className="shrink-0 rounded-full border border-line px-2.5 py-0.5 text-[11px] text-ash">
                  Principal
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      </div>
    </div>
  );
}
