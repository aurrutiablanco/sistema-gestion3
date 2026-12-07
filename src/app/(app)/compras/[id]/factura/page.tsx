import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { almacen, compra, compraItem, proveedor } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import { CompraFacturaVista } from "@/components/compra-factura-vista";
import type { CompraExportable } from "@/lib/compras/exportar";

export default function CompraFacturaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p>Cargando formato de factura…</p>}>
      <Contenido params={params} />
    </Suspense>
  );
}

const fmtFecha = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Caracas",
});

const fmtFechaHora = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Caracas",
});

async function Contenido({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "compras", "ver")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  const { id } = await params;
  const [doc] = await db.select().from(compra).where(eq(compra.id, id)).limit(1);
  if (!doc) notFound();

  const [itemsDb, almacenesDb, provDb, navIdsDb] = await Promise.all([
    db
      .select()
      .from(compraItem)
      .where(eq(compraItem.compraId, id))
      .orderBy(asc(compraItem.renglon)),
    db.select().from(almacen),
    doc.proveedorId
      ? db.select().from(proveedor).where(eq(proveedor.id, doc.proveedorId)).limit(1)
      : Promise.resolve([]),
    db
      .select({ id: compra.id, numero: compra.numero })
      .from(compra)
      .orderBy(asc(compra.creadoEn)),
  ]);

  const idxActual = navIdsDb.findIndex((x) => x.id === id);
  const anterior = idxActual > 0 ? navIdsDb[idxActual - 1] : null;
  const siguiente =
    idxActual >= 0 && idxActual < navIdsDb.length - 1
      ? navIdsDb[idxActual + 1]
      : null;

  const almPorId = new Map(almacenesDb.map((a) => [a.id, a.nombre]));
  const prov = provDb[0] ?? null;

  const data: CompraExportable & {
    id: string;
    proveedorTelefono: string | null;
    proveedorDireccion: string | null;
  } = {
    id: doc.id,
    numero: doc.numero,
    numeroFactura: doc.numeroFactura,
    fechaTexto: fmtFecha.format(doc.fecha),
    fechaRegistroTexto: fmtFechaHora.format(doc.creadoEn),
    estado: doc.estado,
    condicionPago: doc.condicionPago,
    proveedorCodigo: doc.proveedorCodigo ?? prov?.codigo ?? null,
    proveedorNombre: doc.proveedorNombre,
    proveedorRif: doc.proveedorRif ?? prov?.rif ?? null,
    proveedorTelefono: prov?.telefono ?? null,
    proveedorDireccion: prov?.direccion ?? null,
    almacenNombre: almPorId.get(doc.almacenId) ?? "Principal",
    descripcion: doc.descripcion,
    observacionFinal: doc.observacionFinal,
    subtotal: doc.subtotal,
    descuentoPct: doc.descuentoPct,
    descuentoMonto: doc.descuentoMonto,
    recargoMonto: doc.recargoMonto,
    ivaMonto: doc.ivaMonto,
    total: doc.total,
    tasaCambio: doc.tasaCambio,
    montoBs: doc.montoBs,
    monedaPago: doc.monedaPago,
    estadoPago: doc.estadoPago,
    montoPagado: doc.montoPagado,
    montoPagadoUsd: doc.montoPagadoUsd,
    saldoPendienteUsd: doc.saldoPendienteUsd,
    usuarioNombre: doc.usuarioNombre,
    items: itemsDb.map((it) => ({
      renglon: it.renglon,
      productoCodigo: it.productoCodigo,
      productoNombre: it.productoNombre,
      medida: it.medida,
      almacenNombre: almPorId.get(it.almacenId) ?? "Principal",
      cantidad: it.cantidad,
      cantidadIngresada: it.cantidadIngresada,
      enEmpaques: it.enEmpaques,
      empaqueNombre: it.empaqueNombre,
      costoUnitario: it.costoUnitario,
      descuentoPct: it.descuentoPct,
      ivaPct: it.ivaPct,
      neto: it.neto,
      ivaMonto: it.ivaMonto,
    })),
  };

  return (
    <CompraFacturaVista
      compra={data}
      esAdmin={role === "administrador"}
      anterior={anterior}
      siguiente={siguiente}
      posicion={idxActual >= 0 ? { actual: idxActual + 1, total: navIdsDb.length } : null}
    />
  );
}
