import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc, desc, inArray } from "drizzle-orm";
import { db } from "@/db";
import { almacen, compra, compraItem } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ahoraMs } from "@/lib/tiempo";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import { ComprasLista, type CompraFila } from "@/components/compras-lista";

export default function ComprasPage() {
  return (
    <Suspense fallback={<p>Cargando compras…</p>}>
      <Contenido />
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

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "compras", "ver")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  const puedeEditar = puede(role, "compras", "editar");
  const esAdmin = role === "administrador";
  const ahora = ahoraMs();

  const [comprasDb, almacenesDb] = await Promise.all([
    db
      .select()
      .from(compra)
      .orderBy(desc(compra.fecha), desc(compra.creadoEn))
      .limit(200),
    db.select().from(almacen),
  ]);

  const compraIds = comprasDb.map((c) => c.id);
  const itemsDb =
    compraIds.length > 0
      ? await db
          .select()
          .from(compraItem)
          .where(inArray(compraItem.compraId, compraIds))
          .orderBy(asc(compraItem.renglon))
      : [];

  const almPorId = new Map(almacenesDb.map((a) => [a.id, a.nombre]));
  const itemsPorCompra = new Map<string, CompraFila["items"]>();

  for (const it of itemsDb) {
    const lista = itemsPorCompra.get(it.compraId) ?? [];
    lista.push({
      id: it.id,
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
    });
    itemsPorCompra.set(it.compraId, lista);
  }

  const filas: CompraFila[] = comprasDb.map((c) => ({
    id: c.id,
    numero: c.numero,
    numeroFactura: c.numeroFactura,
    fechaTexto: fmtFecha.format(c.fecha),
    fechaRegistroTexto: fmtFechaHora.format(c.creadoEn),
    creadoMs: c.creadoEn.getTime(),
    condicionPago: c.condicionPago,
    estado: c.estado,
    proveedorCodigo: c.proveedorCodigo,
    proveedorRif: c.proveedorRif,
    proveedorNombre: c.proveedorNombre,
    almacenNombre: almPorId.get(c.almacenId) ?? "Principal",
    descripcion: c.descripcion,
    observacionFinal: c.observacionFinal,
    subtotal: c.subtotal,
    descuentoPct: c.descuentoPct,
    descuentoMonto: c.descuentoMonto,
    recargoMonto: c.recargoMonto,
    ivaMonto: c.ivaMonto,
    total: c.total,
    tasaCambio: c.tasaCambio,
    montoBs: c.montoBs,
    monedaPago: c.monedaPago,
    estadoPago: c.estadoPago,
    montoPagado: c.montoPagado,
    montoPagadoUsd: c.montoPagadoUsd,
    saldoPendienteUsd: c.saldoPendienteUsd,
    usuarioNombre: c.usuarioNombre,
    items: itemsPorCompra.get(c.id) ?? [],
  }));

  return (
    <ComprasLista
      compras={filas}
      puedeEditar={puedeEditar}
      esAdmin={esAdmin}
      ahora={ahora}
    />
  );
}
