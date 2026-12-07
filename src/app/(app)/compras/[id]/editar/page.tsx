import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  almacen,
  categoria,
  compra,
  compraItem,
  existencia,
  producto,
  proveedor,
} from "@/db/schema";
import { getSession } from "@/lib/session";
import { fechaADmy } from "@/lib/compras/formato";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import {
  ComprasNuevaForm,
  type CompraInicialEdicion,
  type ProductoCatalogoCompra,
  type ProveedorCatalogo,
} from "@/components/compras-nueva-form";

export default function EditarCompraPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p>Cargando factura para editar…</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  // Solo administradores pueden editar facturas ya registradas
  if (session.user.role !== "administrador") {
    return (
      <AccesoRestringido
        rol={ROLE_LABELS[session.user.role ?? ""] ?? session.user.role ?? ""}
      />
    );
  }

  const { id } = await params;

  const [doc] = await db.select().from(compra).where(eq(compra.id, id)).limit(1);
  if (!doc) notFound();
  if (doc.estado === "anulada") redirect("/compras");

  const [
    itemsDb,
    productosDb,
    categoriasDb,
    almacenesDb,
    proveedoresDb,
    existenciasDb,
    comprasNavDb,
  ] = await Promise.all([
    db
      .select()
      .from(compraItem)
      .where(eq(compraItem.compraId, id))
      .orderBy(asc(compraItem.renglon)),
    db.select().from(producto).orderBy(asc(producto.nombre)),
    db.select().from(categoria).orderBy(asc(categoria.nombre)),
    db.select().from(almacen).orderBy(asc(almacen.nombre)),
    db.select().from(proveedor).orderBy(asc(proveedor.nombre)),
    db.select().from(existencia),
    db
      .select({
        id: compra.id,
        numero: compra.numero,
        estado: compra.estado,
      })
      .from(compra)
      .orderBy(asc(compra.creadoEn)),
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
    precioVenta: p.precioVenta,
    stockTotal: stockMapa.get(p.id) ?? 0,
  }));

  const proveedoresCatalogo: ProveedorCatalogo[] = proveedoresDb.map((pr) => ({
    id: pr.id,
    codigo: pr.codigo,
    rif: pr.rif,
    nombre: pr.nombre,
    telefono: pr.telefono,
    direccion: pr.direccion,
    diasCredito: pr.diasCredito,
  }));

  const edicion: CompraInicialEdicion = {
    id: doc.id,
    numero: doc.numero,
    numeroFactura: doc.numeroFactura,
    fechaDmy: fechaADmy(doc.fecha),
    fechaRegistroTexto: fechaADmy(doc.creadoEn),
    condicionPago: doc.condicionPago,
    proveedorId: doc.proveedorId,
    proveedorCodigo: doc.proveedorCodigo,
    proveedorRif: doc.proveedorRif,
    proveedorNombre: doc.proveedorNombre,
    almacenId: doc.almacenId,
    descripcion: doc.descripcion,
    descuentoPct: doc.descuentoPct,
    recargoMonto: doc.recargoMonto,
    tasaCambio: doc.tasaCambio,
    monedaPago: doc.monedaPago,
    estadoPago: doc.estadoPago,
    montoPagado: doc.montoPagado,
    observacionFinal: doc.observacionFinal,
    items: itemsDb.map((it) => ({
      productoId: it.productoId,
      almacenId: it.almacenId,
      cantidadIngresada: it.cantidadIngresada,
      enEmpaques: it.enEmpaques,
      costoUnitario: it.costoUnitario,
      descuentoPct: it.descuentoPct,
      ivaPct: it.ivaPct,
    })),
  };

  return (
    <ComprasNuevaForm
      productos={productosCatalogo}
      categorias={categoriasDb.map((c) => ({ id: c.id, nombre: c.nombre }))}
      almacenes={almacenesDb.map((a) => ({ id: a.id, nombre: a.nombre }))}
      proveedoresIniciales={proveedoresCatalogo}
      fechaHoyDmy={edicion.fechaDmy}
      fechaRegistroTexto={edicion.fechaRegistroTexto}
      numeroSugerido={doc.numero}
      edicion={edicion}
      comprasNav={comprasNavDb}
      esAdmin={true}
    />
  );
}
