import { deDinero, deMilesimas, type Medida } from "@/lib/inventario/numeros";
import {
  ESTADO_PAGO_LABEL,
  MONEDAS_LABEL,
  type EstadoPago,
  type MonedaPago,
} from "@/lib/compras/formato";

export type CompraExportable = {
  numero: string;
  numeroFactura: string | null;
  fechaTexto: string;
  fechaRegistroTexto: string;
  estado: "pendiente" | "confirmada" | "anulada";
  condicionPago: "contado" | "credito";
  proveedorCodigo: string | null;
  proveedorNombre: string;
  proveedorRif: string | null;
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
  items: {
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
  }[];
};

function escCsv(val: string | number | null | undefined) {
  const s = String(val ?? "");
  if (/[;"\n\r,]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function numCsv(n: number, dec = 2) {
  return n.toFixed(dec);
}

export function descargarCsvCompra(c: CompraExportable) {
  const estadoTexto =
    c.estado === "confirmada"
      ? "Confirmada"
      : c.estado === "pendiente"
        ? "Pendiente"
        : "Anulada";

  const filas: (string | number)[][] = [
    ["COMPROBANTE DE COMPRA"],
    ["Correlativo", c.numero, "N Factura Proveedor", c.numeroFactura ?? ""],
    ["Fecha factura", c.fechaTexto, "Fecha registro", c.fechaRegistroTexto],
    ["Estatus", estadoTexto, "Condicion", c.condicionPago === "credito" ? "Credito" : "Contado"],
    ["Proveedor codigo", c.proveedorCodigo ?? "", "Proveedor", c.proveedorNombre],
    ["RIF", c.proveedorRif ?? "", "Almacen", c.almacenNombre],
    ["Tasa del dia (Bs/$)", numCsv(deDinero(c.tasaCambio), 4), "Moneda pago", MONEDAS_LABEL[c.monedaPago]],
    [
      "Estado pago",
      ESTADO_PAGO_LABEL[c.estadoPago],
      "Monto pagado",
      numCsv(deDinero(c.montoPagado)),
    ],
    [
      "Saldo pendiente (USD)",
      numCsv(deDinero(c.saldoPendienteUsd)),
      "Registrado por",
      c.usuarioNombre ?? "",
    ],
    ["Nota encabezado", c.descripcion ?? "", "Observacion final", c.observacionFinal ?? ""],
    [],
    [
      "Renglon",
      "Codigo",
      "Producto",
      "Almacen",
      "Cantidad ingresada",
      "Magnitud",
      "Neto (stock)",
      "Unidad",
      "Costo Unit USD",
      "Desc %",
      "IVA %",
      "Subtotal USD",
      "IVA USD",
    ],
  ];

  for (const it of c.items) {
    const unidad = it.medida === "peso" ? "kg" : "und";
    const mag = it.enEmpaques ? it.empaqueNombre || "Bulto" : unidad;
    filas.push([
      it.renglon,
      it.productoCodigo,
      it.productoNombre,
      it.almacenNombre,
      deMilesimas(it.cantidadIngresada),
      mag,
      deMilesimas(it.cantidad),
      unidad,
      numCsv(deDinero(it.costoUnitario), 4),
      numCsv(it.descuentoPct / 100, 2),
      numCsv(it.ivaPct / 100, 2),
      numCsv(deDinero(it.neto), 2),
      numCsv(deDinero(it.ivaMonto), 2),
    ]);
  }

  filas.push(
    [],
    ["Subtotal USD", numCsv(deDinero(c.subtotal), 2)],
    ["Descuento global USD", numCsv(deDinero(c.descuentoMonto), 2)],
    ["Recargo / Flete USD", numCsv(deDinero(c.recargoMonto), 2)],
    ["IVA USD", numCsv(deDinero(c.ivaMonto), 2)],
    ["TOTAL USD", numCsv(deDinero(c.total), 2)],
    ["TOTAL Bs", numCsv(deDinero(c.montoBs), 2)]
  );

  // Separador punto y coma + BOM UTF-8 para apertura perfecta en Excel en español
  const contenido =
    "\uFEFF" + filas.map((r) => r.map(escCsv).join(";")).join("\r\n");

  const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${c.numero.replace(/[^a-zA-Z0-9_-]/g, "_")}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
