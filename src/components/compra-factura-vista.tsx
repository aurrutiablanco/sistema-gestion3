"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Printer,
} from "lucide-react";
import {
  deMilesimas,
  formatoCantidad,
  formatoDinero,
} from "@/lib/inventario/numeros";
import {
  ESTADO_PAGO_LABEL,
  MONEDAS_LABEL,
  calcularMontoBs,
  formatoBs,
  formatoMoneda,
  formatoTasa,
} from "@/lib/compras/formato";
import {
  descargarCsvCompra,
  type CompraExportable,
} from "@/lib/compras/exportar";

type NavRef = { id: string; numero: string } | null;

type Props = {
  compra: CompraExportable & {
    id: string;
    proveedorTelefono: string | null;
    proveedorDireccion: string | null;
  };
  esAdmin: boolean;
  anterior?: NavRef;
  siguiente?: NavRef;
  posicion?: { actual: number; total: number } | null;
};

export function CompraFacturaVista({
  compra: c,
  esAdmin,
  anterior = null,
  siguiente = null,
  posicion = null,
}: Props) {
  const estadoTexto =
    c.estado === "confirmada"
      ? "CONFIRMADA"
      : c.estado === "pendiente"
        ? "PENDIENTE"
        : "ANULADA";

  const saldoBs =
    c.tasaCambio > 0 && c.saldoPendienteUsd > 0
      ? calcularMontoBs(c.saldoPendienteUsd, c.tasaCambio)
      : 0;

  return (
    <div className="mx-auto pb-12 lg:max-w-4xl">
      {/* Barra superior de acciones y navegación (oculta al imprimir) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-1.5">
          <Link
            href="/compras"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-card px-3 text-[12.5px] font-semibold text-ink hover:bg-canvas"
          >
            <ArrowLeft size={14} />
            Compras
          </Link>

          <div className="flex items-center gap-0.5 rounded-md border border-line-strong bg-card p-0.5">
            {anterior ? (
              <Link
                href={`/compras/${anterior.id}/factura`}
                title={`Anterior: ${anterior.numero}`}
                className="flex h-7 w-7 items-center justify-center rounded text-ink hover:bg-canvas"
              >
                <ChevronLeft size={15} />
              </Link>
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded text-line-strong">
                <ChevronLeft size={15} />
              </span>
            )}
            {posicion && (
              <span className="px-2 font-mono text-[11.5px] font-bold text-ink">
                {posicion.actual}/{posicion.total}
              </span>
            )}
            {siguiente ? (
              <Link
                href={`/compras/${siguiente.id}/factura`}
                title={`Siguiente: ${siguiente.numero}`}
                className="flex h-7 w-7 items-center justify-center rounded text-ink hover:bg-canvas"
              >
                <ChevronRight size={15} />
              </Link>
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded text-line-strong">
                <ChevronRight size={15} />
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {esAdmin && c.estado !== "anulada" && (
            <Link
              href={`/compras/${c.id}/editar`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-card px-3 text-[12px] font-semibold text-ink hover:bg-canvas"
            >
              <Pencil size={13} />
              Editar
            </Link>
          )}
          <button
            type="button"
            onClick={() => descargarCsvCompra(c)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-card px-3 text-[12px] font-semibold text-ink hover:bg-canvas"
          >
            <Download size={14} />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-cyan-edge bg-cyan px-3.5 text-[12px] font-bold text-white"
          >
            <Printer size={14} />
            PDF / Imprimir
          </button>
        </div>
      </div>

      {/* ═══════════════ DOCUMENTO FORMAL FACTURA DE COMPRA ═══════════════ */}
      <article className="border-2 border-ink bg-white p-4 text-ink shadow-card sm:p-6 print:border print:p-4 print:shadow-none">
        {/* Cabecera superior: Empresa + Recuadro formal de documento */}
        <div className="flex flex-col justify-between gap-4 pb-4 sm:flex-row sm:items-start">
          <div>
            <p className="font-display text-lg font-bold tracking-[-0.02em] text-ink sm:text-xl">
              SISTEMA DE GESTIÓN ERP
            </p>
            <p className="mt-0.5 text-[12px] font-semibold text-ink">
              Almacén: <span className="font-normal">{c.almacenNombre}</span>
            </p>
            <p className="text-[12px] font-semibold text-ink">
              Registrado por:{" "}
              <span className="font-normal">{c.usuarioNombre ?? "Sistema"}</span>
            </p>
          </div>

          <div className="min-w-[230px] border-2 border-ink px-4 py-2.5 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-ink">
              Factura de Compra
            </p>
            <p className="mt-1 font-mono text-[17px] font-bold tracking-tight text-ink">
              {c.numero}
            </p>
            <p className="mt-0.5 font-mono text-[12px] font-semibold text-ink">
              Fact. Prov.: {c.numeroFactura || "S/N"}
            </p>
            <p
              className={`mt-1 inline-block border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${
                c.estado === "confirmada"
                  ? "border-ink bg-ink text-white"
                  : c.estado === "pendiente"
                    ? "border-ink bg-white text-ink"
                    : "border-line-strong bg-canvas text-warm line-through"
              }`}
            >
              {estadoTexto}
            </p>
          </div>
        </div>

        {/* Cuadrícula de datos del proveedor y documento */}
        <div className="overflow-x-auto border border-ink text-[12px]">
          <table className="w-full border-collapse">
            <tbody>
              <tr className="border-b border-ink">
                <th className="w-28 border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  R.I.F.
                </th>
                <td className="border-r border-ink px-2.5 py-1.5 font-mono font-semibold text-ink">
                  {c.proveedorRif || "—"}
                </td>
                <th className="w-24 border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Moneda
                </th>
                <td className="border-r border-ink px-2.5 py-1.5 font-semibold text-ink">
                  {MONEDAS_LABEL[c.monedaPago]}
                </td>
                <th className="w-32 border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Fecha Emisión
                </th>
                <td className="px-2.5 py-1.5 font-mono font-semibold text-ink">
                  {c.fechaTexto}
                </td>
              </tr>
              <tr className="border-b border-ink">
                <th className="border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Proveedor
                </th>
                <td colSpan={3} className="border-r border-ink px-2.5 py-1.5 font-bold text-ink">
                  {c.proveedorNombre}
                </td>
                <th className="border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Condición
                </th>
                <td className="px-2.5 py-1.5 font-semibold text-ink">
                  {c.condicionPago === "credito" ? "Crédito" : "Contado"}
                </td>
              </tr>
              <tr className="border-b border-ink">
                <th className="border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Cód. Prov.
                </th>
                <td className="border-r border-ink px-2.5 py-1.5 font-mono font-semibold text-ink">
                  {c.proveedorCodigo || "—"}
                </td>
                <th className="border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Teléfono
                </th>
                <td className="border-r border-ink px-2.5 py-1.5 text-ink">
                  {c.proveedorTelefono || "—"}
                </td>
                <th className="border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Fecha Registro
                </th>
                <td className="px-2.5 py-1.5 font-mono text-[11.5px] text-ink">
                  {c.fechaRegistroTexto}
                </td>
              </tr>
              <tr>
                <th className="border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Dirección
                </th>
                <td colSpan={3} className="border-r border-ink px-2.5 py-1.5 text-ink">
                  {c.proveedorDireccion || "—"}
                </td>
                <th className="border-r border-ink bg-canvas px-2.5 py-1.5 text-left text-[11px] font-bold uppercase text-ink">
                  Tasa del día
                </th>
                <td className="px-2.5 py-1.5 font-mono font-semibold text-ink">
                  {c.tasaCambio > 0 ? formatoTasa(c.tasaCambio) : "—"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Tabla formal de detalle de productos con cuadrícula completa */}
        <div className="mt-4 overflow-x-auto border border-ink">
          <table className="w-full border-collapse text-left text-[12px]">
            <thead>
              <tr className="border-b border-ink bg-canvas text-[10.5px] font-bold uppercase tracking-[0.03em] text-ink">
                <th className="w-10 border-r border-ink px-2 py-2 text-center">Ítem</th>
                <th className="w-24 border-r border-ink px-2 py-2">Código</th>
                <th className="border-r border-ink px-2 py-2">Descripción</th>
                <th className="w-16 border-r border-ink px-2 py-2 text-right">Cant.</th>
                <th className="w-20 border-r border-ink px-2 py-2">Magnitud</th>
                <th className="w-20 border-r border-ink px-2 py-2 text-right">Neto</th>
                <th className="w-24 border-r border-ink px-2 py-2 text-right">Costo Unit.</th>
                <th className="w-14 border-r border-ink px-2 py-2 text-right">Desc.</th>
                <th className="w-14 border-r border-ink px-2 py-2 text-center">I.V.A.</th>
                <th className="w-24 px-2 py-2 text-right">Total Línea</th>
              </tr>
            </thead>
            <tbody>
              {c.items.map((it) => {
                const mag = it.enEmpaques
                  ? it.empaqueNombre || "Bulto"
                  : it.medida === "peso"
                    ? "kg"
                    : "und";
                const totalLinea = it.neto + it.ivaMonto;
                return (
                  <tr
                    key={`${it.renglon}-${it.productoCodigo}`}
                    className="border-b border-line-strong last:border-b-0"
                  >
                    <td className="border-r border-ink px-2 py-2 text-center font-mono font-semibold">
                      {it.renglon}
                    </td>
                    <td className="border-r border-ink px-2 py-2 font-mono font-semibold">
                      {it.productoCodigo}
                    </td>
                    <td className="border-r border-ink px-2 py-2 font-medium">
                      {it.productoNombre}
                    </td>
                    <td className="border-r border-ink px-2 py-2 text-right font-mono">
                      {new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 }).format(
                        deMilesimas(it.cantidadIngresada)
                      )}
                    </td>
                    <td className="border-r border-ink px-2 py-2">{mag}</td>
                    <td className="border-r border-ink px-2 py-2 text-right font-mono font-semibold">
                      {formatoCantidad(it.cantidad, it.medida)}
                    </td>
                    <td className="border-r border-ink px-2 py-2 text-right font-mono">
                      {formatoDinero(it.costoUnitario)}
                    </td>
                    <td className="border-r border-ink px-2 py-2 text-right font-mono">
                      {it.descuentoPct > 0 ? `${(it.descuentoPct / 100).toFixed(1)}%` : "0%"}
                    </td>
                    <td className="border-r border-ink px-2 py-2 text-center font-mono">
                      {it.ivaPct > 0 ? `${(it.ivaPct / 100).toFixed(0)}%` : "Ex."}
                    </td>
                    <td className="px-2 py-2 text-right font-mono font-bold">
                      {formatoDinero(totalLinea)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pie formal en 2 columnas: Pago / Observaciones + Cuadro de Totales */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[1fr_290px]">
          {/* Izquierda: Detalle de pago y notas */}
          <div className="flex flex-col justify-between border border-ink p-3 text-[12px]">
            <div className="grid grid-cols-2 gap-x-4 gap-y-2">
              <div>
                <span className="block text-[10px] font-bold uppercase text-warm">
                  Forma de Pago
                </span>
                <span className="font-bold text-ink">{MONEDAS_LABEL[c.monedaPago]}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-warm">
                  Estado de Pago
                </span>
                <span className="font-bold text-ink">{ESTADO_PAGO_LABEL[c.estadoPago]}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-warm">
                  Pagado / Abonado
                </span>
                <span className="font-mono font-bold text-ink">
                  {formatoMoneda(c.montoPagado, c.monedaPago)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase text-warm">
                  Saldo Pendiente
                </span>
                <span className="font-mono font-bold text-ink">
                  {formatoDinero(c.saldoPendienteUsd)}
                  {saldoBs > 0 ? ` (${formatoBs(saldoBs)})` : ""}
                </span>
              </div>
            </div>

            {(c.descripcion || c.observacionFinal) && (
              <div className="mt-3 border-t border-line-strong pt-2 text-[11.5px]">
                {c.descripcion && (
                  <p>
                    <b className="uppercase">Nota:</b> {c.descripcion}
                  </p>
                )}
                {c.observacionFinal && (
                  <p className="mt-0.5">
                    <b className="uppercase">Observación:</b> {c.observacionFinal}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Derecha: Cuadro formal de totales con cuadrícula */}
          <div className="border-2 border-ink text-[12.5px]">
            <table className="w-full border-collapse">
              <tbody>
                <tr className="border-b border-ink">
                  <th className="border-r border-ink bg-canvas px-3 py-1.5 text-left text-[11px] font-bold uppercase">
                    Subtotal
                  </th>
                  <td className="px-3 py-1.5 text-right font-mono font-semibold">
                    {formatoDinero(c.subtotal)}
                  </td>
                </tr>
                <tr className="border-b border-ink">
                  <th className="border-r border-ink bg-canvas px-3 py-1.5 text-left text-[11px] font-bold uppercase">
                    Descuento {c.descuentoPct > 0 ? `(${(c.descuentoPct / 100).toFixed(1)}%)` : ""}
                  </th>
                  <td className="px-3 py-1.5 text-right font-mono">
                    {c.descuentoMonto > 0 ? `−${formatoDinero(c.descuentoMonto)}` : "$0,00"}
                  </td>
                </tr>
                <tr className="border-b border-ink">
                  <th className="border-r border-ink bg-canvas px-3 py-1.5 text-left text-[11px] font-bold uppercase">
                    Recargo / Flete
                  </th>
                  <td className="px-3 py-1.5 text-right font-mono">
                    {c.recargoMonto > 0 ? `+${formatoDinero(c.recargoMonto)}` : "$0,00"}
                  </td>
                </tr>
                <tr className="border-b border-ink">
                  <th className="border-r border-ink bg-canvas px-3 py-1.5 text-left text-[11px] font-bold uppercase">
                    I.V.A.
                  </th>
                  <td className="px-3 py-1.5 text-right font-mono font-semibold">
                    {formatoDinero(c.ivaMonto)}
                  </td>
                </tr>
                <tr className={c.tasaCambio > 0 ? "border-b border-ink bg-canvas" : "bg-canvas"}>
                  <th className="border-r border-ink px-3 py-2 text-left text-[12px] font-bold uppercase">
                    TOTAL USD
                  </th>
                  <td className="px-3 py-2 text-right font-mono text-[15px] font-bold">
                    {formatoDinero(c.total)}
                  </td>
                </tr>
                {c.tasaCambio > 0 && (
                  <tr className="bg-wash/40">
                    <th className="border-r border-ink px-3 py-2 text-left text-[11.5px] font-bold uppercase">
                      TOTAL BS
                    </th>
                    <td className="px-3 py-2 text-right font-mono text-[14px] font-bold">
                      {formatoBs(c.montoBs)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </article>
    </div>
  );
}
