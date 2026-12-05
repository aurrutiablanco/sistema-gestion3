import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { almacen, categoria, existencia, producto } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import {
  InventarioProductos,
  type ProductoFila,
} from "@/components/inventario-productos";

export default function InventarioPage() {
  return (
    <Suspense fallback={<p>Cargando inventario…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "inventario", "ver")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  const puedeEditar = puede(role, "inventario", "editar");
  const puedeCostos = puede(role, "inventario", "costos");

  const [productosDb, existenciasDb, categoriasDb, almacenesDb] = await Promise.all([
    db.select().from(producto).orderBy(asc(producto.nombre)),
    db.select().from(existencia),
    db.select().from(categoria).orderBy(asc(categoria.nombre)),
    db.select().from(almacen).orderBy(asc(almacen.nombre)),
  ]);

  const catPorId = new Map(categoriasDb.map((c) => [c.id, c.nombre]));
  const stockMapa = new Map<string, Record<string, number>>();
  const totalMapa = new Map<string, number>();

  for (const ex of existenciasDb) {
    const actual = stockMapa.get(ex.productoId) ?? {};
    actual[ex.almacenId] = ex.cantidad;
    stockMapa.set(ex.productoId, actual);
    totalMapa.set(ex.productoId, (totalMapa.get(ex.productoId) ?? 0) + ex.cantidad);
  }

  const filas: ProductoFila[] = productosDb.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    nombre: p.nombre,
    categoriaId: p.categoriaId,
    categoriaNombre: p.categoriaId ? (catPorId.get(p.categoriaId) ?? null) : null,
    medida: p.medida,
    empaqueNombre: p.empaqueNombre,
    empaqueFactor: p.empaqueFactor,
    costoPromedio: puedeCostos ? p.costoPromedio : null,
    precioVenta: p.precioVenta,
    stockMinimo: p.stockMinimo,
    stockTotal: totalMapa.get(p.id) ?? 0,
    stockPorAlmacen: stockMapa.get(p.id) ?? {},
    activo: p.activo,
  }));

  return (
    <InventarioProductos
      productos={filas}
      categorias={categoriasDb.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        activo: c.activo,
      }))}
      almacenes={almacenesDb.map((a) => ({
        id: a.id,
        nombre: a.nombre,
        activo: a.activo,
      }))}
      puedeEditar={puedeEditar}
      puedeCostos={puedeCostos}
    />
  );
}
