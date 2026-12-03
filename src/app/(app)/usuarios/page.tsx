import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ahoraMs } from "@/lib/tiempo";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import { UsuariosLista, type UsuarioFila } from "@/components/usuarios-lista";

export default function UsuariosPage() {
  return (
    <Suspense fallback={<p>Cargando…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "user", "list")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  // Lista de usuarios (solo llega aquí quien tiene permiso)
  const filas = await db.select().from(user).orderBy(asc(user.name));

  const usuarios: UsuarioFila[] = filas.map((u) => ({
    id: u.id,
    nombre: u.name,
    usuario: u.username ?? "",
    rol: u.role ?? "",
    activo: !u.banned,
    ultimoAcceso: u.lastLoginAt ? u.lastLoginAt.getTime() : null,
    debeCambiar: u.mustChangePassword,
  }));

  return <UsuariosLista usuarios={usuarios} miId={session.user.id} ahora={ahoraMs()} />;
}
