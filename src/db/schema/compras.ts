import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { user } from "./auth";
import { almacen, producto } from "./inventario";

/*
  Escalas enteras (consistentes con Inventario):
  - Cantidades: milésimas (1 und = 1000, 1,25 kg = 1250)
  - Dinero USD: diezmilésimas ($1,50 = 15000)
  - Porcentajes: centésimas (16% = 1600, 5,5% = 550)
*/

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const ahora = (columna: string) =>
  integer(columna, { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

export const CONDICIONES_PAGO = ["contado", "credito"] as const;
export const ESTADOS_COMPRA = ["pendiente", "confirmada", "anulada"] as const;

export const compra = sqliteTable(
  "compra",
  {
    id: id(),
    numero: text("numero").notNull(),
    fecha: integer("fecha", { mode: "timestamp_ms" }).notNull(),
    fechaEntrega: integer("fecha_entrega", { mode: "timestamp_ms" }),
    condicionPago: text("condicion_pago", { enum: CONDICIONES_PAGO })
      .notNull()
      .default("contado"),
    estado: text("estado", { enum: ESTADOS_COMPRA }).notNull().default("confirmada"),
    // Nullable hasta conectar el futuro módulo de Proveedores
    proveedorId: text("proveedor_id"),
    proveedorRif: text("proveedor_rif"),
    proveedorNombre: text("proveedor_nombre").notNull(),
    almacenId: text("almacen_id")
      .notNull()
      .references(() => almacen.id, { onDelete: "restrict" }),
    descripcion: text("descripcion"),
    subtotal: integer("subtotal").notNull().default(0), // diezmilésimas USD
    descuentoPct: integer("descuento_pct").notNull().default(0), // centésimas (16% = 1600)
    descuentoMonto: integer("descuento_monto").notNull().default(0), // diezmilésimas USD
    recargoMonto: integer("recargo_monto").notNull().default(0), // diezmilésimas USD
    ivaMonto: integer("iva_monto").notNull().default(0), // diezmilésimas USD
    total: integer("total").notNull().default(0), // diezmilésimas USD
    usuarioId: text("usuario_id").references(() => user.id, { onDelete: "set null" }),
    usuarioNombre: text("usuario_nombre"),
    creadoEn: ahora("creado_en"),
    actualizadoEn: ahora("actualizado_en"),
  },
  (t) => [
    index("compra_fecha_idx").on(t.fecha),
    index("compra_estado_idx").on(t.estado),
    index("compra_numero_idx").on(t.numero),
  ]
);

export const compraItem = sqliteTable(
  "compra_item",
  {
    id: id(),
    compraId: text("compra_id")
      .notNull()
      .references(() => compra.id, { onDelete: "cascade" }),
    renglon: integer("renglon").notNull(),
    productoId: text("producto_id")
      .notNull()
      .references(() => producto.id, { onDelete: "restrict" }),
    productoCodigo: text("producto_codigo").notNull(),
    productoNombre: text("producto_nombre").notNull(),
    medida: text("medida", { enum: ["unidad", "peso"] }).notNull().default("unidad"),
    almacenId: text("almacen_id")
      .notNull()
      .references(() => almacen.id, { onDelete: "restrict" }),
    cantidad: integer("cantidad").notNull(), // milésimas en unidad base
    cantidadIngresada: integer("cantidad_ingresada").notNull(), // milésimas tal como se escribió
    enEmpaques: integer("en_empaques", { mode: "boolean" }).notNull().default(false),
    empaqueNombre: text("empaque_nombre"),
    costoUnitario: integer("costo_unitario").notNull(), // diezmilésimas USD por unidad base
    descuentoPct: integer("descuento_pct").notNull().default(0), // centésimas
    ivaPct: integer("iva_pct").notNull().default(0), // centésimas (0 o 1600)
    neto: integer("neto").notNull(), // diezmilésimas USD
    ivaMonto: integer("iva_monto").notNull(), // diezmilésimas USD
  },
  (t) => [index("compra_item_compra_idx").on(t.compraId)]
);
