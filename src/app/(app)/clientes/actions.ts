"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cliente } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ipDe, registrar } from "@/lib/auditoria";
import { aDinero, leerNumero } from "@/lib/inventario/numeros";

export type ResultadoCliente = {
  ok: boolean;
  mensaje: string;
};

function esErrorUnico(e: unknown) {
  const texto = `${String(e)} ${String((e as { cause?: unknown })?.cause ?? "")}`.toLowerCase();
  return texto.includes("unique");
}

function refrescarClientes() {
  revalidatePath("/clientes");
}

async function exigirEdicionClientes() {
  const session = await getSession();
  if (!session) throw new Error("Debes iniciar sesión para continuar.");
  if (!puede(session.user.role, "clientes", "editar")) {
    throw new Error("Tu rol no tiene permiso para crear o editar clientes.");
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

const esquemaCliente = z.object({
  codigo: z.string().trim().min(1, "Escribe el código del cliente.").max(30),
  rifCedula: z.string().trim().max(30).optional().nullable(),
  nombre: z.string().trim().min(2, "Escribe el nombre del cliente.").max(140),
  telefono: z.string().trim().max(40).optional().nullable(),
  correo: z.string().trim().max(120).optional().nullable(),
  direccion: z.string().trim().max(240).optional().nullable(),
  limiteCreditoTexto: z.string().trim().optional().nullable(),
  diasCredito: z.coerce.number().int().min(0).max(365).default(0),
  notas: z.string().trim().max(300).optional().nullable(),
});

export type DatosCliente = z.infer<typeof esquemaCliente>;

export async function crearClienteAction(
  datos: DatosCliente
): Promise<ResultadoCliente> {
  try {
    const { actor } = await exigirEdicionClientes();
    const parsed = esquemaCliente.safeParse(datos);
    if (!parsed.success) {
      return {
        ok: false,
        mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos del cliente.",
      };
    }
    const d = parsed.data;
    const limiteNum = d.limiteCreditoTexto ? leerNumero(d.limiteCreditoTexto) : 0;
    if (limiteNum == null || limiteNum < 0) {
      return { ok: false, mensaje: "El límite de crédito no es válido." };
    }

    const codigo = d.codigo.toUpperCase();
    const rifCedula = d.rifCedula?.trim() ? d.rifCedula.trim().toUpperCase() : null;
    const ahora = new Date();

    const [creado] = await db
      .insert(cliente)
      .values({
        codigo,
        rifCedula,
        nombre: d.nombre,
        telefono: d.telefono?.trim() || null,
        correo: d.correo?.trim() || null,
        direccion: d.direccion?.trim() || null,
        limiteCredito: aDinero(limiteNum),
        diasCredito: d.diasCredito,
        notas: d.notas?.trim() || null,
        creadoEn: ahora,
        actualizadoEn: ahora,
      })
      .returning({ id: cliente.id, nombre: cliente.nombre, codigo: cliente.codigo });

    await registrar({
      categoria: "contactos",
      accion: "contactos.cliente_creado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: creado.id,
      objetivoNombre: `${creado.nombre} (${creado.codigo})`,
      ip: actor.ip,
    });

    refrescarClientes();
    return { ok: true, mensaje: `Cliente "${creado.nombre}" creado.` };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, mensaje: "Ya existe un cliente con ese código." };
    }
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo crear el cliente.",
    };
  }
}

export async function editarClienteAction(
  id: string,
  datos: DatosCliente
): Promise<ResultadoCliente> {
  try {
    const { actor } = await exigirEdicionClientes();
    const parsed = esquemaCliente.safeParse(datos);
    if (!parsed.success) {
      return {
        ok: false,
        mensaje: parsed.error.issues[0]?.message ?? "Revisa los datos del cliente.",
      };
    }
    const d = parsed.data;
    const limiteNum = d.limiteCreditoTexto ? leerNumero(d.limiteCreditoTexto) : 0;
    if (limiteNum == null || limiteNum < 0) {
      return { ok: false, mensaje: "El límite de crédito no es válido." };
    }

    const codigo = d.codigo.toUpperCase();
    const rifCedula = d.rifCedula?.trim() ? d.rifCedula.trim().toUpperCase() : null;

    const [actualizado] = await db
      .update(cliente)
      .set({
        codigo,
        rifCedula,
        nombre: d.nombre,
        telefono: d.telefono?.trim() || null,
        correo: d.correo?.trim() || null,
        direccion: d.direccion?.trim() || null,
        limiteCredito: aDinero(limiteNum),
        diasCredito: d.diasCredito,
        notas: d.notas?.trim() || null,
        actualizadoEn: new Date(),
      })
      .where(eq(cliente.id, id))
      .returning({ nombre: cliente.nombre, codigo: cliente.codigo });

    if (!actualizado) return { ok: false, mensaje: "El cliente no existe." };

    await registrar({
      categoria: "contactos",
      accion: "contactos.cliente_editado",
      actorId: actor.id,
      actorNombre: actor.nombre,
      objetivoId: id,
      objetivoNombre: `${actualizado.nombre} (${actualizado.codigo})`,
      ip: actor.ip,
    });

    refrescarClientes();
    return { ok: true, mensaje: `Cliente "${actualizado.nombre}" actualizado.` };
  } catch (e) {
    if (esErrorUnico(e)) {
      return { ok: false, mensaje: "Ya existe otro cliente con ese código." };
    }
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo editar el cliente.",
    };
  }
}

export async function cambiarEstadoClienteAction(
  id: string,
  activo: boolean
): Promise<ResultadoCliente> {
  try {
    await exigirEdicionClientes();
    await db
      .update(cliente)
      .set({ activo, actualizadoEn: new Date() })
      .where(eq(cliente.id, id));
    refrescarClientes();
    return {
      ok: true,
      mensaje: activo ? "Cliente activado." : "Cliente desactivado.",
    };
  } catch (e) {
    return {
      ok: false,
      mensaje: e instanceof Error ? e.message : "No se pudo cambiar el estado.",
    };
  }
}
