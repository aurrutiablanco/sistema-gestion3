import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { AccesoRestringido } from "@/components/acceso-restringido";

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

  return (
    <p className="rounded-[10px] border border-line bg-card p-4 text-ink shadow-card">
      Módulo de Usuarios: se construye en el paso 6.6.
    </p>
  );
}
