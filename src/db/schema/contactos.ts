import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

/*
  Tablas base de Contactos (Proveedores y Clientes).
  Preparadas para enlazarse con Compras, Facturación, CxC y CxP.
  - Dinero (limiteCredito): diezmilésimas de USD ($100,00 = 1000000).
*/

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const ahora = (columna: string) =>
  integer(columna, { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date());

export const proveedor = sqliteTable(
  "proveedor",
  {
    id: id(),
    codigo: text("codigo").notNull().unique(),
    rif: text("rif"),
    nombre: text("nombre").notNull(),
    telefono: text("telefono"),
    correo: text("correo"),
    direccion: text("direccion"),
    diasCredito: integer("dias_credito").notNull().default(0),
    notas: text("notas"),
    activo: integer("activo", { mode: "boolean" }).notNull().default(true),
    creadoEn: ahora("creado_en"),
    actualizadoEn: ahora("actualizado_en"),
  },
  (t) => [
    index("proveedor_nombre_idx").on(t.nombre),
    index("proveedor_rif_idx").on(t.rif),
  ]
);

export const cliente = sqliteTable(
  "cliente",
  {
    id: id(),
    codigo: text("codigo").notNull().unique(),
    rifCedula: text("rif_cedula"),
    nombre: text("nombre").notNull(),
    telefono: text("telefono"),
    correo: text("correo"),
    direccion: text("direccion"),
    limiteCredito: integer("limite_credito").notNull().default(0), // diezmilésimas USD
    diasCredito: integer("dias_credito").notNull().default(0),
    notas: text("notas"),
    activo: integer("activo", { mode: "boolean" }).notNull().default(true),
    creadoEn: ahora("creado_en"),
    actualizadoEn: ahora("actualizado_en"),
  },
  (t) => [
    index("cliente_nombre_idx").on(t.nombre),
    index("cliente_rif_idx").on(t.rifCedula),
  ]
);
