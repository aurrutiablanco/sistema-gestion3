"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Package,
  Pencil,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  aMilesimas,
  deDinero,
  deMilesimas,
  equivalenteEmpaque,
  formatoCantidad,
  formatoDinero,
  leerNumero,
  type Medida,
} from "@/lib/inventario/numeros";
import {
  cambiarEstadoProductoAction,
  crearProductoAction,
  editarProductoAction,
} from "@/app/(app)/inventario/actions";
import {
  HojaMovimiento,
  type AlmacenSimple,
  type ProductoMov,
} from "@/components/inventario-hoja-movimiento";

export type CategoriaSimple = {
  id: string;
  nombre: string;
  activo: boolean;
};

export type ProductoFila = ProductoMov & {
  categoriaId: string | null;
  categoriaNombre: string | null;
  stockMinimo: number;
  stockTotal: number;
  activo: boolean;
};

const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan disabled:bg-canvas disabled:text-ash";
const etiqueta = "mb-1.5 mt-3 text-[13px] font-medium text-ink";
const botonSecundario =
  "h-11 w-full rounded-full border border-line bg-card text-ink disabled:text-ash disabled:opacity-60";
const botonPrincipal =
  "h-[50px] w-full rounded-full border border-cyan-edge bg-cyan font-medium text-white disabled:opacity-60";

const FILTROS = [
  { clave: "activos", nombre: "Activos" },
  { clave: "bajo", nombre: "Stock bajo" },
  { clave: "inactivos", nombre: "Inactivos" },
];

export function InventarioProductos({
  productos,
  categorias,
  almacenes,
  puedeEditar,
  puedeCostos,
}: {
  productos: ProductoFila[];
  categorias: CategoriaSimple[];
  almacenes: AlmacenSimple[];
  puedeEditar: boolean;
  puedeCostos: boolean;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("activos");
  const [filtroCat, setFiltroCat] = useState("");
  const [filtroAlm, setFiltroAlm] = useState("");
  const [aviso, setAviso] = useState("");

  const [sel, setSel] = useState<ProductoFila | null>(null);
  const [selDesktopId, setSelDesktopId] = useState<string | null>(productos[0]?.id ?? null);
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [editando, setEditando] = useState<ProductoFila | null>(null);
  const [movAbierto, setMovAbierto] = useState(false);
  const [movTipo, setMovTipo] = useState<"entrada" | "salida">("entrada");
  const [movProdId, setMovProdId] = useState<string | undefined>(undefined);

  const stockDe = (p: ProductoFila) =>
    filtroAlm ? (p.stockPorAlmacen[filtroAlm] ?? 0) : p.stockTotal;

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos.filter((p) => {
      if (q && !p.nombre.toLowerCase().includes(q) && !p.codigo.toLowerCase().includes(q)) {
        return false;
      }
      if (filtro === "activos" && !p.activo) return false;
      if (filtro === "inactivos" && p.activo) return false;
      const stockActual = filtroAlm ? (p.stockPorAlmacen[filtroAlm] ?? 0) : p.stockTotal;
      if (filtro === "bajo" && (!p.activo || p.stockMinimo <= 0 || stockActual > p.stockMinimo)) {
        return false;
      }
      if (filtroCat && p.categoriaId !== filtroCat) return false;
      return true;
    });
  }, [busqueda, filtro, filtroCat, filtroAlm, productos]);

  const resumen = useMemo(() => {
    let activos = 0;
    let bajos = 0;
    let valorTotal = 0;
    for (const p of productos) {
      if (!p.activo) continue;
      activos++;
      const s = filtroAlm ? (p.stockPorAlmacen[filtroAlm] ?? 0) : p.stockTotal;
      if (p.stockMinimo > 0 && s <= p.stockMinimo) bajos++;
      if (puedeCostos && p.costoPromedio && s > 0) {
        valorTotal += Math.round((s * p.costoPromedio) / 1000);
      }
    }
    return { activos, bajos, valorTotal };
  }, [productos, filtroAlm, puedeCostos]);

  function listo(msg: string) {
    setNuevoAbierto(false);
    setEditando(null);
    setMovAbierto(false);
    setSel(null);
    setAviso(msg);
    router.refresh();
  }

  function abrirMovimientoRapido(p: ProductoFila, tipo: "entrada" | "salida") {
    setSel(null);
    setAviso("");
    setMovProdId(p.id);
    setMovTipo(tipo);
    setMovAbierto(true);
  }

  const selDesktop = useMemo(
    () => filtrados.find((p) => p.id === selDesktopId) ?? filtrados[0] ?? null,
    [filtrados, selDesktopId]
  );

  return (
    <div className="pb-24 lg:pb-8">
      {aviso && (
        <p role="status" className="mb-3 rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink">
          {aviso}
        </p>
      )}

      {/* Resumen compacto + acciones en PC */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch lg:justify-between">
        <div className={`grid flex-1 gap-2 lg:max-w-xl ${puedeCostos ? "grid-cols-3" : "grid-cols-2"}`}>
          <div className="rounded-[10px] border border-line bg-card px-3 py-2.5 shadow-card">
            <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Productos</p>
            <p className="font-display text-xl text-ink">{resumen.activos}</p>
          </div>
          <button
            type="button"
            onClick={() => setFiltro(filtro === "bajo" ? "activos" : "bajo")}
            className="rounded-[10px] border border-line bg-card px-3 py-2.5 text-left shadow-card"
          >
            <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Stock bajo</p>
            <p className={`font-display text-xl ${resumen.bajos > 0 ? "text-cyan-edge" : "text-ink"}`}>
              {resumen.bajos}
            </p>
          </button>
          {puedeCostos && (
            <div className="rounded-[10px] border border-line bg-card px-3 py-2.5 shadow-card">
              <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Valorado</p>
              <p className="truncate font-display text-lg text-ink">
                {formatoDinero(resumen.valorTotal)}
              </p>
            </div>
          )}
        </div>

        {puedeEditar && (
          <div className="hidden items-center gap-2 lg:flex">
            <button
              type="button"
              onClick={() => {
                setAviso("");
                setMovProdId(selDesktop?.id);
                setMovTipo("entrada");
                setMovAbierto(true);
              }}
              className="flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-card px-4 text-[13px] font-medium text-ink transition-colors hover:border-ink"
            >
              <Plus size={16} />
              Movimiento
            </button>
            <button
              type="button"
              onClick={() => {
                setAviso("");
                setNuevoAbierto(true);
              }}
              className="flex h-10 items-center gap-1.5 rounded-full border border-cyan-edge bg-cyan px-4 text-[13px] font-medium text-white shadow-card"
            >
              <Plus size={16} strokeWidth={2.2} />
              Nuevo producto
            </button>
          </div>
        )}
      </div>

      {/* Barra de búsqueda y filtros (apilada en móvil, 1 línea en PC) */}
      <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="flex h-11 flex-1 items-center gap-2.5 rounded-md border border-line-strong bg-card px-3.5 focus-within:ring-2 focus-within:ring-cyan lg:h-10 lg:max-w-sm">
          <Search size={18} className="text-ash" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o código"
            className="h-full flex-1 bg-transparent text-base text-ink outline-none placeholder:text-warm lg:text-[14px]"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0">
          {FILTROS.map((f) => (
            <button
              key={f.clave}
              type="button"
              onClick={() => setFiltro(f.clave)}
              className={`h-8 shrink-0 rounded-full border px-3 text-[12.5px] ${
                filtro === f.clave ? "border-soot bg-soot text-white" : "border-line bg-card text-ink"
              }`}
            >
              {f.nombre}
            </button>
          ))}
        </div>

        {(categorias.length > 0 || almacenes.length > 1) && (
          <div className="flex gap-2 lg:ml-auto">
            {categorias.length > 0 && (
              <select
                value={filtroCat}
                onChange={(e) => setFiltroCat(e.target.value)}
                aria-label="Filtrar por categoría"
                className="h-8 min-w-0 flex-1 rounded-full border border-line bg-card px-2.5 text-[12.5px] text-ink outline-none lg:flex-none"
              >
                <option value="">Todas las categorías</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>{c.nombre}</option>
                ))}
              </select>
            )}
            {almacenes.length > 1 && (
              <select
                value={filtroAlm}
                onChange={(e) => setFiltroAlm(e.target.value)}
                aria-label="Filtrar por almacén"
                className="h-8 min-w-0 flex-1 rounded-full border border-line bg-card px-2.5 text-[12.5px] text-ink outline-none lg:flex-none"
              >
                <option value="">Todos los almacenes</option>
                {almacenes.map((a) => (
                  <option key={a.id} value={a.id}>{a.nombre}</option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      <p className="mt-3 text-[12.5px]">
        {filtrados.length} {filtrados.length === 1 ? "producto" : "productos"}
        <span className="lg:hidden"> · Toca uno para ver stock o registrar entrada/salida</span>
      </p>

      {/* Lista móvil (< lg) */}
      <ul className="mt-2 rounded-[10px] border border-line bg-card px-3.5 shadow-card lg:hidden">
        {filtrados.map((p) => {
          const s = stockDe(p);
          const bajo = p.activo && p.stockMinimo > 0 && s <= p.stockMinimo;
          const eqEmpaque = equivalenteEmpaque(s, p.empaqueFactor, p.empaqueNombre);
          return (
            <li key={p.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  setAviso("");
                  setSel(p);
                }}
                className="flex w-full items-center gap-3 py-3 text-left"
              >
                <div
                  className={`grid size-9 shrink-0 place-items-center rounded-full border ${
                    bajo
                      ? "border-cyan-edge bg-wash text-cyan-edge"
                      : "border-line bg-canvas text-ink"
                  }`}
                >
                  <Package size={17} strokeWidth={1.7} />
                </div>

                <div className="min-w-0 flex-1 leading-tight">
                  <p className={`truncate font-medium ${p.activo ? "text-ink" : "text-ash"}`}>
                    {p.nombre}
                  </p>
                  <p className="truncate text-[12px]">
                    {p.codigo}
                    {p.categoriaNombre && ` · ${p.categoriaNombre}`}
                    {p.medida === "peso" && " · Pesable"}
                  </p>
                  <p className="mt-0.5 truncate text-[11.5px] text-ash">
                    Venta {formatoDinero(p.precioVenta)}
                    {puedeCostos && p.costoPromedio != null && ` · Costo ${formatoDinero(p.costoPromedio)}`}
                  </p>
                </div>

                <div className="flex flex-col items-end text-right leading-tight">
                  <span className={`font-medium ${bajo ? "text-cyan-edge" : "text-ink"}`}>
                    {formatoCantidad(s, p.medida)}
                  </span>
                  {eqEmpaque && (
                    <span className="mt-0.5 text-[11.5px] text-ash">{eqEmpaque}</span>
                  )}
                  {bajo && (
                    <span className="mt-0.5 rounded-full bg-wash px-1.5 text-[10px] font-medium text-cyan-edge">
                      Bajo
                    </span>
                  )}
                </div>

                <ChevronRight size={16} className="shrink-0 text-ash" />
              </button>
            </li>
          );
        })}

        {filtrados.length === 0 && (
          <li className="py-8 text-center text-[13px]">
            {productos.length === 0
              ? "Aún no hay productos registrados. Toca “Nuevo producto” para empezar."
              : "No se encontraron productos con ese filtro."}
          </li>
        )}
      </ul>

      {/* Vista Desktop Master-Detail (lg+) */}
      <div className="mt-2 hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
        <div className="overflow-hidden rounded-[12px] border border-line-strong bg-card shadow-card lg:col-span-8">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-line-strong bg-canvas text-[11.5px] font-bold uppercase tracking-[0.04em] text-ink">
              <tr>
                <th className="px-4 py-3 font-bold">Código</th>
                <th className="px-4 py-3 font-bold">Producto</th>
                <th className="px-4 py-3 text-right font-bold">Stock</th>
                {puedeCostos && <th className="px-4 py-3 text-right font-bold">Costo</th>}
                <th className="px-4 py-3 text-right font-bold">Venta</th>
                {puedeEditar && <th className="px-4 py-3 text-right font-bold">Acciones</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtrados.map((p) => {
                const s = stockDe(p);
                const bajo = p.activo && p.stockMinimo > 0 && s <= p.stockMinimo;
                const eqEmpaque = equivalenteEmpaque(s, p.empaqueFactor, p.empaqueNombre);
                const activoSel = selDesktop?.id === p.id;
                return (
                  <tr
                    key={p.id}
                    onClick={() => setSelDesktopId(p.id)}
                    className={`cursor-pointer transition-colors ${
                      activoSel ? "bg-wash/45" : "hover:bg-canvas"
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-[12.5px] font-medium text-ink">
                      {p.codigo}
                    </td>
                    <td className="px-4 py-3">
                      <p className={`font-medium ${p.activo ? "text-ink" : "text-ash"}`}>
                        {p.nombre}
                      </p>
                      {p.categoriaNombre && (
                        <p className="text-[11.5px] text-ash">{p.categoriaNombre}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-block font-medium ${
                          bajo
                            ? "rounded-full bg-wash px-2 py-0.5 text-cyan-edge"
                            : "text-ink"
                        }`}
                      >
                        {formatoCantidad(s, p.medida)}
                      </span>
                      {eqEmpaque && (
                        <p className="text-[11.5px] text-ash">{eqEmpaque}</p>
                      )}
                    </td>
                    {puedeCostos && (
                      <td className="px-4 py-3 text-right text-warm">
                        {formatoDinero(p.costoPromedio ?? 0)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right font-medium text-ink">
                      {formatoDinero(p.precioVenta)}
                    </td>
                    {puedeEditar && (
                      <td
                        className="px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {p.activo && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Registrar entrada"
                              onClick={() => abrirMovimientoRapido(p, "entrada")}
                              className="grid size-7 place-items-center rounded-full border border-cyan-edge/50 bg-wash/60 text-cyan-edge hover:bg-cyan hover:text-white"
                            >
                              <ArrowDownLeft size={14} />
                            </button>
                            <button
                              type="button"
                              title="Registrar salida"
                              onClick={() => abrirMovimientoRapido(p, "salida")}
                              className="grid size-7 place-items-center rounded-full border border-line bg-canvas text-ink hover:bg-soot hover:text-white"
                            >
                              <ArrowUpRight size={14} />
                            </button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {filtrados.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[13px] text-warm">
                    No se encontraron productos con ese filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Panel lateral derecho fijo de detalle (PC) */}
        <aside className="sticky top-20 rounded-[12px] border border-line bg-card p-5 shadow-card lg:col-span-4">
          {selDesktop ? (
            <div>
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-xl leading-snug text-ink">
                  {selDesktop.nombre}
                </h3>
                <span className="shrink-0 rounded-full border border-line bg-canvas px-2.5 py-0.5 font-mono text-[11.5px] font-medium text-ink">
                  {selDesktop.codigo}
                </span>
              </div>
              {selDesktop.categoriaNombre && (
                <p className="mt-0.5 text-[12.5px] text-ash">{selDesktop.categoriaNombre}</p>
              )}

              <div className="mt-4 rounded-[10px] border border-line bg-canvas p-3.5">
                <p className="text-[11px] uppercase tracking-[0.05em] text-ash">Stock total</p>
                <p className="mt-0.5 font-display text-2xl text-ink">
                  {formatoCantidad(selDesktop.stockTotal, selDesktop.medida)}
                </p>
                {selDesktop.empaqueFactor && (
                  <p className="mt-0.5 text-[12px] text-cyan-edge">
                    Equivale a{" "}
                    {equivalenteEmpaque(
                      selDesktop.stockTotal,
                      selDesktop.empaqueFactor,
                      selDesktop.empaqueNombre
                    )}{" "}
                    (×{deMilesimas(selDesktop.empaqueFactor)})
                  </p>
                )}
              </div>

              {almacenes.length > 0 && (
                <div className="mt-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ash">
                    Stock por almacén
                  </p>
                  <ul className="mt-1.5 divide-y divide-line rounded-[10px] border border-line px-3">
                    {almacenes.map((a) => (
                      <li key={a.id} className="flex justify-between py-2 text-[13px]">
                        <span>{a.nombre}</span>
                        <span className="font-medium text-ink">
                          {formatoCantidad(selDesktop.stockPorAlmacen[a.id] ?? 0, selDesktop.medida)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className={`mt-3.5 grid gap-2 ${puedeCostos ? "grid-cols-2" : "grid-cols-1"}`}>
                <div className="rounded-[10px] border border-line bg-canvas px-3 py-2">
                  <p className="text-[11px] text-ash">Venta</p>
                  <p className="font-display text-base text-ink">
                    {formatoDinero(selDesktop.precioVenta)}
                  </p>
                </div>
                {puedeCostos && (
                  <div className="rounded-[10px] border border-line bg-canvas px-3 py-2">
                    <p className="text-[11px] text-ash">Costo prom.</p>
                    <p className="font-display text-base text-ink">
                      {formatoDinero(selDesktop.costoPromedio ?? 0)}
                    </p>
                  </div>
                )}
              </div>

              {puedeEditar && (
                <div className="mt-4 space-y-2">
                  {selDesktop.activo && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => abrirMovimientoRapido(selDesktop, "entrada")}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-cyan-edge bg-cyan text-[13px] font-medium text-white"
                      >
                        <ArrowDownLeft size={16} />
                        Entrada
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirMovimientoRapido(selDesktop, "salida")}
                        className="flex h-10 items-center justify-center gap-1.5 rounded-full bg-soot text-[13px] font-medium text-white"
                      >
                        <ArrowUpRight size={16} />
                        Salida
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditando(selDesktop)}
                    className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-line-strong bg-card text-[13px] font-medium text-ink hover:border-ink"
                  >
                    <Pencil size={14} />
                    Editar producto
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="py-10 text-center text-[13px] text-ash">
              Selecciona un producto de la tabla para ver su detalle.
            </p>
          )}
        </aside>
      </div>

      {/* Botón flotante para crear producto (solo móvil) */}
      {puedeEditar && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md justify-end px-4 lg:hidden">
          <button
            type="button"
            onClick={() => {
              setAviso("");
              setNuevoAbierto(true);
            }}
            className="pointer-events-auto flex h-[52px] items-center gap-2 rounded-full border border-cyan-edge bg-cyan pl-4 pr-5 font-medium text-white shadow-[rgba(0,0,0,0.1)_0px_4px_6px_-1px,rgba(0,0,0,0.1)_0px_2px_4px_-2px]"
          >
            <Plus size={22} strokeWidth={2} />
            Nuevo producto
          </button>
        </div>
      )}

      {/* Hoja de detalle y acciones rápidas */}
      <DetalleProducto
        p={sel}
        almacenes={almacenes}
        puedeEditar={puedeEditar}
        puedeCostos={puedeCostos}
        onCerrar={() => setSel(null)}
        onEntrada={(p) => abrirMovimientoRapido(p, "entrada")}
        onSalida={(p) => abrirMovimientoRapido(p, "salida")}
        onEditar={(p) => {
          setSel(null);
          setEditando(p);
        }}
        onListo={listo}
      />

      {/* Hoja de crear / editar producto */}
      {puedeEditar && (
        <FormularioProducto
          key={editando ? editando.id : nuevoAbierto ? "nuevo" : "cerrado"}
          abierto={nuevoAbierto || Boolean(editando)}
          inicial={editando}
          categorias={categorias}
          almacenes={almacenes}
          puedeCostos={puedeCostos}
          onCerrar={() => {
            setNuevoAbierto(false);
            setEditando(null);
          }}
          onListo={listo}
        />
      )}

      {/* Hoja rápida de movimiento */}
      {puedeEditar && (
        <HojaMovimiento
          abierto={movAbierto}
          onCerrar={() => setMovAbierto(false)}
          onListo={listo}
          productos={productos.filter((p) => p.activo)}
          almacenes={almacenes}
          puedeCostos={puedeCostos}
          productoInicialId={movProdId}
          tipoInicial={movTipo}
        />
      )}
    </div>
  );
}

/* ───────────────────── Hoja base ───────────────────── */

function Hoja({
  abierto,
  onCerrar,
  titulo,
  resaltado,
  children,
}: {
  abierto: boolean;
  onCerrar: () => void;
  titulo: string;
  resaltado: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!abierto) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [abierto]);

  return (
    <>
      <div
        onClick={onCerrar}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/20 backdrop-blur-[3px] transition-opacity duration-300 ${
          abierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label={`${titulo} ${resaltado}`}
        inert={!abierto}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92dvh] max-w-md overflow-y-auto rounded-t-2xl border-t border-line bg-card px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 transition-all duration-300 lg:inset-y-10 lg:h-fit lg:max-h-[86dvh] lg:max-w-lg lg:rounded-2xl lg:border lg:pt-4 lg:shadow-float ${
          abierto
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-full lg:translate-y-4 lg:opacity-0"
        }`}
      >
        <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong lg:hidden" />
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[22px] tracking-[-0.025em] text-ink">
            {titulo} <span className="rounded bg-wash px-1.5 text-cyan-edge">{resaltado}</span>
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-9 place-items-center rounded-full border border-line text-ink"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

/* ───────────────────── Detalle rápido del producto ───────────────────── */

function DetalleProducto({
  p,
  almacenes,
  puedeEditar,
  puedeCostos,
  onCerrar,
  onEntrada,
  onSalida,
  onEditar,
  onListo,
}: {
  p: ProductoFila | null;
  almacenes: AlmacenSimple[];
  puedeEditar: boolean;
  puedeCostos: boolean;
  onCerrar: () => void;
  onEntrada: (p: ProductoFila) => void;
  onSalida: (p: ProductoFila) => void;
  onEditar: (p: ProductoFila) => void;
  onListo: (msg: string) => void;
}) {
  const [ocupado, setOcupado] = useState(false);

  async function alternarEstado() {
    if (!p) return;
    setOcupado(true);
    const res = await cambiarEstadoProductoAction(p.id, !p.activo);
    setOcupado(false);
    if (res.ok) onListo(res.mensaje);
  }

  return (
    <Hoja abierto={Boolean(p)} onCerrar={onCerrar} titulo="Ficha del" resaltado="producto">
      {p && (
        <div className="mt-3">
          <div className="rounded-[10px] border border-line bg-canvas p-3.5">
            <p className="text-base font-medium text-ink">{p.nombre}</p>
            <p className="text-[12.5px]">
              Código: {p.codigo}
              {p.categoriaNombre && ` · ${p.categoriaNombre}`}
            </p>
            <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2.5">
              <span className="text-[12.5px]">Stock total</span>
              <div className="text-right">
                <p className="font-display text-2xl text-ink">
                  {formatoCantidad(p.stockTotal, p.medida)}
                </p>
                {p.empaqueFactor && (
                  <p className="text-[12px] text-cyan-edge">
                    {equivalenteEmpaque(p.stockTotal, p.empaqueFactor, p.empaqueNombre)} (1{" "}
                    {(p.empaqueNombre || "bulto").toLowerCase()} ={" "}
                    {formatoCantidad(p.empaqueFactor, p.medida)})
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Precios */}
          <div className={`mt-2.5 grid gap-2 ${puedeCostos ? "grid-cols-2" : "grid-cols-1"}`}>
            <div className="rounded-[10px] border border-line bg-card px-3 py-2.5">
              <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Valor de venta</p>
              <p className="font-display text-lg text-ink">
                {formatoDinero(p.precioVenta)}/{p.medida === "peso" ? "kg" : "und"}
              </p>
            </div>
            {puedeCostos && (
              <div className="rounded-[10px] border border-line bg-card px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Costo promedio</p>
                <p className="font-display text-lg text-ink">
                  {formatoDinero(p.costoPromedio ?? 0)}/{p.medida === "peso" ? "kg" : "und"}
                </p>
              </div>
            )}
          </div>

          {/* Stock por almacén */}
          {almacenes.length > 0 && (
            <div className="mt-3 rounded-[10px] border border-line bg-card px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ash">
                Existencia por almacén
              </p>
              {almacenes.map((a) => (
                <div key={a.id} className="mt-1.5 flex justify-between text-[13px]">
                  <span>{a.nombre}</span>
                  <span className="font-medium text-ink">
                    {formatoCantidad(p.stockPorAlmacen[a.id] ?? 0, p.medida)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Acciones rápidas en 1 toque */}
          {puedeEditar && p.activo && (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onEntrada(p)}
                className="flex h-12 items-center justify-center gap-1.5 rounded-full border border-cyan-edge bg-cyan font-medium text-white"
              >
                <ArrowDownLeft size={18} strokeWidth={2} />
                Entrada
              </button>
              <button
                type="button"
                onClick={() => onSalida(p)}
                className="flex h-12 items-center justify-center gap-1.5 rounded-full bg-soot font-medium text-white"
              >
                <ArrowUpRight size={18} strokeWidth={2} />
                Salida
              </button>
            </div>
          )}

          {puedeEditar && (
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onEditar(p)}
                className={`${botonSecundario} flex items-center justify-center gap-1.5`}
              >
                <Pencil size={15} strokeWidth={1.7} /> Editar datos del producto
              </button>
              <button
                type="button"
                disabled={ocupado}
                onClick={alternarEstado}
                className={botonSecundario}
              >
                {p.activo ? "Desactivar producto" : "Activar producto"}
              </button>
            </div>
          )}
        </div>
      )}
    </Hoja>
  );
}

/* ───────────────────── Crear / Editar Producto ───────────────────── */

function FormularioProducto({
  abierto,
  inicial,
  categorias,
  almacenes,
  puedeCostos,
  onCerrar,
  onListo,
}: {
  abierto: boolean;
  inicial: ProductoFila | null;
  categorias: CategoriaSimple[];
  almacenes: AlmacenSimple[];
  puedeCostos: boolean;
  onCerrar: () => void;
  onListo: (msg: string) => void;
}) {
  const esEdicion = Boolean(inicial);
  const [codigo, setCodigo] = useState(inicial?.codigo ?? "");
  const [nombre, setNombre] = useState(inicial?.nombre ?? "");
  const [categoriaId, setCategoriaId] = useState(inicial?.categoriaId ?? "");
  const [medida, setMedida] = useState<Medida>(inicial?.medida ?? "unidad");
  const [tieneEmpaque, setTieneEmpaque] = useState(Boolean(inicial?.empaqueFactor));
  const [empaqueNombre, setEmpaqueNombre] = useState(inicial?.empaqueNombre ?? "Bulto");
  const [empaqueFactorTexto, setEmpaqueFactorTexto] = useState(
    inicial?.empaqueFactor ? String(deMilesimas(inicial.empaqueFactor)).replace(".", ",") : ""
  );
  const [precioVentaTexto, setPrecioVentaTexto] = useState(
    inicial?.precioVenta ? String(deDinero(inicial.precioVenta)).replace(".", ",") : ""
  );
  const [costoTexto, setCostoTexto] = useState(
    inicial?.costoPromedio ? String(deDinero(inicial.costoPromedio)).replace(".", ",") : ""
  );
  const [stockMinimoTexto, setStockMinimoTexto] = useState(
    inicial?.stockMinimo ? String(deMilesimas(inicial.stockMinimo)).replace(".", ",") : ""
  );
  const [stockInicialTexto, setStockInicialTexto] = useState("");
  const [stockInicialEnEmpaques, setStockInicialEnEmpaques] = useState(false);
  const [almacenInicialId, setAlmacenInicialId] = useState(
    almacenes.find((a) => a.activo)?.id ?? "principal"
  );
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const unidad = medida === "peso" ? "kg" : "und";
  const factorNum = leerNumero(empaqueFactorTexto);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGuardando(true);

    const payload = {
      codigo,
      nombre,
      categoriaId: categoriaId || null,
      medida,
      tieneEmpaque,
      empaqueNombre: tieneEmpaque ? empaqueNombre : null,
      empaqueFactorTexto: tieneEmpaque ? empaqueFactorTexto : null,
      precioVentaTexto,
      costoTexto: puedeCostos ? costoTexto : null,
      stockMinimoTexto,
      stockInicialTexto: esEdicion ? null : stockInicialTexto,
      stockInicialEnEmpaques: esEdicion ? false : stockInicialEnEmpaques,
      almacenInicialId: esEdicion ? null : almacenInicialId,
    };

    const res = inicial
      ? await editarProductoAction(inicial.id, payload)
      : await crearProductoAction(payload);

    setGuardando(false);
    if (!res.ok) return setError(res.mensaje);
    onListo(res.mensaje);
  }

  return (
    <Hoja
      abierto={abierto}
      onCerrar={onCerrar}
      titulo={esEdicion ? "Editar" : "Nuevo"}
      resaltado="producto"
    >
      <form onSubmit={guardar} className="mt-2 flex flex-col">
        <label htmlFor="p-codigo" className={etiqueta}>Código</label>
        <input
          id="p-codigo"
          value={codigo}
          onChange={(e) => setCodigo(e.target.value)}
          placeholder="ej. HAR-001"
          className={`${campo} uppercase placeholder:normal-case placeholder:text-ash`}
        />

        <label htmlFor="p-nombre" className={etiqueta}>Nombre del producto</label>
        <input
          id="p-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          placeholder="ej. Harina de Maíz 1 kg"
          className={`${campo} placeholder:text-ash`}
        />

        {categorias.length > 0 && (
          <>
            <label htmlFor="p-cat" className={etiqueta}>
              Categoría <span className="font-normal text-ash">opcional</span>
            </label>
            <select
              id="p-cat"
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value)}
              className={campo}
            >
              <option value="">Sin categoría</option>
              {categorias.filter((c) => c.activo || c.id === categoriaId).map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </>
        )}

        {/* Tipo de medida: Unidad o Pesable */}
        <p className={etiqueta}>¿Cómo se mide este producto?</p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMedida("unidad")}
            className={`h-11 rounded-lg border text-[13.5px] font-medium ${
              medida === "unidad" ? "border-soot bg-soot text-white" : "border-line bg-canvas text-ink"
            }`}
          >
            Por unidad (und)
          </button>
          <button
            type="button"
            onClick={() => setMedida("peso")}
            className={`h-11 rounded-lg border text-[13.5px] font-medium ${
              medida === "peso" ? "border-soot bg-soot text-white" : "border-line bg-canvas text-ink"
            }`}
          >
            Pesable (kg)
          </button>
        </div>

        {/* Configuración de Bulto / Empaque */}
        <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-[10px] border border-line bg-canvas px-3.5 py-3">
          <input
            type="checkbox"
            checked={tieneEmpaque}
            onChange={(e) => setTieneEmpaque(e.target.checked)}
            className="size-4 accent-cyan"
          />
          <span className="text-[13px] text-ink">
            También se maneja por <b>bulto / caja / saco</b>
          </span>
        </label>

        {tieneEmpaque && (
          <div className="mt-2 rounded-[10px] border border-line bg-canvas p-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="p-emp-nom" className="mb-1 block text-[12px] font-medium text-ink">
                  Nombre del empaque
                </label>
                <input
                  id="p-emp-nom"
                  value={empaqueNombre}
                  onChange={(e) => setEmpaqueNombre(e.target.value)}
                  placeholder="Bulto"
                  className={campo}
                />
              </div>
              <div>
                <label htmlFor="p-emp-fac" className="mb-1 block text-[12px] font-medium text-ink">
                  {unidad === "kg" ? "Kilos por empaque" : "Unidades por empaque"}
                </label>
                <input
                  id="p-emp-fac"
                  inputMode="decimal"
                  value={empaqueFactorTexto}
                  onChange={(e) => setEmpaqueFactorTexto(e.target.value)}
                  placeholder={unidad === "kg" ? "ej. 25" : "ej. 24"}
                  className={campo}
                />
              </div>
            </div>
            {factorNum != null && factorNum > 0 && (
              <p className="mt-2 text-[12px] text-cyan-edge">
                Conversión automática: 1 {(empaqueNombre || "bulto").toLowerCase()} ={" "}
                <b>{formatoCantidad(aMilesimas(factorNum), medida)}</b>
              </p>
            )}
          </div>
        )}

        {/* Precios */}
        <div className={`grid gap-2.5 ${puedeCostos ? "grid-cols-2" : "grid-cols-1"}`}>
          <div>
            <label htmlFor="p-venta" className={etiqueta}>Valor venta (USD/{unidad})</label>
            <input
              id="p-venta"
              inputMode="decimal"
              value={precioVentaTexto}
              onChange={(e) => setPrecioVentaTexto(e.target.value)}
              placeholder="ej. 2,50"
              className={campo}
            />
          </div>
          {puedeCostos && (
            <div>
              <label htmlFor="p-costo" className={etiqueta}>Valor compra (USD/{unidad})</label>
              <input
                id="p-costo"
                inputMode="decimal"
                value={costoTexto}
                onChange={(e) => setCostoTexto(e.target.value)}
                placeholder="ej. 1,80"
                className={campo}
              />
            </div>
          )}
        </div>

        <label htmlFor="p-min" className={etiqueta}>
          Stock mínimo ({unidad}) <span className="font-normal text-ash">para alerta</span>
        </label>
        <input
          id="p-min"
          inputMode="decimal"
          value={stockMinimoTexto}
          onChange={(e) => setStockMinimoTexto(e.target.value)}
          placeholder="ej. 10"
          className={campo}
        />

        {/* Stock inicial opcional al crear */}
        {!esEdicion && (
          <div className="mt-4 rounded-[10px] border border-line bg-canvas p-3">
            <div className="flex items-center justify-between">
              <p className="text-[12.5px] font-medium text-ink">Stock inicial (opcional)</p>
              {tieneEmpaque && factorNum != null && factorNum > 0 && (
                <div className="flex rounded-full border border-line bg-card p-0.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => setStockInicialEnEmpaques(false)}
                    className={`rounded-full px-2 py-0.5 ${!stockInicialEnEmpaques ? "bg-soot text-white" : "text-ink"}`}
                  >
                    {unidad}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStockInicialEnEmpaques(true)}
                    className={`rounded-full px-2 py-0.5 ${stockInicialEnEmpaques ? "bg-cyan text-white" : "text-ink"}`}
                  >
                    {empaqueNombre || "Bulto"}
                  </button>
                </div>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <input
                inputMode="decimal"
                value={stockInicialTexto}
                onChange={(e) => setStockInicialTexto(e.target.value)}
                placeholder={stockInicialEnEmpaques ? "ej. 5 bultos" : `ej. 20 ${unidad}`}
                className={campo}
              />
              <select
                value={almacenInicialId}
                onChange={(e) => setAlmacenInicialId(e.target.value)}
                className={campo}
              >
                {almacenes.filter((a) => a.activo).map((a) => (
                  <option key={a.id} value={a.id}>{a.nombre}</option>
                ))}
              </select>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-md border border-line bg-canvas px-3 py-2.5 text-[13px] text-ink">
            {error}
          </p>
        )}

        <button type="submit" disabled={guardando} className={`${botonPrincipal} mt-5`}>
          {guardando ? "Guardando…" : esEdicion ? "Guardar cambios" : "Crear producto"}
        </button>
      </form>
    </Hoja>
  );
}
