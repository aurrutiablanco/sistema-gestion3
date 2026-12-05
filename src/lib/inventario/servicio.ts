import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { almacen, existencia, movimiento, producto } from "@/db/schema";
import { registrar } from "@/lib/auditoria";
import {
  ESCALA_CANTIDAD,
  formatoCantidad,
  nuevoCostoPromedio,
} from "@/lib/inventario/numeros";

export type TipoMovimiento = "entrada" | "salida" | "ajuste" | "traslado";
export type MotivoMovimiento =
  | "compra"
  | "devolucion"
  | "ajuste_positivo"
  | "venta"
  | "merma"
  | "consumo"
  | "ajuste_negativo"
  | "conteo"
  | "traslado"
  | "anulacion";

export type Actor = {
  id: string;
  nombre: string;
  ip?: string | null;
};

export type EntradaMovimiento = {
  tipo: TipoMovimiento;
  motivo: MotivoMovimiento;
  productoId: string;
  almacenId: string;
  almacenDestinoId?: string | null;
  fecha: Date;
  cantidadIngresada: number;
  enEmpaques: boolean;
  costoUnitario?: number | null;
  precioUnitario?: number | null;
  nota?: string | null;
  origen?: string;
  referenciaId?: string | null;
  actor: Actor;
};

export async function registrarMovimiento(entrada: EntradaMovimiento) {
  if (entrada.cantidadIngresada <= 0) {
    throw new Error("La cantidad debe ser mayor que cero.");
  }

  const [prod] = await db
    .select()
    .from(producto)
    .where(eq(producto.id, entrada.productoId))
    .limit(1);

  if (!prod) throw new Error("El producto no existe.");

  let cantidadBase = entrada.cantidadIngresada;
  if (entrada.enEmpaques) {
    if (!prod.empaqueFactor || prod.empaqueFactor <= 0) {
      throw new Error("Este producto no tiene configurado un empaque/bulto.");
    }
    cantidadBase = Math.round(
      (entrada.cantidadIngresada * prod.empaqueFactor) / ESCALA_CANTIDAD
    );
    if (cantidadBase <= 0) {
      throw new Error("La cantidad convertida debe ser mayor que cero.");
    }
  }

  const [almOrigen] = await db
    .select()
    .from(almacen)
    .where(eq(almacen.id, entrada.almacenId))
    .limit(1);
  if (!almOrigen) throw new Error("El almacén seleccionado no existe.");

  let almDestino: typeof almOrigen | null = null;
  if (entrada.tipo === "traslado") {
    if (!entrada.almacenDestinoId || entrada.almacenDestinoId === entrada.almacenId) {
      throw new Error("Elige un almacén de destino distinto al de origen.");
    }
    const [dest] = await db
      .select()
      .from(almacen)
      .where(eq(almacen.id, entrada.almacenDestinoId))
      .limit(1);
    if (!dest) throw new Error("El almacén de destino no existe.");
    almDestino = dest;
  }

  const grupoId = crypto.randomUUID();
  const ahora = new Date();
  const origen = entrada.origen ?? "manual";

  const resultado = await db.transaction(async (tx) => {
    const [exOrigen] = await tx
      .select()
      .from(existencia)
      .where(
        and(
          eq(existencia.productoId, prod.id),
          eq(existencia.almacenId, almOrigen.id)
        )
      )
      .limit(1);

    const stockOrigenActual = exOrigen?.cantidad ?? 0;

    if (entrada.tipo === "traslado" && almDestino) {
      const [exDestino] = await tx
        .select()
        .from(existencia)
        .where(
          and(
            eq(existencia.productoId, prod.id),
            eq(existencia.almacenId, almDestino.id)
          )
        )
        .limit(1);

      const saldoOrigen = stockOrigenActual - cantidadBase;
      const saldoDestino = (exDestino?.cantidad ?? 0) + cantidadBase;

      await tx
        .insert(existencia)
        .values({
          productoId: prod.id,
          almacenId: almOrigen.id,
          cantidad: saldoOrigen,
          actualizadoEn: ahora,
        })
        .onConflictDoUpdate({
          target: [existencia.productoId, existencia.almacenId],
          set: { cantidad: saldoOrigen, actualizadoEn: ahora },
        });

      await tx
        .insert(existencia)
        .values({
          productoId: prod.id,
          almacenId: almDestino.id,
          cantidad: saldoDestino,
          actualizadoEn: ahora,
        })
        .onConflictDoUpdate({
          target: [existencia.productoId, existencia.almacenId],
          set: { cantidad: saldoDestino, actualizadoEn: ahora },
        });

      await tx.insert(movimiento).values([
        {
          grupoId,
          fecha: entrada.fecha,
          tipo: "traslado",
          motivo: "traslado",
          productoId: prod.id,
          almacenId: almOrigen.id,
          cantidad: -cantidadBase,
          saldo: saldoOrigen,
          cantidadIngresada: entrada.cantidadIngresada,
          enEmpaques: entrada.enEmpaques,
          nota: entrada.nota?.trim() || `Traslado hacia ${almDestino.nombre}`,
          origen,
          referenciaId: entrada.referenciaId ?? null,
          usuarioId: entrada.actor.id,
          usuarioNombre: entrada.actor.nombre,
        },
        {
          grupoId,
          fecha: entrada.fecha,
          tipo: "traslado",
          motivo: "traslado",
          productoId: prod.id,
          almacenId: almDestino.id,
          cantidad: cantidadBase,
          saldo: saldoDestino,
          cantidadIngresada: entrada.cantidadIngresada,
          enEmpaques: entrada.enEmpaques,
          nota: entrada.nota?.trim() || `Traslado desde ${almOrigen.nombre}`,
          origen,
          referenciaId: entrada.referenciaId ?? null,
          usuarioId: entrada.actor.id,
          usuarioNombre: entrada.actor.nombre,
        },
      ]);

      return { grupoId, saldo: saldoOrigen };
    }

    const esNegativo =
      entrada.tipo === "salida" ||
      (entrada.tipo === "ajuste" && entrada.motivo === "ajuste_negativo");
    const delta = esNegativo ? -cantidadBase : cantidadBase;
    const nuevoSaldo = stockOrigenActual + delta;

    if (
      !esNegativo &&
      entrada.costoUnitario != null &&
      entrada.costoUnitario > 0
    ) {
      const [totalRow] = await tx
        .select({
          total: sql<number>`coalesce(sum(${existencia.cantidad}), 0)`,
        })
        .from(existencia)
        .where(eq(existencia.productoId, prod.id));

      const stockTotalPrevio = Number(totalRow?.total ?? 0);
      const costoActualizado = nuevoCostoPromedio(
        stockTotalPrevio,
        prod.costoPromedio,
        cantidadBase,
        entrada.costoUnitario
      );

      await tx
        .update(producto)
        .set({ costoPromedio: costoActualizado, actualizadoEn: ahora })
        .where(eq(producto.id, prod.id));
    }

    await tx
      .insert(existencia)
      .values({
        productoId: prod.id,
        almacenId: almOrigen.id,
        cantidad: nuevoSaldo,
        actualizadoEn: ahora,
      })
      .onConflictDoUpdate({
        target: [existencia.productoId, existencia.almacenId],
        set: { cantidad: nuevoSaldo, actualizadoEn: ahora },
      });

    await tx.insert(movimiento).values({
      grupoId,
      fecha: entrada.fecha,
      tipo: entrada.tipo,
      motivo: entrada.motivo,
      productoId: prod.id,
      almacenId: almOrigen.id,
      cantidad: delta,
      saldo: nuevoSaldo,
      cantidadIngresada: entrada.cantidadIngresada,
      enEmpaques: entrada.enEmpaques,
      costoUnitario: !esNegativo ? (entrada.costoUnitario ?? null) : null,
      precioUnitario: esNegativo ? (entrada.precioUnitario ?? null) : null,
      nota: entrada.nota?.trim() || null,
      origen,
      referenciaId: entrada.referenciaId ?? null,
      usuarioId: entrada.actor.id,
      usuarioNombre: entrada.actor.nombre,
    });

    return { grupoId, saldo: nuevoSaldo };
  });

  await registrar({
    categoria: "inventario",
    accion: `inventario.${entrada.tipo}`,
    actorId: entrada.actor.id,
    actorNombre: entrada.actor.nombre,
    objetivoId: prod.id,
    objetivoNombre: `${prod.nombre} (${prod.codigo})`,
    detalle: `${formatoCantidad(cantidadBase, prod.medida)} · ${almOrigen.nombre}${almDestino ? ` → ${almDestino.nombre}` : ""}`,
    ip: entrada.actor.ip ?? null,
  });

  return resultado;
}

export async function anularMovimiento(
  grupoId: string,
  actor: Actor,
  nota?: string | null
) {
  const originales = await db
    .select()
    .from(movimiento)
    .where(eq(movimiento.grupoId, grupoId));

  if (originales.length === 0) {
    throw new Error("No se encontró el movimiento.");
  }
  if (originales.some((m) => m.anulado)) {
    throw new Error("Este movimiento ya fue anulado.");
  }
  if (originales.some((m) => m.motivo === "anulacion")) {
    throw new Error("No se puede anular una anulación.");
  }

  const [prod] = await db
    .select()
    .from(producto)
    .where(eq(producto.id, originales[0].productoId))
    .limit(1);

  const nuevoGrupoId = crypto.randomUUID();
  const ahora = new Date();

  await db.transaction(async (tx) => {
    await tx
      .update(movimiento)
      .set({ anulado: true })
      .where(eq(movimiento.grupoId, grupoId));

    for (const orig of originales) {
      const [ex] = await tx
        .select()
        .from(existencia)
        .where(
          and(
            eq(existencia.productoId, orig.productoId),
            eq(existencia.almacenId, orig.almacenId)
          )
        )
        .limit(1);

      const deltaInverso = -orig.cantidad;
      const nuevoSaldo = (ex?.cantidad ?? 0) + deltaInverso;

      await tx
        .insert(existencia)
        .values({
          productoId: orig.productoId,
          almacenId: orig.almacenId,
          cantidad: nuevoSaldo,
          actualizadoEn: ahora,
        })
        .onConflictDoUpdate({
          target: [existencia.productoId, existencia.almacenId],
          set: { cantidad: nuevoSaldo, actualizadoEn: ahora },
        });

      await tx.insert(movimiento).values({
        grupoId: nuevoGrupoId,
        fecha: ahora,
        tipo: "ajuste",
        motivo: "anulacion",
        productoId: orig.productoId,
        almacenId: orig.almacenId,
        cantidad: deltaInverso,
        saldo: nuevoSaldo,
        cantidadIngresada: orig.cantidadIngresada,
        enEmpaques: orig.enEmpaques,
        costoUnitario: orig.costoUnitario,
        precioUnitario: orig.precioUnitario,
        nota: nota?.trim() || "Anulación de movimiento",
        origen: "manual",
        anulaA: grupoId,
        anulado: false,
        usuarioId: actor.id,
        usuarioNombre: actor.nombre,
      });
    }
  });

  await registrar({
    categoria: "inventario",
    accion: "inventario.anulacion",
    actorId: actor.id,
    actorNombre: actor.nombre,
    objetivoId: originales[0].productoId,
    objetivoNombre: prod ? `${prod.nombre} (${prod.codigo})` : originales[0].productoId,
    detalle: nota?.trim() || "Movimiento anulado",
    ip: actor.ip ?? null,
  });

  return { grupoId: nuevoGrupoId };
}
