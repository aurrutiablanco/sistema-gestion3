import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSession, iniciales, modulosPermitidos, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-6 text-center">Cargando…</div>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  // Primer ingreso o contraseña restablecida: primero debe crear la suya
  if (session.user.mustChangePassword) redirect("/cambiar-clave");

  const { user } = session;
  const rol = ROLE_LABELS[user.role ?? ""] ?? user.role ?? "";

  return (
    <AppShell
      nombre={user.name}
      usuario={user.username ?? ""}
      rol={rol}
      iniciales={iniciales(user.name)}
      permitidos={modulosPermitidos(user.role)}
      puedeCrearCompra={puede(user.role, "compras", "editar")}
    >
      {children}
    </AppShell>
  );
}
