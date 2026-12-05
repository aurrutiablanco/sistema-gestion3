import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc, desc } from "drizzle-orm";
import { db } from "@/db";
import { almacen, existencia, movimiento, producto } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ahoraMs } from "@/lib/tiempo";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import {
  InventarioMovimientos,
  type MovimientoFila,
} from "@/components/inventario-movimientos";
import type { ProductoMov } from "@/components/inventario-hoja-movimiento";

export default function MovimientosPage() {
  return (
    <Suspense fallback={<p>Cargando movimientos…</p>}>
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

  const [movsDb, productosDb, almacenesDb, existenciasDb] = await Promise.all([
    db
      .select()
      .from(movimiento)
      .orderBy(desc(movimiento.fecha), desc(movimiento.creadoEn))
      .limit(200),
    db.select().from(producto).orderBy(asc(producto.nombre)),
    db.select().from(almacen).orderBy(asc(almacen.nombre)),
    db.select().from(existencia),
  ]);

  const prodPorId = new Map(productosDb.map((p) => [p.id, p]));
  const almPorId = new Map(almacenesDb.map((a) => [a.id, a.nombre]));

  const stockMapa = new Map<string, Record<string, number>>();
  for (const ex of existenciasDb) {
    const actual = stockMapa.get(ex.productoId) ?? {};
    actual[ex.almacenId] = ex.cantidad;
    stockMapa.set(ex.productoId, actual);
  }

  const formatoFecha = new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Caracas",
  });

  const filas: MovimientoFila[] = movsDb.map((m) => {
    const p = prodPorId.get(m.productoId);
    return {
      id: m.id,
      grupoId: m.grupoId,
      fechaTexto: formatoFecha.format(m.fecha),
      ms: m.fecha.getTime(),
      tipo: m.tipo,
      motivo: m.motivo,
      productoNombre: p?.nombre ?? "Producto",
      productoCodigo: p?.codigo ?? "",
      medida: p?.medida ?? "unidad",
      empaqueNombre: p?.empaqueNombre ?? null,
      almacenNombre: almPorId.get(m.almacenId) ?? "Almacén",
      cantidad: m.cantidad,
      saldo: m.saldo,
      cantidadIngresada: m.cantidadIngresada,
      enEmpaques: m.enEmpaques,
      costoUnitario: puedeCostos ? m.costoUnitario : null,
      precioUnitario: m.precioUnitario,
      nota: m.nota,
      anulado: m.anulado,
      usuarioNombre: m.usuarioNombre,
    };
  });

  const productosMov: ProductoMov[] = productosDb
    .filter((p) => p.activo)
    .map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      medida: p.medida,
      empaqueNombre: p.empaqueNombre,
      empaqueFactor: p.empaqueFactor,
      costoPromedio: puedeCostos ? p.costoPromedio : null,
      precioVenta: p.precioVenta,
      stockPorAlmacen: stockMapa.get(p.id) ?? {},
    }));

  return (
    <InventarioMovimientos
      movimientos={filas}
      productos={productosMov}
      almacenes={almacenesDb.map((a) => ({
        id: a.id,
        nombre: a.nombre,
        activo: a.activo,
      }))}
      puedeEditar={puedeEditar}
      puedeCostos={puedeCostos}
      ahora={ahoraMs()}
    />
  );
}
