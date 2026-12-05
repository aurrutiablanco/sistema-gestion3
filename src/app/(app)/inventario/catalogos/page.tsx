import { Suspense } from "react";
import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { almacen, categoria } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";
import { InventarioCatalogos } from "@/components/inventario-catalogos";

export default function CatalogosPage() {
  return (
    <Suspense fallback={<p>Cargando catálogos…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { role } = session.user;
  if (!puede(role, "inventario", "ver")) {
    return <AccesoRestringido rol={ROLE_LABELS[role ?? ""] ?? role ?? ""} />;
  }

  const puedeEditar = puede(role, "inventario", "editar");

  const [categoriasDb, almacenesDb] = await Promise.all([
    db.select().from(categoria).orderBy(asc(categoria.nombre)),
    db.select().from(almacen).orderBy(asc(almacen.nombre)),
  ]);

  return (
    <InventarioCatalogos
      categorias={categoriasDb.map((c) => ({
        id: c.id,
        nombre: c.nombre,
        activo: c.activo,
      }))}
      almacenes={almacenesDb.map((a) => ({
        id: a.id,
        nombre: a.nombre,
        descripcion: a.descripcion,
        activo: a.activo,
      }))}
      puedeEditar={puedeEditar}
    />
  );
}
