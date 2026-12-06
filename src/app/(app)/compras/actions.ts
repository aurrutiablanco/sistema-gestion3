"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { almacen, compra, compraItem, movimiento, producto } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ipDe, registrar } from "@/lib/auditoria";
import {
  ESCALA_CANTIDAD,
  aDinero,
  aMilesimas,
  formatoDinero,
  leerNumero,
} from "@/lib/inventario/numeros";
import {
  anularMovimiento,
  registrarMovimiento,
  type Actor,
} from "@/lib/inventario/servicio";

export type ResultadoCompra = {
  ok: boolean;
  mensaje: string;
  compraId?: string;
};

const ESCALA_PCT = 100; // 16% = 1600, 100% = 10000

function refrescarCompras() {
  revalidatePath("/compras");
  revalidatePath("/compras/nueva");
  revalidatePath("/inventario");
  revalidatePath("/inventario/movimientos");
  revalidatePath("/usuarios/bitacora");
}

async function exigirEdicionCompras(): Promise<{ actor: Actor }> {
  const session = await getSession();
  if (!session) throw new Error("Debes iniciar sesión para continuar.");
  if (!puede(session.user.role, "compras", "editar")) {
    throw new Error("Tu rol no tiene permiso para registrar o modificar compras.");
  }
  const ip = ipDe(await headers());
  return {
    actor: {
      id: session.user.id,
      nombre: session.user.name,
      ip,
    },
  };
}

function parsearFecha(texto: string): Date | null {
  const t = texto.trim();
  if (!t) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(t) ? `${t}T12:00:00` : t;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function costoNetoEfectivo(
  costoUnitario: number,
  descRenglonPct: number,
  descGlobalPct: number
) {
  if (costoUnitario <= 0) return 0;
  const trasRenglon = Math.round((costoUnitario * (10000 - descRenglonPct)) / 10000);
  return Math.round((trasRenglon * (10000 - descGlobalPct)) / 10000);
}

async function ingresarItemsAlInventario(params: {
  compraId: string;
  numero: string;
  proveedorNombre: string;
  fecha: Date;
  descuentoGlobalPct: number;
  items: {
    productoId: string;
    almacenId: string;
    cantidadIngresada: number;
    enEmpaques: boolean;
    costoUnitario: number;
    descuentoPct: number;
  }[];
  actor: Actor;
}) {
  const creados: string[] = [];
  const nota = `Compra ${params.numero} · ${params.proveedorNombre}`;

  try {
    for (const it of params.items) {
      const costoEfectivo = costoNetoEfectivo(
        it.costoUnitario,
        it.descuentoPct,
        params.descuentoGlobalPct
      );
      const res = await registrarMovimiento({
        tipo: "entrada",
        motivo: "compra",
        productoId: it.productoId,
        almacenId: it.almacenId,
        fecha: params.fecha,
        cantidadIngresada: it.cantidadIngresada,
        enEmpaques: it.enEmpaques,
        costoUnitario: costoEfectivo > 0 ? costoEfectivo : null,
        nota,
        origen: "compra",
        referenciaId: params.compraId,
        actor: params.actor,
      });
      creados.push(res.grupoId);
    }
  } catch (err) {
    // Si algún renglón falla, revertimos los movimientos que ya se habían registrado
    for (const grupoId of creados) {
      try {
        await anularMovimiento(grupoId, params.actor, `Reversión por error al procesar compra ${params.numero}`);
      } catch {
        // Ignoramos error secundario de rollback
      }
    }
    throw err;
  }
}

/* ───────────────────── Crear Compra ───────────────────── */

const esquemaItem = z.object({
  productoId: z.string().min(1, "Selecciona un producto."),
  almacenId: z.string().min(1, "Selecciona un almacén."),
  cantidadTexto: z.string().trim().min(1, "Indica la cantidad."),
  enEmpaques: z.boolean().default(false),
  costoTexto: z.string().trim().min(1, "Indica el costo unitario."),
  costoEsPorEmpaque: z.boolean().default(false),
  descuentoPctTexto: z.string().trim().optional().nullable(),
  ivaPct: z.number().int().min(0).max(10000).default(0),
});

const esquemaCompra = z.object({
  numero: z.string().trim().min(1, "Indica el número de compra o factura.").max(40),
  fechaTexto: z.string().trim().min(1, "Indica la fecha de la compra."),
  fechaEntregaTexto: z.string().trim().optional().nullable(),
  condicionPago: z.enum(["contado", "credito"]).default("contado"),
  proveedorRif: z.string().trim().max(30).optional().nullable(),
  proveedorNombre: z.string().trim().min(2, "Escribe el nombre del proveedor.").max(120),
  almacenId: z.string().min(1, "Elige el almacén principal de la compra."),
  descripcion: z.string().trim().max(300).optional().nullable(),
  descuentoPctTexto: z.string().trim().optional().nullable(),
  recargoMontoTexto: z.string().trim().optional().nullable(),
  procesar: z.boolean().default(true),
  items: z.array(esquemaItem).min(1, "Agrega al menos un producto a la compra."),
});

export type DatosCompraItem = z.infer<typeof esquemaItem>;
export type DatosCompra = z.infer<typeof esquemaCompra>;

export async function crearCompraAction(datos: DatosCompra): Promise<ResultadoCompra> {
  try {
    const { actor } = await exigirEdicionCompras();
    const parsed = esquemaCompra.safeParse(datos);
    if (!parsed.success) {
      return {
        ok: false,
        mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos de la compra.",
      };
    }
    const d = parsed.data;

    const fecha = parsearFecha(d.fechaTexto);
    if (!fecha) return { ok: false, mensaje: "La fecha de la compra no es válida." };

    let fechaEntrega: Date | null = null;
    if (d.fechaEntregaTexto?.trim()) {
      fechaEntrega = parsearFecha(d.fechaEntregaTexto);
      if (!fechaEntrega) {
        return { ok: false, mensaje: "La fecha de entrega no es válida." };
      }
    }

    const descGlobalNum = d.descuentoPctTexto ? leerNumero(d.descuentoPctTexto) : 0;
    if (descGlobalNum == null || descGlobalNum < 0 || descGlobalNum > 100) {
      return { ok: false, mensaje: "El descuento global debe estar entre 0% y 100%." };
    }
    const descGlobalPct = Math.round(descGlobalNum * ESCALA_PCT);

    const recargoNum = d.recargoMontoTexto ? leerNumero(d.recargoMontoTexto) : 0;
    if (recargoNum == null || recargoNum < 0) {
      return { ok: false, mensaje: "El recargo/flete no puede ser negativo." };
    }
    const recargoMonto = aDinero(recargoNum);

    // Verificar productos y almacenes involucrados
    const prodIds = [...new Set(d.items.map((i) => i.productoId))];
    const almIds = [...new Set([d.almacenId, ...d.items.map((i) => i.almacenId)])];

    const [productosDb, almacenesDb] = await Promise.all([
      db.select().from(producto).where(inArray(producto.id, prodIds)),
      db.select().from(almacen).where(inArray(almacen.id, almIds)),
    ]);

    const prodMap = new Map(productosDb.map((p) => [p.id, p]));
    const almMap = new Map(almacenesDb.map((a) => [a.id, a]));

    if (!almMap.has(d.almacenId)) {
      return { ok: false, mensaje: "El almacén principal seleccionado no existe." };
    }

    type ItemCalculado = {
      renglon: number;
      productoId: string;
      productoCodigo: string;
      productoNombre: string;
      medida: "unidad" | "peso";
      almacenId: string;
      cantidad: number;
      cantidadIngresada: number;
      enEmpaques: boolean;
      empaqueNombre: string | null;
      costoUnitario: number;
      descuentoPct: number;
      ivaPct: number;
      neto: number;
      ivaMonto: number;
    };

    const itemsCalculados: ItemCalculado[] = [];
    let subtotal = 0;

    for (let idx = 0; idx < d.items.length; idx++) {
      const it = d.items[idx];
      const renglon = idx + 1;
      const prod = prodMap.get(it.productoId);
      if (!prod) {
        return { ok: false, mensaje: `El producto del renglón #${renglon} no existe.` };
      }
      if (!almMap.has(it.almacenId)) {
        return { ok: false, mensaje: `El almacén del renglón #${renglon} no existe.` };
      }

      const cantNum = leerNumero(it.cantidadTexto);
      if (cantNum == null || cantNum <= 0) {
        return {
          ok: false,
          mensaje: `La cantidad del renglón #${renglon} (${prod.nombre}) debe ser mayor que cero.`,
        };
      }
      const cantidadIngresada = aMilesimas(cantNum);

      let cantidadBase = cantidadIngresada;
      const usarEmpaque = Boolean(it.enEmpaques);
      if (usarEmpaque) {
        if (!prod.empaqueFactor || prod.empaqueFactor <= 0) {
          return {
            ok: false,
            mensaje: `El producto "${prod.nombre}" no tiene factor de empaque configurado.`,
          };
        }
        cantidadBase = Math.round(
          (cantidadIngresada * prod.empaqueFactor) / ESCALA_CANTIDAD
        );
        if (cantidadBase <= 0) {
          return {
            ok: false,
            mensaje: `La cantidad convertida del renglón #${renglon} es demasiado pequeña.`,
          };
        }
      }

      const costoNum = leerNumero(it.costoTexto);
      if (costoNum == null || costoNum < 0) {
        return {
          ok: false,
          mensaje: `El costo del renglón #${renglon} (${prod.nombre}) no es válido.`,
        };
      }
      let costoUnitario = aDinero(costoNum);
      if (usarEmpaque && it.costoEsPorEmpaque && prod.empaqueFactor && prod.empaqueFactor > 0) {
        costoUnitario = Math.round((costoUnitario * ESCALA_CANTIDAD) / prod.empaqueFactor);
      }

      const descItemNum = it.descuentoPctTexto ? leerNumero(it.descuentoPctTexto) : 0;
      if (descItemNum == null || descItemNum < 0 || descItemNum > 100) {
        return {
          ok: false,
          mensaje: `El descuento del renglón #${renglon} debe estar entre 0% y 100%.`,
        };
      }
      const descItemPct = Math.round(descItemNum * ESCALA_PCT);

      const bruto = Math.round((cantidadBase * costoUnitario) / ESCALA_CANTIDAD);
      const descItemMonto = Math.round((bruto * descItemPct) / 10000);
      const neto = bruto - descItemMonto;

      // Base imponible del renglón tras descuento global proporcional
      const baseImponible = Math.round((neto * (10000 - descGlobalPct)) / 10000);
      const ivaItemMonto = Math.round((baseImponible * it.ivaPct) / 10000);

      subtotal += neto;
      itemsCalculados.push({
        renglon,
        productoId: prod.id,
        productoCodigo: prod.codigo,
        productoNombre: prod.nombre,
        medida: prod.medida,
        almacenId: it.almacenId,
        cantidad: cantidadBase,
        cantidadIngresada,
        enEmpaques: usarEmpaque,
        empaqueNombre: usarEmpaque ? prod.empaqueNombre : null,
        costoUnitario,
        descuentoPct: descItemPct,
        ivaPct: it.ivaPct,
        neto,
        ivaMonto: ivaItemMonto,
      });
    }

    const descuentoMonto = Math.round((subtotal * descGlobalPct) / 10000);
    const ivaMonto = itemsCalculados.reduce((acc, it) => acc + it.ivaMonto, 0);
    const total = subtotal - descuentoMonto + recargoMonto + ivaMonto;

    const numeroLimpio = d.numero.toUpperCase();
    const proveedorRif = d.proveedorRif?.trim() ? d.proveedorRif.trim().toUpperCase() : null;
    const ahora = new Date();
    const compraId = crypto.randomUUID();

    // Guardar cabecera + renglones inicialmente como pendiente si se va a procesar,
    // y confirmar después de registrar inventario (para integridad total).
    await db.transaction(async (tx) => {
      await tx.insert(compra).values({
        id: compraId,
        numero: numeroLimpio,
        fecha,
        fechaEntrega,
        condicionPago: d.condicionPago,
        estado: "pendiente",
        proveedorId: null,
        proveedorRif,
        proveedorNombre: d.proveedorNombre,
        almacenId: d.almacenId,
        descripcion: d.descripcion?.trim() || null,
        subtotal,
        descuentoPct: descGlobalPct,
        descuentoMonto,
        recargoMonto,
        ivaMonto,
        total,
        usuarioId: actor.id,
        usuarioNombre: actor.nombre,
        creadoEn: ahora,
        actualizadoEn: ahora,
      });

      await tx.insert(compraItem).values(
        itemsCalculados.map((it) => ({
          compraId,
          ...it,
        }))
      );
    });

    if (d.procesar) {
      try {
        await ingresarItemsAlInventario({
          compraId,
          numero: numeroLimpio,
          proveedorNombre: d.proveedorNombre,
          fecha,
          descuentoGlobalPct: descGlobalPct,
          items: itemsCalculados,
          actor,
        });

        await db
          .update(compra)
          .set({ estado: "confirmada", actualizadoEn: new Date() })
          .where(eq(compra.id, compraId));
      } catch (err) {
        // Eliminamos la compra recién creada si falló el ingreso al inventario
        await db.delete(compra).where(eq(compra.id, compraId));
        throw err;
      }
    }

    await registrar({
      categoria: "compras",
      accion: d.procesar ? "compras.procesada" : "compras.creada",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: compraId,
      objetivoNombre: `${numeroLimpio} (${d.proveedorNombre})`,
      detalle: `${itemsCalculados.length} ${itemsCalculados.length === 1 ? "renglón" : "renglones"} · Total ${formatoDinero(total)} · ${d.condicionPago === "credito" ? "Crédito" : "Contado"}`,
      ip: actor.ip,
    });

    refrescarCompras();
    return {
      ok: true,
      compraId,
      mensaje: d.procesar
        ? `Compra ${numeroLimpio} procesada e ingresada al inventario.`
        : `Compra ${numeroLimpio} guardada como pendiente.`,
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo registrar la compra.",
    };
  }
}

/* ───────────────────── Procesar Compra Pendiente ───────────────────── */

export async function procesarCompraAction(compraId: string): Promise<ResultadoCompra> {
  try {
    const { actor } = await exigirEdicionCompras();

    const [doc] = await db
      .select()
      .from(compra)
      .where(eq(compra.id, compraId))
      .limit(1);

    if (!doc) return { ok: false, mensaje: "La compra no existe." };
    if (doc.estado === "confirmada") {
      return { ok: false, mensaje: "Esta compra ya fue procesada." };
    }
    if (doc.estado === "anulada") {
      return { ok: false, mensaje: "No se puede procesar una compra anulada." };
    }

    const items = await db
      .select()
      .from(compraItem)
      .where(eq(compraItem.compraId, compraId))
      .orderBy(asc(compraItem.renglon));

    if (items.length === 0) {
      return { ok: false, mensaje: "La compra no tiene renglones para procesar." };
    }

    await ingresarItemsAlInventario({
      compraId: doc.id,
      numero: doc.numero,
      proveedorNombre: doc.proveedorNombre,
      fecha: doc.fecha,
      descuentoGlobalPct: doc.descuentoPct,
      items,
      actor,
    });

    await db
      .update(compra)
      .set({ estado: "confirmada", actualizadoEn: new Date() })
      .where(eq(compra.id, doc.id));

    await registrar({
      categoria: "compras",
      accion: "compras.procesada",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: doc.id,
      objetivoNombre: `${doc.numero} (${doc.proveedorNombre})`,
      detalle: `${items.length} ${items.length === 1 ? "renglón" : "renglones"} · Total ${formatoDinero(doc.total)}`,
      ip: actor.ip,
    });

    refrescarCompras();
    return {
      ok: true,
      compraId: doc.id,
      mensaje: `Compra ${doc.numero} procesada y cargada al inventario.`,
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo procesar la compra.",
    };
  }
}

/* ───────────────────── Anular Compra ───────────────────── */

export async function anularCompraAction(
  compraId: string,
  motivo?: string
): Promise<ResultadoCompra> {
  try {
    const { actor } = await exigirEdicionCompras();

    const [doc] = await db
      .select()
      .from(compra)
      .where(eq(compra.id, compraId))
      .limit(1);

    if (!doc) return { ok: false, mensaje: "La compra no existe." };
    if (doc.estado === "anulada") {
      return { ok: false, mensaje: "Esta compra ya está anulada." };
    }

    const estabaProcesada = doc.estado === "confirmada";

    if (estabaProcesada) {
      const movs = await db
        .select({ grupoId: movimiento.grupoId })
        .from(movimiento)
        .where(
          and(
            eq(movimiento.origen, "compra"),
            eq(movimiento.referenciaId, doc.id),
            eq(movimiento.anulado, false),
            ne(movimiento.motivo, "anulacion")
          )
        );

      const gruposUnicos = [...new Set(movs.map((m) => m.grupoId))];
      const notaRev = motivo?.trim()
        ? `Anulación compra ${doc.numero}: ${motivo.trim()}`
        : `Anulación de compra ${doc.numero}`;

      for (const grupoId of gruposUnicos) {
        await anularMovimiento(grupoId, actor, notaRev);
      }
    }

    await db
      .update(compra)
      .set({ estado: "anulada", actualizadoEn: new Date() })
      .where(eq(compra.id, doc.id));

    await registrar({
      categoria: "compras",
      accion: "compras.anulada",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: doc.id,
      objetivoNombre: `${doc.numero} (${doc.proveedorNombre})`,
      detalle:
        motivo?.trim() ||
        (estabaProcesada
          ? "Compra anulada y movimientos de inventario revertidos"
          : "Compra pendiente anulada"),
      ip: actor.ip,
    });

    refrescarCompras();
    return {
      ok: true,
      compraId: doc.id,
      mensaje: estabaProcesada
        ? `Compra ${doc.numero} anulada y stock revertido en inventario.`
        : `Compra ${doc.numero} anulada.`,
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo anular la compra.",
    };
  }
}
