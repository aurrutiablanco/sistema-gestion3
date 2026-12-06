import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { almacen, categoria, compra, existencia, producto } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ahoraMs } from "@/lib/tiempo";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import {
  ComprasNuevaForm,
  type ProductoCatalogoCompra,
} from "@/components/compras-nueva-form";

export default function NuevaCompraPage() {
  return (
    <Suspense fallback={<p>Preparando formulario de compra…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "compras", "editar")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  const [productosDb, categoriasDb, almacenesDb, existenciasDb, [totalCompras]] =
    await Promise.all([
      db
        .select()
        .from(producto)
        .where(eq(producto.activo, true))
        .orderBy(asc(producto.nombre)),
      db
        .select()
        .from(categoria)
        .where(eq(categoria.activo, true))
        .orderBy(asc(categoria.nombre)),
      db
        .select()
        .from(almacen)
        .where(eq(almacen.activo, true))
        .orderBy(asc(almacen.nombre)),
      db.select().from(existencia),
      db.select({ n: count() }).from(compra),
    ]);

  const catPorId = new Map(categoriasDb.map((c) => [c.id, c.nombre]));
  const stockMapa = new Map<string, number>();
  for (const ex of existenciasDb) {
    stockMapa.set(ex.productoId, (stockMapa.get(ex.productoId) ?? 0) + ex.cantidad);
  }

  const productosCatalogo: ProductoCatalogoCompra[] = productosDb.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    nombre: p.nombre,
    categoriaId: p.categoriaId,
    categoriaNombre: p.categoriaId ? (catPorId.get(p.categoriaId) ?? null) : null,
    medida: p.medida,
    empaqueNombre: p.empaqueNombre,
    empaqueFactor: p.empaqueFactor,
    costoPromedio: p.costoPromedio,
    stockTotal: stockMapa.get(p.id) ?? 0,
  }));

  // Fecha local aproximada en Venezuela (UTC-4) usando ahoraMs()
  const hoyDate = new Date(ahoraMs() - 4 * 60 * 60 * 1000);
  const fechaHoy = hoyDate.toISOString().slice(0, 10);
  const correlativo = `CMP-${String((totalCompras?.n ?? 0) + 1).padStart(4, "0")}`;

  return (
    <ComprasNuevaForm
      productos={productosCatalogo}
      categorias={categoriasDb.map((c) => ({ id: c.id, nombre: c.nombre }))}
      almacenes={almacenesDb.map((a) => ({ id: a.id, nombre: a.nombre }))}
      fechaHoy={fechaHoy}
      numeroSugerido={correlativo}
    />
  );
}
