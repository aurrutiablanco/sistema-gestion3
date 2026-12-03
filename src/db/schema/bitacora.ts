import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// Bitácora: registro de quién hizo qué y cuándo
export const bitacora = sqliteTable(
  "bitacora",
  {
    id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
    fecha: integer("fecha", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    actorNombre: text("actor_nombre"),
    accion: text("accion").notNull(),
    categoria: text("categoria").notNull(),
    objetivoId: text("objetivo_id"),
    objetivoNombre: text("objetivo_nombre"),
    detalle: text("detalle"),
    ip: text("ip"),
  },
  (t) => [index("bitacora_fecha_idx").on(t.fecha)]
);
