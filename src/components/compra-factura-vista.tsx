"use client";

import Link from "next/link";
import { ArrowLeft, Download, Pencil, Printer } from "lucide-react";
import {
  deMilesimas,
  formatoCantidad,
  formatoDinero,
} from "@/lib/inventario/numeros";
import {
  ESTADO_PAGO_LABEL,
  MONEDAS_LABEL,
  formatoBs,
  formatoMoneda,
  formatoTasa,
} from "@/lib/compras/formato";
import {
  descargarCsvCompra,
  type CompraExportable,
} from "@/lib/compras/exportar";

type Props = {
  compra: CompraExportable & {
    id: string;
    proveedorTelefono: string | null;
    proveedorDireccion: string | null;
  };
  esAdmin: boolean;
};

export function CompraFacturaVista({ compra: c, esAdmin }: Props) {
  const estadoTexto =
    c.estado === "confirmada"
      ? "Confirmada"
      : c.estado === "pendiente"
        ? "Pendiente"
        : "Anulada";

  return (
    <div className="mx-auto pb-10 lg:max-w-3xl">
      {/* Barra de acciones (oculta al imprimir/PDF) */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/compras"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-[12.5px] font-medium text-ink"
        >
          <ArrowLeft size={14} />
          Volver a Compras
        </Link>

        <div className="flex items-center gap-1.5">
          {esAdmin && c.estado !== "anulada" && (
            <Link
              href={`/compras/${c.id}/editar`}
              className="inline-flex h-9 items-center gap-1 rounded-full border border-line bg-card px-3 text-[12px] font-medium text-ink"
            >
              <Pencil size={13} />
              Editar
            </Link>
          )}
          <button
            type="button"
            onClick={() => descargarCsvCompra(c)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 text-[12px] font-medium text-ink"
          >
            <Download size={14} />
            Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-cyan-edge bg-cyan px-3.5 text-[12px] font-medium text-white"
          >
            <Printer size={14} />
            PDF / Imprimir
          </button>
        </div>
      </div>

      {/* DOCUMENTO FORMATO FACTURA DE COMPRA */}
      <article className="rounded-[12px] border border-line bg-card p-4 shadow-card print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Encabezado */}
        <div className="flex items-start justify-between gap-3 border-b border-line pb-3.5">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-cyan-edge">
              Factura de Compra
            </p>
            <h1 className="mt-0.5 font-display text-xl tracking-[-0.02em] text-ink">
              {c.numero}
            </h1>
            {c.numeroFactura && (
              <p className="text-[12px] text-warm">
                Fact. Proveedor: <b className="font-mono text-ink">{c.numeroFactura}</b>
              </p>
            )}
          </div>

          <div className="text-right text-[12px]">
            <span
              className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                c.estado === "confirmada"
                  ? "border-cyan-edge/40 bg-wash/60 text-cyan-edge"
                  : c.estado === "pendiente"
                    ? "border-line-strong bg-canvas text-ink"
                    : "border-line bg-canvas text-ash line-through"
              }`}
            >
              {estadoTexto}
            </span>
            <p className="mt-1 text-warm">
              Fecha factura: <b className="text-ink">{c.fechaTexto}</b>
            </p>
            <p className="text-[11px] text-ash">Registro: {c.fechaRegistroTexto}</p>
          </div>
        </div>

        {/* Datos del proveedor y condiciones */}
        <div className="mt-3.5 space-y-2 rounded-[10px] border border-line bg-canvas p-3 text-[12.5px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10.5px] uppercase tracking-[0.05em] text-ash">Proveedor</p>
              <p className="font-medium text-ink">{c.proveedorNombre}</p>
              <p className="text-[12px] text-warm">
                {c.proveedorCodigo ? `Cód: ${c.proveedorCodigo}` : ""}
                {c.proveedorCodigo && c.proveedorRif ? " · " : ""}
                {c.proveedorRif ? `RIF: ${c.proveedorRif}` : ""}
              </p>
              {c.proveedorTelefono && (
                <p className="text-[11.5px] text-ash">Tel: {c.proveedorTelefono}</p>
              )}
              {c.proveedorDireccion && (
                <p className="text-[11.5px] text-ash">{c.proveedorDireccion}</p>
              )}
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[10.5px] uppercase tracking-[0.05em] text-ash">Almacén</p>
              <p className="font-medium text-ink">{c.almacenNombre}</p>
              <p className="mt-1 text-[11.5px] text-warm">
                {c.condicionPago === "credito" ? "Crédito" : "Contado"}
              </p>
            </div>
          </div>
        </div>

        {/* Tabla de renglones */}
        <div className="mt-4">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ash">
            Detalle de productos ({c.items.length})
          </p>
          <div className="overflow-x-auto rounded-[10px] border border-line">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-line bg-canvas text-[11px] text-ash">
                <tr>
                  <th className="px-2.5 py-2 font-medium">Artículo</th>
                  <th className="px-2 py-2 text-right font-medium">Cant.</th>
                  <th className="px-2 py-2 text-right font-medium text-cyan-edge">Neto</th>
                  <th className="px-2 py-2 text-right font-medium">Costo</th>
                  <th className="px-2.5 py-2 text-right font-medium">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {c.items.map((it) => {
                  const cantTexto = it.enEmpaques
                    ? `${new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 }).format(
                        deMilesimas(it.cantidadIngresada)
                      )} ${(it.empaqueNombre || "bulto").toLowerCase()}`
                    : formatoCantidad(it.cantidad, it.medida);
                  return (
                    <tr key={`${it.renglon}-${it.productoCodigo}`}>
                      <td className="px-2.5 py-2">
                        <p className="font-medium leading-tight text-ink">
                          {it.productoNombre}
                        </p>
                        <p className="font-mono text-[10.5px] text-ash">
                          {it.productoCodigo}
                          {it.ivaPct > 0 ? " · IVA 16%" : " · Ex."}
                        </p>
                      </td>
                      <td className="px-2 py-2 text-right text-warm">{cantTexto}</td>
                      <td className="px-2 py-2 text-right font-medium text-cyan-edge">
                        {formatoCantidad(it.cantidad, it.medida)}
                      </td>
                      <td className="px-2 py-2 text-right text-ink">
                        {formatoDinero(it.costoUnitario)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-medium text-ink">
                        {formatoDinero(it.neto)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totales y conversión Bs */}
        <dl className="mt-4 space-y-1.5 rounded-[10px] border border-line bg-canvas p-3.5 text-[13px]">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd className="text-ink">{formatoDinero(c.subtotal)}</dd>
          </div>
          {c.descuentoMonto > 0 && (
            <div className="flex justify-between">
              <dt>Descuento ({(c.descuentoPct / 100).toFixed(2)}%)</dt>
              <dd className="text-ink">−{formatoDinero(c.descuentoMonto)}</dd>
            </div>
          )}
          {c.recargoMonto > 0 && (
            <div className="flex justify-between">
              <dt>Recargo / Flete</dt>
              <dd className="text-ink">+{formatoDinero(c.recargoMonto)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>I.V.A.</dt>
            <dd className="text-ink">{formatoDinero(c.ivaMonto)}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-2 font-semibold text-ink">
            <dt>TOTAL USD</dt>
            <dd className="font-display text-xl">{formatoDinero(c.total)}</dd>
          </div>
          {c.tasaCambio > 0 && (
            <div className="flex items-baseline justify-between text-cyan-edge">
              <dt className="text-[12.5px] font-medium">
                TOTAL BS (Tasa {formatoTasa(c.tasaCambio)})
              </dt>
              <dd className="font-display text-base font-semibold">
                {formatoBs(c.montoBs)}
              </dd>
            </div>
          )}
        </dl>

        {/* Detalle de pago / abono y observaciones */}
        <div className="mt-3 rounded-[10px] border border-line bg-card p-3 text-[12.5px]">
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <span className="text-ash">Forma de pago: </span>
              <b className="text-ink">{MONEDAS_LABEL[c.monedaPago]}</b>
            </div>
            <div>
              <span className="text-ash">Estado pago: </span>
              <b className="text-ink">{ESTADO_PAGO_LABEL[c.estadoPago]}</b>
            </div>
          </div>
          <div className="mt-1.5 flex flex-wrap justify-between gap-2 border-t border-line pt-1.5">
            <span>
              Pagado/Abonado:{" "}
              <b className="text-ink">{formatoMoneda(c.montoPagado, c.monedaPago)}</b>
            </span>
            <span>
              Saldo pendiente:{" "}
              <b className="text-ink">{formatoDinero(c.saldoPendienteUsd)}</b>
            </span>
          </div>
          {(c.descripcion || c.observacionFinal) && (
            <div className="mt-2 border-t border-line pt-2 text-[12px] text-warm">
              {c.descripcion && <p>Nota: {c.descripcion}</p>}
              {c.observacionFinal && <p>Observación: {c.observacionFinal}</p>}
            </div>
          )}
        </div>

        <p className="mt-3 text-center text-[11px] text-ash">
          Registrado por {c.usuarioNombre ?? "Sistema"} · Sistema de Gestión ERP
        </p>
      </article>
    </div>
  );
}
