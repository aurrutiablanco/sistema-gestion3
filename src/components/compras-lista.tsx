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
import { formatoDinero, type Medida } from "@/lib/inventario/numeros";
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
      if (
        filtro === "saldo" &&
        (c.estado === "anulada" || c.saldoPendienteUsd <= 0)
      ) {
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

  function abrirMenu(c: CompraFila) {
    setSel(c);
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

  async function manejarProcesar() {
    if (!sel) return;
    setErrorHoja("");
    setOcupado(true);
    const res = await procesarCompraAction(sel.id);
    setOcupado(false);
    if (!res.ok) return setErrorHoja(res.mensaje);
    setSel(null);
    setAviso(res.mensaje);
    router.refresh();
  }

  async function manejarAnular() {
    if (!sel) return;
    setErrorHoja("");
    setOcupado(true);
    const res = await anularCompraAction(sel.id, motivoAnular);
    setOcupado(false);
    if (!res.ok) return setErrorHoja(res.mensaje);
    setSel(null);
    setConfirmandoAnular(false);
    setMotivoAnular("");
    setAviso(res.mensaje);
    router.refresh();
  }

  return (
    <div className="pb-24">
      {aviso && (
        <p
          role="status"
          className="mb-3 rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink"
        >
          {aviso}
        </p>
      )}

      {/* Resumen superior */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-[10px] border border-line bg-card px-3 py-2.5 shadow-card">
          <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Confirmadas</p>
          <p className="truncate font-display text-lg text-ink">
            {formatoDinero(resumen.totalConfirmadas)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setFiltro(filtro === "pendiente" ? "todas" : "pendiente")}
          className="rounded-[10px] border border-line bg-card px-3 py-2.5 text-left shadow-card"
        >
          <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Pendientes</p>
          <p
            className={`font-display text-xl ${
              resumen.pendientes > 0 ? "text-cyan-edge" : "text-ink"
            }`}
          >
            {resumen.pendientes}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setFiltro(filtro === "saldo" ? "todas" : "saldo")}
          className="rounded-[10px] border border-line bg-card px-3 py-2.5 text-left shadow-card"
        >
          <p className="text-[11px] uppercase tracking-[0.04em] text-ash">Por pagar</p>
          <p className="truncate font-display text-lg text-ink">
            {formatoDinero(resumen.saldoPorPagar)}
          </p>
        </button>
      </div>

      {/* Buscador */}
      <div className="mt-3 flex h-11 items-center gap-2.5 rounded-md border border-line-strong bg-card px-3.5 focus-within:ring-2 focus-within:ring-cyan">
        <Search size={18} className="text-ash" />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar compra, factura, proveedor o RIF"
          className="h-full flex-1 bg-transparent text-base text-ink outline-none placeholder:text-warm"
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

      {/* Filtros */}
      <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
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

      <p className="mt-2.5 text-[12.5px]">
        {filtradas.length} {filtradas.length === 1 ? "compra" : "compras"} · toca{" "}
        <b className="text-ink">⋯</b> para ver monto Bs, formato factura o exportar
      </p>

      {/* Lista de compras */}
      <ul className="mt-2 rounded-[10px] border border-line bg-card px-3.5 shadow-card">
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

            {/* Botón "..." solicitado */}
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

      {/* Botón flotante + Nueva compra */}
      {puedeEditar && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md justify-end px-4">
          <Link
            href="/compras/nueva"
            className="pointer-events-auto flex h-12 items-center gap-2 rounded-full border border-cyan-edge bg-cyan px-5 font-medium text-white shadow-float"
          >
            <Plus size={18} strokeWidth={2.2} />
            Nueva compra
          </Link>
        </div>
      )}

      {/* HOJA INFERIOR DEL MENÚ "..." (exacta al Mockup 4) */}
      <div
        onClick={cerrarMenu}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/25 backdrop-blur-[3px] transition-opacity duration-300 ${
          sel ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label="Opciones de compra"
        inert={!sel}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] max-w-md flex-col rounded-t-2xl border-t border-line bg-card transition-transform duration-300 ${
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
            {/* Resumen financiero 3 columnas: Monto $, Tasa día, Monto Bs */}
            <div className="grid grid-cols-3 divide-x divide-line rounded-[12px] border border-line bg-canvas py-3 text-center">
              <div className="px-2">
                <p className="text-[11px] text-ash">Monto $</p>
                <p className="mt-0.5 truncate font-display text-[15px] text-ink">
                  {formatoDinero(sel.total)}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[11px] text-ash">Tasa día</p>
                <p className="mt-0.5 truncate font-display text-[15px] text-ink">
                  {formatoTasa(sel.tasaCambio)}
                </p>
              </div>
              <div className="px-2">
                <p className="text-[11px] text-ash">Monto Bs</p>
                <p className="mt-0.5 truncate font-display text-[15px] text-cyan-edge">
                  {sel.montoBs > 0 ? formatoBs(sel.montoBs) : "—"}
                </p>
              </div>
            </div>

            {/* Línea de pago / abono / saldo + fechas */}
            <p className="mt-2.5 text-center text-[12px] text-warm">
              Pago: <b className="text-ink">{MONEDAS_LABEL[sel.monedaPago]}</b>
              {" · "}
              {sel.estadoPago === "pagado"
                ? "Pagada completa"
                : sel.estadoPago === "abonado"
                  ? `Abonado ${formatoMoneda(sel.montoPagado, sel.monedaPago)} · Saldo ${formatoDinero(sel.saldoPendienteUsd)}`
                  : `Saldo pendiente ${formatoDinero(sel.saldoPendienteUsd)}`}
            </p>
            <p className="mt-0.5 text-center text-[11.5px] text-ash">
              Fact: {sel.fechaTexto} · Reg: {sel.fechaRegistroTexto} · {sel.almacenNombre}
            </p>

            {(sel.observacionFinal || sel.descripcion) && (
              <p className="mt-2.5 rounded-lg border border-line bg-canvas px-3 py-2 text-[12px] text-ink">
                {sel.observacionFinal || sel.descripcion}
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

            {/* Acciones del menú "..." */}
            <div className="mt-4 space-y-2.5">
              {!confirmandoAnular ? (
                <>
                  <Link
                    href={`/compras/${sel.id}/factura`}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan font-medium text-white"
                  >
                    <FileText size={17} />
                    Ver formato factura de compra
                  </Link>

                  <button
                    type="button"
                    onClick={() => descargarCsvCompra(sel)}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-card text-[13.5px] font-medium text-ink"
                  >
                    <Download size={16} />
                    Exportar (Excel CSV)
                  </button>

                  {sel.estado === "pendiente" && puedeEditar && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={manejarProcesar}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-soot text-[13.5px] font-medium text-white disabled:opacity-60"
                    >
                      <CheckCircle2 size={16} />
                      {ocupado ? "Procesando…" : "Confirmar e ingresar a stock"}
                    </button>
                  )}

                  {esAdmin && sel.estado !== "anulada" && (
                    <Link
                      href={`/compras/${sel.id}/editar`}
                      className="flex h-11 w-full items-center justify-between rounded-full border border-line-strong bg-card px-4 text-[13.5px] font-medium text-ink"
                    >
                      <span className="flex items-center gap-2">
                        <Pencil size={15} />
                        Editar factura
                      </span>
                      <span className="rounded-full bg-soot px-2.5 py-0.5 text-[11px] text-white">
                        Solo Admin
                      </span>
                    </Link>
                  )}

                  {puedeEditar && sel.estado !== "anulada" && (
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => {
                        setErrorHoja("");
                        setConfirmandoAnular(true);
                      }}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-card text-[13.5px] text-warm hover:text-ink"
                    >
                      <RotateCcw size={15} />
                      Anular compra
                    </button>
                  )}
                </>
              ) : (
                <div className="rounded-[10px] border border-line-strong bg-canvas p-3.5">
                  <p className="text-[13px] text-ink">
                    {sel.estado === "confirmada"
                      ? "Al anular esta compra se revertirán automáticamente las entradas de stock en Inventario."
                      : "¿Seguro que deseas anular esta compra pendiente?"}
                  </p>
                  <label
                    htmlFor="motivo-anular-compra"
                    className="mb-1 mt-2.5 block text-[12px] font-medium text-ink"
                  >
                    Motivo <span className="font-normal text-ash">opcional</span>
                  </label>
                  <input
                    id="motivo-anular-compra"
                    value={motivoAnular}
                    onChange={(e) => setMotivoAnular(e.target.value)}
                    placeholder="ej. Factura duplicada o error en precios"
                    className="h-10 w-full rounded-md border border-line-strong bg-card px-3 text-[14px] text-ink outline-none focus:ring-2 focus:ring-cyan"
                  />
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => setConfirmandoAnular(false)}
                      className="h-10 flex-1 rounded-full border border-line bg-card text-[13px] text-ink"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={manejarAnular}
                      className="h-10 flex-[1.3] rounded-full bg-soot text-[13px] font-medium text-white disabled:opacity-60"
                    >
                      {ocupado ? "Anulando…" : "Sí, anular compra"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
