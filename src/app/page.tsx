import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/permissions";
import { LogoutButton } from "@/components/logout-button";

export default function Home() {
  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pb-10pt-[max(2.5rem,env(safe-area-inset-top))]">
      <Suspense fallback={<p>Cargando…</p>}>
        <Bienvenida />
      </Suspense>
    </main>
  );
}

async function Bienvenida() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  const { user } = session;
  const rol = ROLE_LABELS[user.role ?? ""] ?? user.role;
  const iniciales = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4 rounded-[10px] border border-line bg-card p-5 shadow-card">
        <div className="grid size-12 shrink-0 place-items-center rounded-full bg-soot font-medium text-white">
          {iniciales}
        </div>
        <div>
          <p className="font-display text-2xl leading-tight tracking-[-0.02em] text-ink">
            Hola, {user.name.split(" ")[0]}
          </p>
          <p>{rol}</p>
        </div>
      </div>

      <p className="rounded-[10px] border border-line px-4 py-3 text-[13px]">
        Inicio provisional. El menú y los módulos llegan en el paso 6.5.
      </p>

      <LogoutButton />
    </div>
  );
}
