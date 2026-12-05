"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { almacen, categoria, producto } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ipDe, registrar } from "@/lib/auditoria";
import {
  ESCALA_CANTIDAD,
  aDinero,
  aMilesimas,
  leerNumero,
} from "@/lib/inventario/numeros";
import {
  anularMovimiento,
  registrarMovimiento,
  type MotivoMovimiento,
  type TipoMovimiento,
} from "@/lib/inventario/servicio";

export type ResultadoAccion = {
  ok: boolean;
  mensaje: string;
};

function esErrorUnico(e: unknown) {
  const texto = `${String(e)} ${String((e as { cause?: unknown })?.cause ?? "")}`.toLowerCase();
  return texto.includes("unique");
}

function refrescarInventario() {
  revalidatePath("/inventario");
  revalidatePath("/inventario/movimientos");
  revalidatePath("/inventario/catalogos");
}

async function exigirEdicion() {
  const session = await getSession();
  if (!session) throw new Error("Debes iniciar sesión para continuar.");
  if (!puede(session.user.role, "inventario", "editar")) {
    throw new Error("Tu rol no tiene permiso para modificar el inventario.");
  }
  const puedeCostos = puede(session.user.role, "inventario", "costos");
  const ip = ipDe(await headers());
  return {
    actor: {
      id: session.user.id,
      nombre: session.user.name,
      ip,
    },
    puedeCostos,
  };
}

/* ───────────────────── Productos ───────────────────── */

const esquemaProducto = z.object({
  codigo: z.string().trim().min(1, "Escribe el código del producto.").max(40),
  nombre: z.string().trim().min(2, "Escribe el nombre del producto.").max(120),
  categoriaId: z.string().trim().optional().nullable(),
  medida: z.enum(["unidad", "peso"]),
  tieneEmpaque: z.boolean().default(false),
  empaqueNombre: z.string().trim().max(40).optional().nullable(),
  empaqueFactorTexto: z.string().trim().optional().nullable(),
  precioVentaTexto: z.string().trim().optional().nullable(),
  costoTexto: z.string().trim().optional().nullable(),
  stockMinimoTexto: z.string().trim().optional().nullable(),
  // Solo al crear: permite cargar stock inicial de una vez
  stockInicialTexto: z.string().trim().optional().nullable(),
  stockInicialEnEmpaques: z.boolean().optional(),
  almacenInicialId: z.string().trim().optional().nullable(),
});

export type DatosProducto = z.infer<typeof esquemaProducto>;

export async function crearProductoAction(datos: DatosProducto): Promise<ResultadoAccion> {
  try {
    const { actor, puedeCostos } = await exigirEdicion();
    const parsed = esquemaProducto.safeParse(datos);
    if (!parsed.success) {
      return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos del producto." };
    }
    const d = parsed.data;

    const codigo = d.codigo.toUpperCase();
    let empaqueNombre: string | null = null;
    let empaqueFactor: number | null = null;
    if (d.tieneEmpaque) {
      const f = leerNumero(d.empaqueFactorTexto ?? "");
      if (f == null || f <= 0) {
        return { ok: false, mensaje: "Indica cuántas unidades o kilos trae cada bulto/empaque." };
      }
      empaqueNombre = (d.empaqueNombre?.trim() || "Bulto").slice(0, 40);
      empaqueFactor = aMilesimas(f);
    }

    const precioNum = d.precioVentaTexto ? leerNumero(d.precioVentaTexto) : 0;
    if (precioNum == null || precioNum < 0) {
      return { ok: false, mensaje: "El precio de venta no es válido." };
    }

    let costoInicial = 0;
    if (puedeCostos && d.costoTexto) {
      const c = leerNumero(d.costoTexto);
      if (c == null || c < 0) return { ok: false, mensaje: "El costo de compra no es válido." };
      costoInicial = aDinero(c);
    }

    const minNum = d.stockMinimoTexto ? leerNumero(d.stockMinimoTexto) : 0;
    if (minNum == null || minNum < 0) {
      return { ok: false, mensaje: "El stock mínimo no es válido." };
    }

    const stockInicialNum = d.stockInicialTexto ? leerNumero(d.stockInicialTexto) : 0;
    if (stockInicialNum == null || stockInicialNum < 0) {
      return { ok: false, mensaje: "El stock inicial no es válido." };
    }

    const [creado] = await db
      .insert(producto)
      .values({
        codigo,
        nombre: d.nombre,
        categoriaId: d.categoriaId || null,
        medida: d.medida,
        empaqueNombre,
        empaqueFactor,
        costoPromedio: costoInicial,
        precioVenta: aDinero(precioNum),
        stockMinimo: aMilesimas(minNum),
      })
      .returning({ id: producto.id });

    await registrar({
      categoria: "inventario",
      accion: "inventario.producto_creado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: creado.id,
      objetivoNombre: `${d.nombre} (${codigo})`,
      ip: actor.ip,
    });

    if (stockInicialNum > 0) {
      await registrarMovimiento({
        tipo: "entrada",
        motivo: "ajuste_positivo",
        productoId: creado.id,
        almacenId: d.almacenInicialId || "principal",
        fecha: new Date(),
        cantidadIngresada: aMilesimas(stockInicialNum),
        enEmpaques: Boolean(d.stockInicialEnEmpaques && empaqueFactor),
        costoUnitario: costoInicial > 0 ? costoInicial : null,
        nota: "Stock inicial al crear producto",
        origen: "manual",
        actor,
      });
    }

    refrescarInventario();
    return { ok: true, mensaje: `Producto "${d.nombre}" creado correctamente.` };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, mensaje: "Ya existe un producto con ese código." };
    }
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo crear el producto." };
  }
}

export async function editarProductoAction(
  id: string,
  datos: DatosProducto
): Promise<ResultadoAccion> {
  try {
    const { actor, puedeCostos } = await exigirEdicion();
    const parsed = esquemaProducto.safeParse(datos);
    if (!parsed.success) {
      return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos del producto." };
    }
    const d = parsed.data;

    const codigo = d.codigo.toUpperCase();
    let empaqueNombre: string | null = null;
    let empaqueFactor: number | null = null;
    if (d.tieneEmpaque) {
      const f = leerNumero(d.empaqueFactorTexto ?? "");
      if (f == null || f <= 0) {
        return { ok: false, mensaje: "Indica cuántas unidades o kilos trae cada bulto/empaque." };
      }
      empaqueNombre = (d.empaqueNombre?.trim() || "Bulto").slice(0, 40);
      empaqueFactor = aMilesimas(f);
    }

    const precioNum = d.precioVentaTexto ? leerNumero(d.precioVentaTexto) : 0;
    if (precioNum == null || precioNum < 0) {
      return { ok: false, mensaje: "El precio de venta no es válido." };
    }

    const minNum = d.stockMinimoTexto ? leerNumero(d.stockMinimoTexto) : 0;
    if (minNum == null || minNum < 0) {
      return { ok: false, mensaje: "El stock mínimo no es válido." };
    }

    const cambios: Partial<typeof producto.$inferInsert> = {
      codigo,
      nombre: d.nombre,
      categoriaId: d.categoriaId || null,
      medida: d.medida,
      empaqueNombre,
      empaqueFactor,
      precioVenta: aDinero(precioNum),
      stockMinimo: aMilesimas(minNum),
      actualizadoEn: new Date(),
    };

    if (puedeCostos && d.costoTexto !== undefined && d.costoTexto !== null && d.costoTexto !== "") {
      const c = leerNumero(d.costoTexto);
      if (c == null || c < 0) return { ok: false, mensaje: "El costo de compra no es válido." };
      cambios.costoPromedio = aDinero(c);
    }

    await db.update(producto).set(cambios).where(eq(producto.id, id));

    await registrar({
      categoria: "inventario",
      accion: "inventario.producto_editado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: id,
      objetivoNombre: `${d.nombre} (${codigo})`,
      ip: actor.ip,
    });

    refrescarInventario();
    return { ok: true, mensaje: `Cambios guardados para "${d.nombre}".` };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, mensaje: "Ya existe otro producto con ese código." };
    }
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudieron guardar los cambios." };
  }
}

export async function cambiarEstadoProductoAction(
  id: string,
  activo: boolean
): Promise<ResultadoAccion> {
  try {
    const { actor } = await exigirEdicion();
    const [prod] = await db
      .update(producto)
      .set({ activo, actualizadoEn: new Date() })
      .where(eq(producto.id, id))
      .returning({ nombre: producto.nombre, codigo: producto.codigo });

    if (!prod) return { ok: false, mensaje: "El producto no existe." };

    await registrar({
      categoria: "inventario",
      accion: activo ? "inventario.producto_activado" : "inventario.producto_desactivado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: id,
      objetivoNombre: `${prod.nombre} (${prod.codigo})`,
      ip: actor.ip,
    });

    refrescarInventario();
    return {
      ok: true,
      mensaje: activo
        ? `Producto "${prod.nombre}" activado.`
        : `Producto "${prod.nombre}" desactivado.`,
    };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo cambiar el estado." };
  }
}

/* ───────────────────── Movimientos ───────────────────── */

const esquemaMovimiento = z.object({
  tipo: z.enum(["entrada", "salida", "ajuste", "traslado"]),
  motivo: z.enum([
    "compra",
    "devolucion",
    "ajuste_positivo",
    "venta",
    "merma",
    "consumo",
    "ajuste_negativo",
    "conteo",
    "traslado",
  ]),
  productoId: z.string().min(1, "Elige un producto."),
  almacenId: z.string().min(1, "Elige un almacén."),
  almacenDestinoId: z.string().optional().nullable(),
  fechaTexto: z.string().min(1, "Indica la fecha del movimiento."),
  cantidadTexto: z.string().trim().min(1, "Escribe la cantidad."),
  enEmpaques: z.boolean().default(false),
  valorTexto: z.string().trim().optional().nullable(), // costo de compra o precio de venta
  valorEsPorEmpaque: z.boolean().default(false),
  nota: z.string().trim().max(240).optional().nullable(),
});

export type DatosMovimiento = z.infer<typeof esquemaMovimiento>;

export async function registrarMovimientoAction(
  datos: DatosMovimiento
): Promise<ResultadoAccion> {
  try {
    const { actor, puedeCostos } = await exigirEdicion();
    const parsed = esquemaMovimiento.safeParse(datos);
    if (!parsed.success) {
      return { ok: false, mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos del movimiento." };
    }
    const d = parsed.data;

    const cantidadNum = leerNumero(d.cantidadTexto);
    if (cantidadNum == null || cantidadNum <= 0) {
      return { ok: false, mensaje: "La cantidad debe ser un número mayor que cero." };
    }

    const fecha = new Date(d.fechaTexto);
    if (Number.isNaN(fecha.getTime())) {
      return { ok: false, mensaje: "La fecha ingresada no es válida." };
    }

    let costoUnitario: number | null = null;
    let precioUnitario: number | null = null;

    if (d.valorTexto) {
      const v = leerNumero(d.valorTexto);
      if (v == null || v < 0) {
        return { ok: false, mensaje: "El monto ingresado no es válido." };
      }
      let valorBase = aDinero(v);

      // Si ingresó el costo/precio por bulto, convertimos automáticamente a valor por unidad base
      if (d.enEmpaques && d.valorEsPorEmpaque) {
        const [prod] = await db
          .select({ empaqueFactor: producto.empaqueFactor })
          .from(producto)
          .where(eq(producto.id, d.productoId))
          .limit(1);
        if (!prod?.empaqueFactor || prod.empaqueFactor <= 0) {
          return { ok: false, mensaje: "Este producto no tiene un factor de empaque configurado." };
        }
        valorBase = Math.round((valorBase * ESCALA_CANTIDAD) / prod.empaqueFactor);
      }

      if (d.tipo === "entrada" && puedeCostos) {
        costoUnitario = valorBase;
      } else if (d.tipo === "salida") {
        precioUnitario = valorBase;
      }
    }

    await registrarMovimiento({
      tipo: d.tipo as TipoMovimiento,
      motivo: d.motivo as MotivoMovimiento,
      productoId: d.productoId,
      almacenId: d.almacenId,
      almacenDestinoId: d.almacenDestinoId || null,
      fecha,
      cantidadIngresada: aMilesimas(cantidadNum),
      enEmpaques: d.enEmpaques,
      costoUnitario,
      precioUnitario,
      nota: d.nota || null,
      origen: "manual",
      actor,
    });

    refrescarInventario();
    const etiqueta =
      d.tipo === "entrada"
        ? "Entrada registrada."
        : d.tipo === "salida"
          ? "Salida registrada."
          : d.tipo === "traslado"
            ? "Traslado registrado."
            : "Ajuste registrado.";
    return { ok: true, mensaje: etiqueta };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo registrar el movimiento." };
  }
}

export async function anularMovimientoAction(
  grupoId: string,
  nota?: string
): Promise<ResultadoAccion> {
  try {
    const { actor } = await exigirEdicion();
    await anularMovimiento(grupoId, actor, nota);
    refrescarInventario();
    return { ok: true, mensaje: "Movimiento anulado y stock revertido." };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo anular el movimiento." };
  }
}

/* ───────────────────── Categorías y Almacenes ───────────────────── */

export async function crearCategoriaAction(nombre: string): Promise<ResultadoAccion> {
  try {
    const { actor } = await exigirEdicion();
    const limpio = nombre.trim();
    if (limpio.length < 2) return { ok: false, mensaje: "Escribe el nombre de la categoría." };

    const [creada] = await db
      .insert(categoria)
      .values({ nombre: limpio })
      .returning({ id: categoria.id });

    await registrar({
      categoria: "inventario",
      accion: "inventario.categoria_creada",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: creada.id,
      objetivoNombre: limpio,
      ip: actor.ip,
    });

    refrescarInventario();
    return { ok: true, mensaje: `Categoría "${limpio}" creada.` };
  } catch (e) {
    if (esErrorUnico(e)) return { ok: false, mensaje: "Ya existe una categoría con ese nombre." };
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo crear la categoría." };
  }
}

export async function cambiarEstadoCategoriaAction(
  id: string,
  activo: boolean
): Promise<ResultadoAccion> {
  try {
    await exigirEdicion();
    await db.update(categoria).set({ activo }).where(eq(categoria.id, id));
    refrescarInventario();
    return { ok: true, mensaje: activo ? "Categoría activada." : "Categoría desactivada." };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo actualizar la categoría." };
  }
}

export async function crearAlmacenAction(
  nombre: string,
  descripcion?: string
): Promise<ResultadoAccion> {
  try {
    const { actor } = await exigirEdicion();
    const limpio = nombre.trim();
    if (limpio.length < 2) return { ok: false, mensaje: "Escribe el nombre del almacén." };

    const [creado] = await db
      .insert(almacen)
      .values({ nombre: limpio, descripcion: descripcion?.trim() || null })
      .returning({ id: almacen.id });

    await registrar({
      categoria: "inventario",
      accion: "inventario.almacen_creado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: creado.id,
      objetivoNombre: limpio,
      ip: actor.ip,
    });

    refrescarInventario();
    return { ok: true, mensaje: `Almacén "${limpio}" creado.` };
  } catch (e) {
    if (esErrorUnico(e)) return { ok: false, mensaje: "Ya existe un almacén con ese nombre." };
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo crear el almacén." };
  }
}

export async function cambiarEstadoAlmacenAction(
  id: string,
  activo: boolean
): Promise<ResultadoAccion> {
  try {
    await exigirEdicion();
    if (id === "principal" && !activo) {
      return { ok: false, mensaje: "El almacén Principal no se puede desactivar." };
    }
    await db.update(almacen).set({ activo }).where(eq(almacen.id, id));
    refrescarInventario();
    return { ok: true, mensaje: activo ? "Almacén activado." : "Almacén desactivado." };
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : "No se pudo actualizar el almacén." };
  }
}
