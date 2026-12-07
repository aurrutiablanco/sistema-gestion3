"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { and, asc, count, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { almacen, compra, compraItem, movimiento, producto, proveedor } from "@/db/schema";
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
import {
  bsAUsd,
  calcularMontoBs,
  parsearFechaFlexible,
  type EstadoPago,
  type MonedaPago,
} from "@/lib/compras/formato";

export type ResultadoCompra = {
  ok: boolean;
  mensaje: string;
  compraId?: string;
};

const ESCALA_PCT = 100; // 16% = 1600, 100% = 10000

function refrescarCompras(compraId?: string) {
  revalidatePath("/compras");
  revalidatePath("/compras/nueva");
  if (compraId) {
    revalidatePath(`/compras/${compraId}/factura`);
    revalidatePath(`/compras/${compraId}/editar`);
  }
  revalidatePath("/inventario");
  revalidatePath("/inventario/movimientos");
  revalidatePath("/usuarios/bitacora");
}

async function exigirEdicionCompras(): Promise<{ actor: Actor; esAdmin: boolean }> {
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
    esAdmin: session.user.role === "administrador",
  };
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
    for (const grupoId of creados) {
      try {
        await anularMovimiento(
          grupoId,
          params.actor,
          `Reversión por error al procesar compra ${params.numero}`
        );
      } catch {
        // Ignoramos error secundario de rollback
      }
    }
    throw err;
  }
}

async function revertirMovimientosDeCompra(
  compraId: string,
  notaRev: string,
  actor: Actor
) {
  const movs = await db
    .select({ grupoId: movimiento.grupoId })
    .from(movimiento)
    .where(
      and(
        eq(movimiento.origen, "compra"),
        eq(movimiento.referenciaId, compraId),
        eq(movimiento.anulado, false),
        ne(movimiento.motivo, "anulacion")
      )
    );

  const gruposUnicos = [...new Set(movs.map((m) => m.grupoId))];
  for (const grupoId of gruposUnicos) {
    await anularMovimiento(grupoId, actor, notaRev);
  }
}

/* ───────────────────── Validación y Cálculo Común ───────────────────── */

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
  numero: z.string().trim().min(1, "Indica el correlativo de compra.").max(40),
  numeroFactura: z.string().trim().max(50).optional().nullable(),
  fechaTexto: z.string().trim().min(1, "Indica la fecha de la factura."),
  fechaEntregaTexto: z.string().trim().optional().nullable(),
  condicionPago: z.enum(["contado", "credito"]).default("contado"),
  proveedorId: z.string().trim().optional().nullable(),
  proveedorCodigo: z.string().trim().max(30).optional().nullable(),
  proveedorRif: z.string().trim().max(30).optional().nullable(),
  proveedorNombre: z.string().trim().min(2, "Escribe o selecciona un proveedor.").max(140),
  almacenId: z.string().min(1, "Elige el almacén principal de la compra."),
  descripcion: z.string().trim().max(300).optional().nullable(),
  descuentoPctTexto: z.string().trim().optional().nullable(),
  recargoMontoTexto: z.string().trim().optional().nullable(),
  // Multimoneda y pago
  tasaCambioTexto: z.string().trim().optional().nullable(),
  monedaPago: z.enum(["USD", "VES", "EUR", "USDT"]).default("USD"),
  estadoPago: z.enum(["pagado", "abonado", "pendiente"]).default("pagado"),
  montoPagadoTexto: z.string().trim().optional().nullable(),
  equivalenteUsdTexto: z.string().trim().optional().nullable(), // opcional cuando monedaPago = EUR
  observacionFinal: z.string().trim().max(400).optional().nullable(),
  procesar: z.boolean().default(true),
  items: z.array(esquemaItem).min(1, "Agrega al menos un producto a la compra."),
});

export type DatosCompraItem = z.infer<typeof esquemaItem>;
export type DatosCompra = z.infer<typeof esquemaCompra>;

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

async function validarYCalcularCompra(
  datos: DatosCompra,
  exigirProveedorRegistrado = false
) {
  const parsed = esquemaCompra.safeParse(datos);
  if (!parsed.success) {
    return {
      ok: false as const,
      mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos de la compra.",
    };
  }
  const d = parsed.data;

  const fecha = parsearFechaFlexible(d.fechaTexto);
  if (!fecha) {
    return {
      ok: false as const,
      mensaje: "La fecha de la factura no es válida (usa DD/MM/AAAA).",
    };
  }

  let fechaEntrega: Date | null = null;
  if (d.fechaEntregaTexto?.trim()) {
    fechaEntrega = parsearFechaFlexible(d.fechaEntregaTexto);
    if (!fechaEntrega) {
      return { ok: false as const, mensaje: "La fecha de entrega no es válida." };
    }
  }

  const descGlobalNum = d.descuentoPctTexto ? leerNumero(d.descuentoPctTexto) : 0;
  if (descGlobalNum == null || descGlobalNum < 0 || descGlobalNum > 100) {
    return { ok: false as const, mensaje: "El descuento global debe estar entre 0% y 100%." };
  }
  const descGlobalPct = Math.round(descGlobalNum * ESCALA_PCT);

  const recargoNum = d.recargoMontoTexto ? leerNumero(d.recargoMontoTexto) : 0;
  if (recargoNum == null || recargoNum < 0) {
    return { ok: false as const, mensaje: "El recargo/flete no puede ser negativo." };
  }
  const recargoMonto = aDinero(recargoNum);

  const tasaNum = d.tasaCambioTexto ? leerNumero(d.tasaCambioTexto) : 0;
  if (tasaNum == null || tasaNum < 0) {
    return { ok: false as const, mensaje: "La tasa de cambio del día no es válida." };
  }
  const tasaCambio = aDinero(tasaNum);

  // Verificar proveedor si viene enlazado
  let proveedorId: string | null = d.proveedorId?.trim() || null;
  let proveedorCodigo: string | null = d.proveedorCodigo?.trim()
    ? d.proveedorCodigo.trim().toUpperCase()
    : null;
  let proveedorRif: string | null = d.proveedorRif?.trim()
    ? d.proveedorRif.trim().toUpperCase()
    : null;
  let proveedorNombre = d.proveedorNombre.trim();

  if (proveedorId) {
    const [provDb] = await db
      .select()
      .from(proveedor)
      .where(eq(proveedor.id, proveedorId))
      .limit(1);
    if (provDb) {
      proveedorCodigo = provDb.codigo;
      proveedorNombre = provDb.nombre;
      proveedorRif = provDb.rif;
    } else {
      proveedorId = null;
    }
  }

  if (exigirProveedorRegistrado && !proveedorId) {
    return {
      ok: false as const,
      mensaje: "Selecciona un proveedor registrado por código o con el buscador.",
    };
  }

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
    return { ok: false as const, mensaje: "El almacén principal seleccionado no existe." };
  }

  const itemsCalculados: ItemCalculado[] = [];
  let subtotal = 0;

  for (let idx = 0; idx < d.items.length; idx++) {
    const it = d.items[idx];
    const renglon = idx + 1;
    const prod = prodMap.get(it.productoId);
    if (!prod) {
      return { ok: false as const, mensaje: `El producto del renglón #${renglon} no existe.` };
    }
    if (!almMap.has(it.almacenId)) {
      return { ok: false as const, mensaje: `El almacén del renglón #${renglon} no existe.` };
    }

    const cantNum = leerNumero(it.cantidadTexto);
    if (cantNum == null || cantNum <= 0) {
      return {
        ok: false as const,
        mensaje: `La cantidad del renglón #${renglon} (${prod.nombre}) debe ser mayor que cero.`,
      };
    }
    const cantidadIngresada = aMilesimas(cantNum);

    let cantidadBase = cantidadIngresada;
    const usarEmpaque = Boolean(it.enEmpaques);
    if (usarEmpaque) {
      if (!prod.empaqueFactor || prod.empaqueFactor <= 0) {
        return {
          ok: false as const,
          mensaje: `El producto "${prod.nombre}" no tiene factor de empaque configurado.`,
        };
      }
      cantidadBase = Math.round(
        (cantidadIngresada * prod.empaqueFactor) / ESCALA_CANTIDAD
      );
      if (cantidadBase <= 0) {
        return {
          ok: false as const,
          mensaje: `La cantidad convertida del renglón #${renglon} es demasiado pequeña.`,
        };
      }
    }

    const costoNum = leerNumero(it.costoTexto);
    if (costoNum == null || costoNum < 0) {
      return {
        ok: false as const,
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
        ok: false as const,
        mensaje: `El descuento del renglón #${renglon} debe estar entre 0% y 100%.`,
      };
    }
    const descItemPct = Math.round(descItemNum * ESCALA_PCT);

    const bruto = Math.round((cantidadBase * costoUnitario) / ESCALA_CANTIDAD);
    const descItemMonto = Math.round((bruto * descItemPct) / 10000);
    const neto = bruto - descItemMonto;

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
  const montoBs = calcularMontoBs(total, tasaCambio);

  // Cálculo de pago multimoneda / abonos
  const monedaPago: MonedaPago = d.monedaPago;
  let estadoPago: EstadoPago = d.estadoPago;
  let montoPagado = 0;
  let montoPagadoUsd = 0;

  if (estadoPago === "pendiente") {
    montoPagado = 0;
    montoPagadoUsd = 0;
  } else {
    const pagadoNum = d.montoPagadoTexto?.trim() ? leerNumero(d.montoPagadoTexto) : null;
    if (estadoPago === "pagado" && pagadoNum == null) {
      montoPagado = monedaPago === "VES" && tasaCambio > 0 ? montoBs : total;
      montoPagadoUsd = total;
    } else {
      if (pagadoNum == null || pagadoNum < 0) {
        return { ok: false as const, mensaje: "El monto pagado o abonado no es válido." };
      }
      montoPagado = aDinero(pagadoNum);
      if (monedaPago === "VES") {
        if (tasaCambio <= 0 && montoPagado > 0) {
          return {
            ok: false as const,
            mensaje: "Indica la tasa del día (Bs/$) para registrar pagos en Bolívares.",
          };
        }
        montoPagadoUsd = bsAUsd(montoPagado, tasaCambio);
      } else if (monedaPago === "EUR" && d.equivalenteUsdTexto?.trim()) {
        const eqNum = leerNumero(d.equivalenteUsdTexto);
        if (eqNum == null || eqNum < 0) {
          return { ok: false as const, mensaje: "El equivalente en USD para Euros no es válido." };
        }
        montoPagadoUsd = aDinero(eqNum);
      } else {
        montoPagadoUsd = montoPagado;
      }
    }
  }

  const saldoPendienteUsd = Math.max(0, total - montoPagadoUsd);
  if (montoPagadoUsd <= 0) {
    estadoPago = "pendiente";
  } else if (saldoPendienteUsd <= 50) {
    // tolerancia de medio centavo por redondeo Bs
    estadoPago = "pagado";
  } else {
    estadoPago = "abonado";
  }

  return {
    ok: true as const,
    calculado: {
      numero: d.numero.toUpperCase(),
      numeroFactura: d.numeroFactura?.trim() ? d.numeroFactura.trim().toUpperCase() : null,
      fecha,
      fechaEntrega,
      condicionPago: d.condicionPago,
      proveedorId,
      proveedorCodigo,
      proveedorRif,
      proveedorNombre,
      almacenId: d.almacenId,
      descripcion: d.descripcion?.trim() || null,
      subtotal,
      descuentoPct: descGlobalPct,
      descuentoMonto,
      recargoMonto,
      ivaMonto,
      total,
      tasaCambio,
      montoBs,
      monedaPago,
      estadoPago,
      montoPagado,
      montoPagadoUsd,
      saldoPendienteUsd: estadoPago === "pagado" ? 0 : saldoPendienteUsd,
      observacionFinal: d.observacionFinal?.trim() || null,
      procesar: d.procesar,
      items: itemsCalculados,
    },
  };
}

/* ───────────────────── Crear Compra ───────────────────── */

export async function crearCompraAction(datos: DatosCompra): Promise<ResultadoCompra> {
  try {
    const { actor } = await exigirEdicionCompras();
    const resCalc = await validarYCalcularCompra(datos, true);
    if (!resCalc.ok) return resCalc;
    const c = resCalc.calculado;

    const ahora = new Date();
    const compraId = crypto.randomUUID();

    // Evitar colisión de correlativo si dos usuarios crean compras en paralelo
    let numeroFinal = c.numero;
    const [yaExiste] = await db
      .select({ id: compra.id })
      .from(compra)
      .where(eq(compra.numero, numeroFinal))
      .limit(1);

    if (yaExiste) {
      const [tot] = await db.select({ n: count() }).from(compra);
      let seq = (tot?.n ?? 0) + 1;
      for (let intento = 0; intento < 20; intento++) {
        const candidato = `CMP-${String(seq).padStart(4, "0")}`;
        const [dup] = await db
          .select({ id: compra.id })
          .from(compra)
          .where(eq(compra.numero, candidato))
          .limit(1);
        if (!dup) {
          numeroFinal = candidato;
          break;
        }
        seq++;
      }
    }

    await db.transaction(async (tx) => {
      await tx.insert(compra).values({
        id: compraId,
        numero: numeroFinal,
        numeroFactura: c.numeroFactura,
        fecha: c.fecha,
        fechaEntrega: c.fechaEntrega,
        condicionPago: c.condicionPago,
        estado: "pendiente",
        proveedorId: c.proveedorId,
        proveedorCodigo: c.proveedorCodigo,
        proveedorRif: c.proveedorRif,
        proveedorNombre: c.proveedorNombre,
        almacenId: c.almacenId,
        descripcion: c.descripcion,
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
        observacionFinal: c.observacionFinal,
        usuarioId: actor.id,
        usuarioNombre: actor.nombre,
        creadoEn: ahora,
        actualizadoEn: ahora,
      });

      await tx.insert(compraItem).values(
        c.items.map((it) => ({
          compraId,
          ...it,
        }))
      );
    });

    if (c.procesar) {
      try {
        await ingresarItemsAlInventario({
          compraId,
          numero: numeroFinal,
          proveedorNombre: c.proveedorNombre,
          fecha: c.fecha,
          descuentoGlobalPct: c.descuentoPct,
          items: c.items,
          actor,
        });

        await db
          .update(compra)
          .set({ estado: "confirmada", actualizadoEn: new Date() })
          .where(eq(compra.id, compraId));
      } catch (err) {
        await db.delete(compra).where(eq(compra.id, compraId));
        throw err;
      }
    }

    await registrar({
      categoria: "compras",
      accion: c.procesar ? "compras.procesada" : "compras.creada",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: compraId,
      objetivoNombre: `${numeroFinal} (${c.proveedorNombre})`,
      detalle: `${c.items.length} ${c.items.length === 1 ? "renglón" : "renglones"} · Total ${formatoDinero(c.total)} · ${c.monedaPago}`,
      ip: actor.ip,
    });

    refrescarCompras(compraId);
    return {
      ok: true,
      compraId,
      mensaje: c.procesar
        ? `Compra ${numeroFinal} confirmada e ingresada al inventario.`
        : `Compra ${numeroFinal} guardada como pendiente.`,
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo registrar la compra.",
    };
  }
}

/* ───────────────────── Editar Compra (SOLO ADMINISTRADOR) ───────────────────── */

export async function editarCompraAction(
  compraId: string,
  datos: DatosCompra
): Promise<ResultadoCompra> {
  try {
    const { actor, esAdmin } = await exigirEdicionCompras();
    if (!esAdmin) {
      return {
        ok: false,
        mensaje: "Solo los administradores pueden editar facturas de compra ya registradas.",
      };
    }

    const [existente] = await db
      .select()
      .from(compra)
      .where(eq(compra.id, compraId))
      .limit(1);

    if (!existente) return { ok: false, mensaje: "La compra no existe." };
    if (existente.estado === "anulada") {
      return { ok: false, mensaje: "No se puede editar una compra anulada." };
    }

    const resCalc = await validarYCalcularCompra(datos);
    if (!resCalc.ok) return resCalc;
    const c = resCalc.calculado;

    const estabaConfirmada = existente.estado === "confirmada";

    // 1. Si ya había entrado al inventario, revertimos limpiamente los movimientos previos
    if (estabaConfirmada) {
      await revertirMovimientosDeCompra(
        compraId,
        `Edición de compra ${existente.numero} por administrador (${actor.nombre})`,
        actor
      );
    }

    // 2. Actualizamos cabecera y renglones
    const ahora = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(compra)
        .set({
          numero: c.numero,
          numeroFactura: c.numeroFactura,
          fecha: c.fecha,
          fechaEntrega: c.fechaEntrega,
          condicionPago: c.condicionPago,
          estado: "pendiente",
          proveedorId: c.proveedorId,
          proveedorCodigo: c.proveedorCodigo,
          proveedorRif: c.proveedorRif,
          proveedorNombre: c.proveedorNombre,
          almacenId: c.almacenId,
          descripcion: c.descripcion,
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
          observacionFinal: c.observacionFinal,
          actualizadoEn: ahora,
        })
        .where(eq(compra.id, compraId));

      await tx.delete(compraItem).where(eq(compraItem.compraId, compraId));
      await tx.insert(compraItem).values(
        c.items.map((it) => ({
          compraId,
          ...it,
        }))
      );
    });

    // 3. Si el estatus elegido es confirmada, registramos las nuevas entradas en Inventario
    if (c.procesar) {
      await ingresarItemsAlInventario({
        compraId,
        numero: c.numero,
        proveedorNombre: c.proveedorNombre,
        fecha: c.fecha,
        descuentoGlobalPct: c.descuentoPct,
        items: c.items,
        actor,
      });

      await db
        .update(compra)
        .set({ estado: "confirmada", actualizadoEn: new Date() })
        .where(eq(compra.id, compraId));
    }

    await registrar({
      categoria: "compras",
      accion: "compras.editada",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: compraId,
      objetivoNombre: `${c.numero} (${c.proveedorNombre})`,
      detalle: `Editada por admin · Total ${formatoDinero(c.total)} · Estado: ${c.procesar ? "Confirmada" : "Pendiente"}`,
      ip: actor.ip,
    });

    refrescarCompras(compraId);
    return {
      ok: true,
      compraId,
      mensaje: c.procesar
        ? `Compra ${c.numero} actualizada e inventario recalculado.`
        : `Compra ${c.numero} actualizada y guardada como pendiente.`,
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo editar la compra.",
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

    refrescarCompras(doc.id);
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
      const notaRev = motivo?.trim()
        ? `Anulación compra ${doc.numero}: ${motivo.trim()}`
        : `Anulación de compra ${doc.numero}`;
      await revertirMovimientosDeCompra(doc.id, notaRev, actor);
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

    refrescarCompras(doc.id);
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

/* ───────────────────── Consultar Compra (Navegación Profit) ───────────────────── */

export type CompraConsultaDetalle = {
  id: string;
  numero: string;
  numeroFactura: string | null;
  estado: "pendiente" | "confirmada" | "anulada";
  fechaTexto: string;
  fechaRegistroTexto: string;
  condicionPago: "contado" | "credito";
  proveedorId: string | null;
  proveedorCodigo: string | null;
  proveedorNombre: string;
  proveedorRif: string | null;
  proveedorTelefono: string | null;
  proveedorDireccion: string | null;
  almacenId: string;
  almacenNombre: string;
  descripcion: string | null;
  observacionFinal: string | null;
  subtotal: number;
  descuentoPct: number;
  descuentoMonto: number;
  recargoMonto: number;
  ivaMonto: number;
  total: number;
  tasaCambio: number;
  montoBs: number;
  monedaPago: MonedaPago;
  estadoPago: EstadoPago;
  montoPagado: number;
  montoPagadoUsd: number;
  saldoPendienteUsd: number;
  usuarioNombre: string | null;
  items: {
    renglon: number;
    productoId: string;
    productoCodigo: string;
    productoNombre: string;
    medida: "unidad" | "peso";
    almacenId: string;
    almacenNombre: string;
    cantidad: number;
    cantidadIngresada: number;
    enEmpaques: boolean;
    empaqueNombre: string | null;
    costoUnitario: number;
    descuentoPct: number;
    ivaPct: number;
    neto: number;
    ivaMonto: number;
  }[];
};

const fmtFechaCaracas = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Caracas",
});

const fmtFechaHoraCaracas = new Intl.DateTimeFormat("es-VE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Caracas",
});

export async function obtenerCompraParaFormularioAction(
  compraId: string
): Promise<{ ok: true; compra: CompraConsultaDetalle } | { ok: false; mensaje: string }> {
  try {
    const session = await getSession();
    if (!session) return { ok: false, mensaje: "Debes iniciar sesión." };
    if (!puede(session.user.role, "compras", "ver")) {
      return { ok: false, mensaje: "No tienes permiso para ver compras." };
    }

    const [doc] = await db.select().from(compra).where(eq(compra.id, compraId)).limit(1);
    if (!doc) return { ok: false, mensaje: "Factura de compra no encontrada." };

    const [itemsDb, almacenesDb, provDb] = await Promise.all([
      db
        .select()
        .from(compraItem)
        .where(eq(compraItem.compraId, compraId))
        .orderBy(asc(compraItem.renglon)),
      db.select().from(almacen),
      doc.proveedorId
        ? db.select().from(proveedor).where(eq(proveedor.id, doc.proveedorId)).limit(1)
        : Promise.resolve([]),
    ]);

    const almPorId = new Map(almacenesDb.map((a) => [a.id, a.nombre]));
    const prov = provDb[0] ?? null;

    return {
      ok: true,
      compra: {
        id: doc.id,
        numero: doc.numero,
        numeroFactura: doc.numeroFactura,
        estado: doc.estado,
        fechaTexto: fmtFechaCaracas.format(doc.fecha),
        fechaRegistroTexto: fmtFechaHoraCaracas.format(doc.creadoEn),
        condicionPago: doc.condicionPago,
        proveedorId: doc.proveedorId,
        proveedorCodigo: doc.proveedorCodigo ?? prov?.codigo ?? null,
        proveedorNombre: doc.proveedorNombre,
        proveedorRif: doc.proveedorRif ?? prov?.rif ?? null,
        proveedorTelefono: prov?.telefono ?? null,
        proveedorDireccion: prov?.direccion ?? null,
        almacenId: doc.almacenId,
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
          productoId: it.productoId,
          productoCodigo: it.productoCodigo,
          productoNombre: it.productoNombre,
          medida: it.medida,
          almacenId: it.almacenId,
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
      },
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo cargar la factura.",
    };
  }
}
