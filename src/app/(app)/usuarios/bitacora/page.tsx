import { Suspense } from "react";
import { redirect } from "next/navigation";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { bitacora } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ahoraMs } from "@/lib/tiempo";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import { BitacoraLista, type Evento } from "@/components/bitacora-lista";

export default function BitacoraPage() {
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

  // Los 300 movimientos más recientes
  const filas = await db.select().from(bitacora).orderBy(desc(bitacora.fecha)).limit(300);

  const formato = new Intl.DateTimeFormat("es-VE", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Caracas",
  });

  const eventos: Evento[] = filas.map((f) => ({
    id: f.id,
    fecha: formato.format(f.fecha),
    ms: f.fecha.getTime(),
    accion: f.accion,
    categoria: f.categoria,
    actor: f.actorNombre ?? "Alguien",
    objetivo: f.objetivoNombre ?? "",
    detalle: f.detalle ?? "",
    ip: f.ip ?? "",
  }));

  return <BitacoraLista eventos={eventos} ahora={ahoraMs()} />;
}
