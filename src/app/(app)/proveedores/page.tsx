import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { proveedor } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import {
  ProveedoresLista,
  type ProveedorFila,
} from "@/components/proveedores-lista";

export default function ProveedoresPage() {
  return (
    <Suspense fallback={<p>Cargando proveedores…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "proveedores", "ver")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  const puedeEditar = puede(role, "proveedores", "editar");
  const filasDb = await db.select().from(proveedor).orderBy(asc(proveedor.nombre));

  const filas: ProveedorFila[] = filasDb.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    rif: p.rif,
    nombre: p.nombre,
    telefono: p.telefono,
    correo: p.correo,
    direccion: p.direccion,
    diasCredito: p.diasCredito,
    notas: p.notas,
    activo: p.activo,
  }));

  const codigoSugerido = `PROV-${String(filasDb.length + 1).padStart(2, "0")}`;

  return (
    <ProveedoresLista
      proveedores={filas}
      puedeEditar={puedeEditar}
      codigoSugerido={codigoSugerido}
    />
  );
}
