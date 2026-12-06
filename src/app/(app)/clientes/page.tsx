import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { cliente } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import { ClientesLista, type ClienteFila } from "@/components/clientes-lista";

export default function ClientesPage() {
  return (
    <Suspense fallback={<p>Cargando clientes…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "clientes", "ver")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  const puedeEditar = puede(role, "clientes", "editar");
  const filasDb = await db.select().from(cliente).orderBy(asc(cliente.nombre));

  const filas: ClienteFila[] = filasDb.map((c) => ({
    id: c.id,
    codigo: c.codigo,
    rifCedula: c.rifCedula,
    nombre: c.nombre,
    telefono: c.telefono,
    correo: c.correo,
    direccion: c.direccion,
    limiteCredito: c.limiteCredito,
    diasCredito: c.diasCredito,
    notas: c.notas,
    activo: c.activo,
  }));

  const codigoSugerido = `CLI-${String(filasDb.length + 1).padStart(2, "0")}`;

  return (
    <ClientesLista
      clientes={filas}
      puedeEditar={puedeEditar}
      codigoSugerido={codigoSugerido}
    />
  );
}
