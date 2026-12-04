import { sqliteTable, text, integer, index, primaryKey } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

/*
  Cómo se guardan los números (para evitar errores de redondeo):
  - Cantidades: enteros en MILÉSIMAS de la unidad base.
      12 und   -> 12000
      1,25 kg  -> 1250
  - Dinero (USD): enteros en DIEZMILÉSIMAS de dólar.
      $1,50    -> 15000
      $0,0417  -> 417
  Las funciones de src/lib/inventario/numeros.ts hacen las conversiones.
*/

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const ahora = (columna: string) =>
  integer(columna, { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

// Almacenes (tienda, depósito, ...)
export const almacen = sqliteTable("almacen", {
  id: id(),
  nombre: text("nombre").notNull().unique(),
  descripcion: text("descripcion"),
  activo: integer("activo", { mode: "boolean" }).notNull().default(true),
  creadoEn: ahora("creado_en"),
});

// Categorías de productos (víveres, limpieza, ...)
export const categoria = sqliteTable("categoria", {
  id: id(),
  nombre: text("nombre").notNull().unique(),
  activo: integer("activo", { mode: "boolean" }).notNull().default(true),
  creadoEn: ahora("creado_en"),
});

// Productos
export const producto = sqliteTable(
  "producto",
  {
    id: id(),
    codigo: text("codigo").notNull().unique(),
    nombre: text("nombre").notNull(),
    categoriaId: text("categoria_id").references(() => categoria.id, { onDelete: "set null" }),
    // "unidad" = se cuenta por unidades | "peso" = se pesa en kilos
    medida: text("medida", { enum: ["unidad", "peso"] }).notNull().default("unidad"),
    // Empaque opcional solo para VER el equivalente (el stock siempre va en und o kg)
    empaqueNombre: text("empaque_nombre"), // ej. "Bulto", "Caja", "Saco"
    empaqueFactor: integer("empaque_factor"), // und o kg por empaque, en milésimas
    costoPromedio: integer("costo_promedio").notNull().default(0), // USD, diezmilésimas
    precioVenta: integer("precio_venta").notNull().default(0), // USD, diezmilésimas
    stockMinimo: integer("stock_minimo").notNull().default(0), // milésimas
    activo: integer("activo", { mode: "boolean" }).notNull().default(true),
    creadoEn: ahora("creado_en"),
    actualizadoEn: ahora("actualizado_en"),
  },
  (t) => [index("producto_nombre_idx").on(t.nombre), index("producto_categoria_idx").on(t.categoriaId)]
);

// Stock actual de cada producto en cada almacén (se actualiza con cada movimiento)
export const existencia = sqliteTable(
  "existencia",
  {
    productoId: text("producto_id")
      .notNull()
      .references(() => producto.id, { onDelete: "cascade" }),
    almacenId: text("almacen_id")
      .notNull()
      .references(() => almacen.id, { onDelete: "cascade" }),
    cantidad: integer("cantidad").notNull().default(0), // milésimas; puede ser negativa
    actualizadoEn: ahora("actualizado_en"),
  },
  (t) => [primaryKey({ columns: [t.productoId, t.almacenId] })]
);

export const TIPOS_MOVIMIENTO = ["entrada", "salida", "ajuste", "traslado"] as const;

export const MOTIVOS_MOVIMIENTO = [
  "compra", // entrada
  "devolucion", // entrada: un cliente devuelve
  "ajuste_positivo", // ajuste a favor
  "venta", // salida
  "merma", // salida: daño, vencimiento, pérdida
  "consumo", // salida: uso interno
  "ajuste_negativo", // ajuste en contra
  "conteo", // diferencia encontrada en el conteo físico
  "traslado", // de un almacén a otro
  "anulacion", // revierte un movimiento anterior
] as const;

/*
  Movimientos (kardex). Nunca se editan ni se borran: un error se corrige
  "anulando", que crea el movimiento contrario.
  Cada fila afecta a UN almacén: la cantidad es positiva si entra y negativa si sale.
  Un traslado son dos filas (sale de uno, entra en otro) con el mismo grupoId.
*/
export const movimiento = sqliteTable(
  "movimiento",
  {
    id: id(),
    grupoId: text("grupo_id").notNull(), // une las filas de una misma operación
    fecha: integer("fecha", { mode: "timestamp_ms" }).notNull(), // cuándo ocurrió
    creadoEn: ahora("creado_en"), // cuándo se registró
    tipo: text("tipo", { enum: TIPOS_MOVIMIENTO }).notNull(),
    motivo: text("motivo", { enum: MOTIVOS_MOVIMIENTO }).notNull(),
    productoId: text("producto_id")
      .notNull()
      .references(() => producto.id, { onDelete: "restrict" }),
    almacenId: text("almacen_id")
      .notNull()
      .references(() => almacen.id, { onDelete: "restrict" }),
    cantidad: integer("cantidad").notNull(), // milésimas, con signo
    saldo: integer("saldo").notNull(), // stock del almacén después del movimiento
    // Cómo lo escribió la persona (para mostrarlo igual): ej. 2 bultos
    cantidadIngresada: integer("cantidad_ingresada"), // milésimas
    enEmpaques: integer("en_empaques", { mode: "boolean" }).notNull().default(false),
    costoUnitario: integer("costo_unitario"), // USD diezmilésimas (entradas)
    precioUnitario: integer("precio_unitario"), // USD diezmilésimas (ventas)
    nota: text("nota"),
    // De dónde vino: manual, factura, despacho, conteo...
    origen: text("origen").notNull().default("manual"),
    referenciaId: text("referencia_id"), // id de la factura/despacho, si aplica
    anulaA: text("anula_a"), // grupo que este movimiento anula
    anulado: integer("anulado", { mode: "boolean" }).notNull().default(false),
    usuarioId: text("usuario_id").references(() => user.id, { onDelete: "set null" }),
    usuarioNombre: text("usuario_nombre"),
  },
  (t) => [
    index("movimiento_producto_fecha_idx").on(t.productoId, t.fecha),
    index("movimiento_fecha_idx").on(t.fecha),
    index("movimiento_grupo_idx").on(t.grupoId),
  ]
);
