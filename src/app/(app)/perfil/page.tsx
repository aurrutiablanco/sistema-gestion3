import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession, iniciales, modulosPermitidos } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { MODULOS } from "@/modules";
import { MiPerfil } from "@/components/mi-perfil";

export default function PerfilPage() {
  return (
    <Suspense fallback={<p>Cargando…</p>}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { user } = session;
  const permitidos = modulosPermitidos(user.role);
  const ultimoAcceso = user.lastLoginAt
    ? new Intl.DateTimeFormat("es-VE", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "America/Caracas",
      }).format(new Date(user.lastLoginAt))
    : "Primera vez";

  return (
    <MiPerfil
      nombre={user.name}
      usuario={user.username ?? ""}
      rol={ROLE_LABELS[user.role ?? ""] ?? user.role ?? ""}
      iniciales={iniciales(user.name)}
      ultimoAcceso={ultimoAcceso}
      modulos={MODULOS.filter((m) => permitidos.includes(m.key)).map((m) => m.nombre)}
    />
  );
}
