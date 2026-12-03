import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { PrimerIngreso } from "@/components/primer-ingreso";

export default function CambiarClavePage() {
  return (
    <Suspense fallback={<p className="p-6 text-center">Cargando…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.user.mustChangePassword) redirect("/"); // ya tiene su propia contraseña

  const nombre = session.user.name.split(" ")[0];
  return <PrimerIngreso nombre={nombre} />;
}
