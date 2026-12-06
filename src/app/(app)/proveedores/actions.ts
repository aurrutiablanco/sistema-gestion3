"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { proveedor } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ipDe, registrar } from "@/lib/auditoria";

export type ProveedorCreado = {
  id: string;
  codigo: string;
  rif: string | null;
  nombre: string;
  telefono: string | null;
  correo: string | null;
  direccion: string | null;
  diasCredito: number;
};

export type ResultadoProveedor = {
  ok: boolean;
  mensaje: string;
  proveedor?: ProveedorCreado;
};

function esErrorUnico(e: unknown) {
  const texto = `${String(e)} ${String((e as { cause?: unknown })?.cause ?? "")}`.toLowerCase();
  return texto.includes("unique");
}

function refrescarProveedores() {
  revalidatePath("/proveedores");
  revalidatePath("/compras");
  revalidatePath("/compras/nueva");
}

async function exigirEdicionProveedores() {
  const session = await getSession();
  if (!session) throw new Error("Debes iniciar sesión para continuar.");
  if (
    !puede(session.user.role, "proveedores", "editar") &&
    !puede(session.user.role, "compras", "editar")
  ) {
    throw new Error("Tu rol no tiene permiso para crear o editar proveedores.");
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

const esquemaProveedor = z.object({
  codigo: z.string().trim().min(1, "Escribe el código del proveedor.").max(30),
  rif: z.string().trim().max(30).optional().nullable(),
  nombre: z.string().trim().min(2, "Escribe el nombre o razón social.").max(140),
  telefono: z.string().trim().max(40).optional().nullable(),
  correo: z.string().trim().max(120).optional().nullable(),
  direccion: z.string().trim().max(240).optional().nullable(),
  diasCredito: z.coerce.number().int().min(0).max(365).default(0),
  notas: z.string().trim().max(300).optional().nullable(),
});

export type DatosProveedor = z.infer<typeof esquemaProveedor>;

export async function crearProveedorAction(
  datos: DatosProveedor
): Promise<ResultadoProveedor> {
  try {
    const { actor } = await exigirEdicionProveedores();
    const parsed = esquemaProveedor.safeParse(datos);
    if (!parsed.success) {
      return {
        ok: false,
        mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos del proveedor.",
      };
    }
    const d = parsed.data;
    const codigo = d.codigo.toUpperCase();
    const rif = d.rif?.trim() ? d.rif.trim().toUpperCase() : null;
    const ahora = new Date();

    const [creado] = await db
      .insert(proveedor)
      .values({
        codigo,
        rif,
        nombre: d.nombre,
        telefono: d.telefono?.trim() || null,
        correo: d.correo?.trim() || null,
        direccion: d.direccion?.trim() || null,
        diasCredito: d.diasCredito,
        notas: d.notas?.trim() || null,
        creadoEn: ahora,
        actualizadoEn: ahora,
      })
      .returning();

    await registrar({
      categoria: "contactos",
      accion: "contactos.proveedor_creado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: creado.id,
      objetivoNombre: `${creado.nombre} (${creado.codigo})`,
      ip: actor.ip,
    });

    refrescarProveedores();
    return {
      ok: true,
      mensaje: `Proveedor "${creado.nombre}" creado.`,
      proveedor: {
        id: creado.id,
        codigo: creado.codigo,
        rif: creado.rif,
        nombre: creado.nombre,
        telefono: creado.telefono,
        correo: creado.correo,
        direccion: creado.direccion,
        diasCredito: creado.diasCredito,
      },
    };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, mensaje: "Ya existe un proveedor con ese código." };
    }
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo crear el proveedor.",
    };
  }
}

export async function editarProveedorAction(
  id: string,
  datos: DatosProveedor
): Promise<ResultadoProveedor> {
  try {
    const { actor } = await exigirEdicionProveedores();
    const parsed = esquemaProveedor.safeParse(datos);
    if (!parsed.success) {
      return {
        ok: false,
        mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos del proveedor.",
      };
    }
    const d = parsed.data;
    const codigo = d.codigo.toUpperCase();
    const rif = d.rif?.trim() ? d.rif.trim().toUpperCase() : null;

    const [actualizado] = await db
      .update(proveedor)
      .set({
        codigo,
        rif,
        nombre: d.nombre,
        telefono: d.telefono?.trim() || null,
        correo: d.correo?.trim() || null,
        direccion: d.direccion?.trim() || null,
        diasCredito: d.diasCredito,
        notas: d.notas?.trim() || null,
        actualizadoEn: new Date(),
      })
      .where(eq(proveedor.id, id))
      .returning();

    if (!actualizado) return { ok: false, mensaje: "El proveedor no existe." };

    await registrar({
      categoria: "contactos",
      accion: "contactos.proveedor_editado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: id,
      objetivoNombre: `${actualizado.nombre} (${actualizado.codigo})`,
      ip: actor.ip,
    });

    refrescarProveedores();
    return { ok: true, mensaje: `Proveedor "${actualizado.nombre}" actualizado.` };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, mensaje: "Ya existe otro proveedor con ese código." };
    }
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo editar el proveedor.",
    };
  }
}

export async function cambiarEstadoProveedorAction(
  id: string,
  activo: boolean
): Promise<ResultadoProveedor> {
  try {
    await exigirEdicionProveedores();
    await db
      .update(proveedor)
      .set({ activo, actualizadoEn: new Date() })
      .where(eq(proveedor.id, id));
    refrescarProveedores();
    return {
      ok: true,
      mensaje: activo ? "Proveedor activado." : "Proveedor desactivado.",
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo cambiar el estado.",
    };
  }
}
