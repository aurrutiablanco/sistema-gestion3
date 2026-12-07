"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";
import { formatoCantidad, formatoDinero, type Medida } from "@/lib/inventario/numeros";
import {
  ESTADO_PAGO_LABEL,
  MONEDAS_LABEL,
  formatoBs,
  formatoMoneda,
  formatoTasa,
  type EstadoPago,
  type MonedaPago,
} from "@/lib/compras/formato";
import { descargarCsvCompra } from "@/lib/compras/exportar";
import { tiempoRelativo } from "@/lib/tiempo";
import {
  anularCompraAction,
  procesarCompraAction,
} from "@/app/(app)/compras/actions";

export type CompraItemFila = {
  id: string;
  renglon: number;
  productoCodigo: string;
  productoNombre: string;
  medida: Medida;
  almacenNombre: string;
  cantidad: number;
  cantidadIngresada: number;
  enEmpaques: boolean;
  empaqueNombre: string | null;
  costoUnitario: number;
  descuentoPct: number;
  ivaPct: number;
  neto: number;
  ivaMonto: number;
};

export type CompraFila = {
  id: string;
  numero: string;
  numeroFactura: string | null;
  fechaTexto: string;
  fechaRegistroTexto: string;
  creadoMs: number;
  condicionPago: "contado" | "credito";
  estado: "pendiente" | "confirmada" | "anulada";
  proveedorCodigo: string | null;
  proveedorRif: string | null;
  proveedorNombre: string;
  almacenNombre: string;
  descripcion: string | null;
  observacionFinal: string | null;
  subtotal: number;
  descuentoPct: number;
  descuentoMonto: number;
  recargoMonto: number;
  ivaMonto: number;
  total: number;
  tasaCambio: number;
  montoBs: number;
  monedaPago: MonedaPago;
  estadoPago: EstadoPago;
  montoPagado: number;
  montoPagadoUsd: number;
  saldoPendienteUsd: number;
  usuarioNombre: string | null;
  items: CompraItemFila[];
};

const FILTROS = [
  { clave: "todas", nombre: "Todas" },
  { clave: "confirmada", nombre: "Confirmadas" },
  { clave: "pendiente", nombre: "Pendientes" },
  { clave: "saldo", nombre: "Con saldo" },
  { clave: "anulada", nombre: "Anuladas" },
] as const;

function etiquetaEstado(estado: CompraFila["estado"]) {
  if (estado === "confirmada") return "Confirmada";
  if (estado === "pendiente") return "Pendiente";
  return "Anulada";
}

function claseBadgeEstado(estado: CompraFila["estado"]) {
  if (estado === "confirmada") return "border-cyan-edge/40 bg-wash/60 text-cyan-edge";
  if (estado === "pendiente") return "border-line-strong bg-canvas text-ink";
  return "border-line bg-canvas text-ash line-through";
}

export function ComprasLista({
  compras,
  puedeEditar,
  esAdmin,
  ahora,
}: {
  compras: CompraFila[];
  puedeEditar: boolean;
  esAdmin: boolean;
  ahora: number;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["clave"]>("todas");
  const [aviso, setAviso] = useState("");
  const [sel, setSel] = useState<CompraFila | null>(null);
  const [selDesktopId, setSelDesktopId] = useState<string | null>(compras[0]?.id ?? null);
  const [confirmandoAnular, setConfirmandoAnular] = useState(false);
  const [motivoAnular, setMotivoAnular] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [errorHoja, setErrorHoja] = useState("");

  const resumen = useMemo(() => {
    let totalConfirmadas = 0;
    let pendientes = 0;
    let saldoPorPagar = 0;
    for (const c of compras) {
      if (c.estado === "confirmada") {
        totalConfirmadas += c.total;
        saldoPorPagar += c.saldoPendienteUsd;
      } else if (c.estado === "pendiente") {
        pendientes++;
      }
    }
    return { totalConfirmadas, pendientes, saldoPorPagar };
  }, [compras]);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return compras.filter((c) => {
      if (filtro === "confirmada" && c.estado !== "confirmada") return false;
      if (filtro === "pendiente" && c.estado !== "pendiente") return false;
      if (filtro === "anulada" && c.estado !== "anulada") return false;
      if (filtro === "saldo" && (c.estado === "anulada" || c.saldoPendienteUsd <= 0)) {
        return false;
      }
      if (!q) return true;
      return (
        c.numero.toLowerCase().includes(q) ||
        (c.numeroFactura ?? "").toLowerCase().includes(q) ||
        c.proveedorNombre.toLowerCase().includes(q) ||
        (c.proveedorCodigo ?? "").toLowerCase().includes(q) ||
        (c.proveedorRif ?? "").toLowerCase().includes(q) ||
        (c.descripcion ?? "").toLowerCase().includes(q)
      );
    });
  }, [busqueda, filtro, compras]);

  const selDesktop = useMemo(
    () => filtradas.find((c) => c.id === selDesktopId) ?? filtradas[0] ?? null,
    [filtradas, selDesktopId]
  );

  function abrirMenu(c: CompraFila) {
    setSel(c);
    setConfirmandoAnular(false);
    setMotivoAnular("");
    setErrorHoja("");
  }

  function seleccionarDesktop(c: CompraFila) {
    setSelDesktopId(c.id);
    setConfirmandoAnular(false);
    setMotivoAnular("");
    setErrorHoja("");
  }

  function cerrarMenu() {
    if (ocupado) return;
    setSel(null);
    setConfirmandoAnular(false);
    setMotivoAnular("");
    setErrorHoja("");
  }

  async function manejarProcesar(doc: CompraFila) {
    setErrorHoja("");
    setOcupado(true);
    const res = await procesarCompraAction(doc.id);
    setOcupado(false);
    if (!res.ok) return setErrorHoja(res.mensaje);
    setSel(null);
    setAviso(res.mensaje);
    router.refresh();
  }

  async function manejarAnular(doc: CompraFila) {
    setErrorHoja("");
    setOcupado(true);
    const res = await anularCompraAction(doc.id, motivoAnular);
    setOcupado(false);
    if (!res.ok) return setErrorHoja(res.mensaje);
    setSel(null);
    setConfirmandoAnular(false);
    setMotivoAnular("");
    setAviso(res.mensaje);
    router.refresh();
  }

  function renderPanelDetalle(doc: CompraFila) {
    return (
      <>
        {/* Resumen financiero 3 columnas: Monto $, Tasa día, Monto Bs */}
        <div className="grid grid-cols-3 divide-x divide-line rounded-[12px] border border-line-strong bg-canvas py-3 text-center">
          <div className="px-2">
            <p className="text-[11px] font-bold uppercase text-ink">Monto $</p>
            <p className="mt-0.5 truncate font-display text-[15px] font-semibold text-ink">
              {formatoDinero(doc.total)}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[11px] font-bold uppercase text-ink">Tasa día</p>
            <p className="mt-0.5 truncate font-display text-[15px] font-semibold text-ink">
              {formatoTasa(doc.tasaCambio)}
            </p>
          </div>
          <div className="px-2">
            <p className="text-[11px] font-bold uppercase text-ink">Monto Bs</p>
            <p className="mt-0.5 truncate font-display text-[15px] font-semibold text-cyan-edge">
              {doc.montoBs > 0 ? formatoBs(doc.montoBs) : "—"}
            </p>
          </div>
        </div>

        {/* Pago / abono / saldo + fechas */}
        <p className="mt-2.5 text-center text-[12px] text-warm">
          Pago: <b className="text-ink">{MONEDAS_LABEL[doc.monedaPago]}</b>
          {" · "}
          {doc.estadoPago === "pagado"
            ? "Pagada completa"
            : doc.estadoPago === "abonado"
              ? `Abonado ${formatoMoneda(doc.montoPagado, doc.monedaPago)} · Saldo ${formatoDinero(doc.saldoPendienteUsd)}`
              : `Saldo pendiente ${formatoDinero(doc.saldoPendienteUsd)}`}
        </p>
        <p className="mt-0.5 text-center text-[11.5px] text-ash">
          Fact: {doc.fechaTexto} · Reg: {doc.fechaRegistroTexto} · {doc.almacenNombre}
        </p>

        {/* Vista rápida de artículos */}
        {doc.items.length > 0 && (
          <div className="mt-3 rounded-[10px] border border-line bg-canvas px-3 py-2 text-[12px]">
            <p className="font-medium text-ink">
              {doc.items.length} {doc.items.length === 1 ? "artículo" : "artículos"}
            </p>
            <p className="mt-0.5 line-clamp-2 text-warm">
              {doc.items
                .map((it) => `${it.productoNombre} (${formatoCantidad(it.cantidad, it.medida)})`)
                .join(" · ")}
            </p>
          </div>
        )}

        {(doc.observacionFinal || doc.descripcion) && (
          <p className="mt-2.5 rounded-lg border border-line bg-canvas px-3 py-2 text-[12px] text-ink">
            {doc.observacionFinal || doc.descripcion}
          </p>
        )}

        {errorHoja && (
          <p
            role="alert"
            className="mt-3 rounded-md border border-line-strong bg-canvas px-3 py-2 text-[13px] text-ink"
          >
            {errorHoja}
          </p>
        )}

        {/* Acciones */}
        <div className="mt-4 space-y-2">
          {!confirmandoAnular ? (
            <>
              <Link
                href={`/compras/${doc.id}/factura`}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan text-[13.5px] font-medium text-white"
              >
                <FileText size={16} />
                Ver formato factura de compra
              </Link>

              <button
                type="button"
                onClick={() => descargarCsvCompra(doc)}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-card text-[13px] font-medium text-ink hover:border-ink"
              >
                <Download size={15} />
                Exportar (Excel CSV)
              </button>

              {doc.estado === "pendiente" && puedeEditar && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => manejarProcesar(doc)}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-full bg-soot text-[13px] font-medium text-white disabled:opacity-60"
                >
                  <CheckCircle2 size={15} />
                  {ocupado ? "Procesando…" : "Confirmar e ingresar a stock"}
                </button>
              )}

              {esAdmin && doc.estado !== "anulada" && (
                <Link
                  href={`/compras/${doc.id}/editar`}
                  className="flex h-10 w-full items-center justify-between rounded-full border border-line-strong bg-card px-4 text-[13px] font-medium text-ink hover:border-ink"
                >
                  <span className="flex items-center gap-2">
                    <Pencil size={14} />
                    Editar factura
                  </span>
                  <span className="rounded-full bg-soot px-2.5 py-0.5 text-[10.5px] text-white">
                    Solo Admin
                  </span>
                </Link>
              )}

              {puedeEditar && doc.estado !== "anulada" && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => {
                    setErrorHoja("");
                    setConfirmandoAnular(true);
                  }}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-line bg-card text-[13px] text-warm hover:text-ink"
                >
                  <RotateCcw size={14} />
                  Anular compra
                </button>
              )}
            </>
          ) : (
            <div className="rounded-[10px] border border-line-strong bg-canvas p-3.5">
              <p className="text-[12.5px] text-ink">
                {doc.estado === "confirmada"
                  ? "Al anular esta compra se revertirán automáticamente las entradas de stock en Inventario."
                  : "¿Seguro que deseas anular esta compra pendiente?"}
              </p>
              <label
                htmlFor="motivo-anular-compra"
                className="mb-1 mt-2 block text-[12px] font-medium text-ink"
              >
                Motivo <span className="font-normal text-ash">opcional</span>
              </label>
              <input
                id="motivo-anular-compra"
                value={motivoAnular}
                onChange={(e) => setMotivoAnular(e.target.value)}
                placeholder="ej. Factura duplicada o error en precios"
                className="h-10 w-full rounded-md border border-line-strong bg-card px-3 text-[13.5px] text-ink outline-none focus:ring-2 focus:ring-cyan"
              />
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => setConfirmandoAnular(false)}
                  className="h-9 flex-1 rounded-full border border-line bg-card text-[12.5px] text-ink"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => manejarAnular(doc)}
                  className="h-9 flex-[1.3] rounded-full bg-soot text-[12.5px] font-medium text-white disabled:opacity-60"
                >
                  {ocupado ? "Anulando…" : "Sí, anular"}
                </button>
              </div>
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <div className="pb-24 lg:pb-8">
      {aviso && (
        <p
          role="status"
          className="mb-3 rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink"
        >
          {aviso}
        </p>
      )}

      {/* Barra de búsqueda y filtros en 1 fila en PC */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="flex h-11 flex-1 items-center gap-2.5 rounded-md border border-line-strong bg-card px-3.5 focus-within:ring-2 focus-within:ring-cyan lg:h-10 lg:max-w-md">
          <Search size={18} className="text-ash" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar compra, factura, proveedor o RIF"
            className="h-full flex-1 bg-transparent text-base text-ink outline-none placeholder:text-warm lg:text-[14px]"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda("")}
              aria-label="Limpiar búsqueda"
              className="text-ash hover:text-ink"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {FILTROS.map((f) => (
            <button
              key={f.clave}
              type="button"
              onClick={() => setFiltro(f.clave)}
              className={`h-8 shrink-0 rounded-full border px-3 text-[12.5px] ${
                filtro === f.clave
                  ? "border-soot bg-soot text-white"
                  : "border-line bg-card text-ink"
              }`}
            >
              {f.nombre}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="mt-3 grid grid-cols-3 gap-2 lg:max-w-2xl lg:gap-3">
        <div className="rounded-[10px] border border-line-strong bg-card px-3 py-2.5 shadow-card">
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-ink">Confirmadas</p>
          <p className="truncate font-display text-lg font-semibold text-ink lg:text-xl">
            {formatoDinero(resumen.totalConfirmadas)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFiltro(filtro === "pendiente" ? "todas" : "pendiente")}
          className="rounded-[10px] border border-line-strong bg-card px-3 py-2.5 text-left shadow-card"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-ink">Pendientes</p>
          <p
            className={`font-display text-xl font-semibold ${
              resumen.pendientes > 0 ? "text-cyan-edge" : "text-ink"
            }`}
          >
            {resumen.pendientes}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setFiltro(filtro === "saldo" ? "todas" : "saldo")}
          className="rounded-[10px] border border-line-strong bg-card px-3 py-2.5 text-left shadow-card"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.04em] text-ink">Por pagar</p>
          <p className="truncate font-display text-lg font-semibold text-ink lg:text-xl">
            {formatoDinero(resumen.saldoPorPagar)}
          </p>
        </button>
      </div>

      <p className="mt-2.5 text-[12.5px] font-medium text-warm">
        {filtradas.length} {filtradas.length === 1 ? "compra" : "compras"}
      </p>

      {/* LISTA MÓVIL (< lg) */}
      <ul className="mt-2 rounded-[10px] border border-line bg-card px-3.5 shadow-card lg:hidden">
        {filtradas.map((c) => (
          <li
            key={c.id}
            className="flex items-center gap-2.5 border-b border-line py-3 last:border-b-0"
          >
            <button
              type="button"
              onClick={() => abrirMenu(c)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-full border ${
                  c.estado === "confirmada"
                    ? "border-cyan-edge/40 bg-wash/40 text-cyan-edge"
                    : c.estado === "pendiente"
                      ? "border-line-strong bg-canvas text-ink"
                      : "border-line bg-canvas text-ash"
                }`}
              >
                {c.estado === "confirmada" ? (
                  <CheckCircle2 size={17} strokeWidth={1.7} />
                ) : c.estado === "pendiente" ? (
                  <Clock size={17} strokeWidth={1.7} />
                ) : (
                  <ShoppingBag size={17} strokeWidth={1.7} />
                )}
              </span>

              <div className="min-w-0 flex-1">
                <p
                  className={`truncate font-medium ${
                    c.estado === "anulada" ? "text-ash line-through" : "text-ink"
                  }`}
                >
                  {c.proveedorNombre}
                </p>
                <p className="mt-0.5 truncate text-[12px]">
                  <span className="font-mono font-medium text-ink">{c.numero}</span>
                  {c.numeroFactura ? ` · Fact. ${c.numeroFactura}` : ""}
                  {` · ${c.fechaTexto}`}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full border px-2 text-[10.5px] font-medium ${claseBadgeEstado(
                      c.estado
                    )}`}
                  >
                    {etiquetaEstado(c.estado)}
                  </span>
                  {c.estado !== "anulada" && (
                    <span className="rounded-full border border-line bg-canvas px-2 text-[10.5px] text-warm">
                      {ESTADO_PAGO_LABEL[c.estadoPago]} · {c.monedaPago}
                    </span>
                  )}
                </div>
              </div>

              <div className="shrink-0 text-right">
                <p
                  className={`font-display text-base ${
                    c.estado === "anulada" ? "text-ash line-through" : "text-ink"
                  }`}
                >
                  {formatoDinero(c.total)}
                </p>
                {c.montoBs > 0 ? (
                  <p className="text-[11px] font-medium text-cyan-edge">
                    {formatoBs(c.montoBs)}
                  </p>
                ) : (
                  <p className="text-[11px] text-ash">{tiempoRelativo(c.creadoMs, ahora)}</p>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={() => abrirMenu(c)}
              aria-label={`Opciones de ${c.numero}`}
              className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-canvas text-ink hover:border-cyan-edge"
            >
              <MoreHorizontal size={17} />
            </button>
          </li>
        ))}

        {filtradas.length === 0 && (
          <li className="py-8 text-center text-[13px]">
            {compras.length === 0
              ? "Todavía no hay compras registradas."
              : "No hay compras que coincidan con tu búsqueda."}
          </li>
        )}
      </ul>

      {/* VISTA DESKTOP MASTER-DETAIL (lg+) */}
      <div className="mt-2 hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-5">
        <div className="overflow-hidden rounded-[12px] border border-line-strong bg-card shadow-card lg:col-span-8">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-line-strong bg-canvas text-[11.5px] font-bold uppercase tracking-[0.04em] text-ink">
              <tr>
                <th className="px-4 py-3 font-bold">Doc. / Fact.</th>
                <th className="px-4 py-3 font-bold">Proveedor</th>
                <th className="px-4 py-3 font-bold">Fecha</th>
                <th className="px-4 py-3 font-bold">Estatus / Pago</th>
                <th className="px-4 py-3 text-right font-bold">Total $ / Bs</th>
                <th className="px-3 py-3 text-right font-bold">⋯</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtradas.map((c) => {
                const activa = selDesktop?.id === c.id;
                return (
                  <tr
                    key={c.id}
                    onClick={() => seleccionarDesktop(c)}
                    className={`cursor-pointer transition-colors ${
                      activa ? "bg-wash/45" : "hover:bg-canvas"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <p className="font-mono text-[12.5px] font-semibold text-ink">
                        {c.numero}
                      </p>
                      {c.numeroFactura && (
                        <p className="font-mono text-[11px] text-ash">{c.numeroFactura}</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p
                        className={`font-medium ${
                          c.estado === "anulada" ? "text-ash line-through" : "text-ink"
                        }`}
                      >
                        {c.proveedorNombre}
                      </p>
                      {c.proveedorRif && (
                        <p className="text-[11px] text-ash">{c.proveedorRif}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-warm">{c.fechaTexto}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${claseBadgeEstado(
                            c.estado
                          )}`}
                        >
                          {etiquetaEstado(c.estado)}
                        </span>
                        {c.estado !== "anulada" && (
                          <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[11px] text-warm">
                            {ESTADO_PAGO_LABEL[c.estadoPago]} {c.monedaPago}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <p
                        className={`font-display text-[15px] ${
                          c.estado === "anulada" ? "text-ash line-through" : "text-ink"
                        }`}
                      >
                        {formatoDinero(c.total)}
                      </p>
                      {c.montoBs > 0 && (
                        <p className="text-[11.5px] font-medium text-cyan-edge">
                          {formatoBs(c.montoBs)}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <span className="inline-grid size-8 place-items-center rounded-full border border-line bg-card text-ink">
                        <MoreHorizontal size={15} />
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filtradas.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[13px] text-warm">
                    No hay compras que coincidan con tu búsqueda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Panel derecho fijo con la compra seleccionada */}
        <aside className="sticky top-20 rounded-[12px] border border-line bg-card p-5 shadow-card lg:col-span-4">
          {selDesktop ? (
            <div>
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate font-display text-xl text-ink">
                      {selDesktop.numero}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 text-[11px] font-medium ${claseBadgeEstado(
                        selDesktop.estado
                      )}`}
                    >
                      {etiquetaEstado(selDesktop.estado)}
                    </span>
                  </div>
                  <p className="truncate text-[12.5px] text-warm">
                    {selDesktop.proveedorNombre}
                    {selDesktop.numeroFactura ? ` · Fact. ${selDesktop.numeroFactura}` : ""}
                  </p>
                </div>
              </div>
              {renderPanelDetalle(selDesktop)}
            </div>
          ) : (
            <p className="py-10 text-center text-[13px] text-ash">
              Selecciona una compra de la tabla para ver su detalle.
            </p>
          )}
        </aside>
      </div>

      {/* Botón flotante + Nueva compra (solo móvil) */}
      {puedeEditar && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md justify-end px-4 lg:hidden">
          <Link
            href="/compras/nueva"
            className="pointer-events-auto flex h-12 items-center gap-2 rounded-full border border-cyan-edge bg-cyan px-5 font-medium text-white shadow-float"
          >
            <Plus size={18} strokeWidth={2.2} />
            Nueva compra
          </Link>
        </div>
      )}

      {/* HOJA INFERIOR DEL MENÚ "..." (solo móvil) */}
      <div
        onClick={cerrarMenu}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/25 backdrop-blur-[3px] transition-opacity duration-300 lg:hidden ${
          sel ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label="Opciones de compra"
        inert={!sel}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] max-w-md flex-col rounded-t-2xl border-t border-line bg-card transition-transform duration-300 lg:hidden ${
          sel ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="px-5 pb-3 pt-2">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong" />
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate font-display text-[22px] tracking-[-0.02em] text-ink">
                  {sel?.numero ?? ""}
                </h2>
                {sel && (
                  <span
                    className={`rounded-full border px-2.5 text-[11px] font-medium ${claseBadgeEstado(
                      sel.estado
                    )}`}
                  >
                    {etiquetaEstado(sel.estado)}
                  </span>
                )}
              </div>
              <p className="truncate text-[13px] text-warm">
                {sel?.proveedorNombre}
                {sel?.numeroFactura ? ` · Fact. ${sel.numeroFactura}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={cerrarMenu}
              aria-label="Cerrar"
              className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-ink"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>
        </div>

        {sel && (
          <div className="flex-1 overflow-y-auto px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {renderPanelDetalle(sel)}
          </div>
        )}
      </div>
    </div>
  );
}
