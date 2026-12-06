import { db } from "@/db";
import { bitacora } from "@/db/schema";

export type Categoria = "usuarios" | "accesos" | "seguridad" | "inventario" | "compras" | "contactos";

type Registro = {
  accion: string;
  categoria: Categoria;
  actorId?: string | null;
  actorNombre?: string | null;
  objetivoId?: string | null;
  objetivoNombre?: string | null;
  detalle?: string | null;
  ip?: string | null;
};

// Guarda una línea en la bitácora. Si falla, no detiene la acción del usuario.
export async function registrar(r: Registro) {
  try {
    await db.insert(bitacora).values(r);
  } catch (e) {
    console.error("No se pudo escribir en la bitácora:", e);
  }
}

// IP de quien hace la solicitud (Vercel la envía en este encabezado)
export function ipDe(headers?: Headers | null) {
  return headers?.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}
