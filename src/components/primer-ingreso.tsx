"use client";

import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { FormClave } from "@/components/form-clave";

export function PrimerIngreso({ nombre }: { nombre: string }) {
  const router = useRouter();

  async function salir() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-2 font-medium text-ink">
        <span className="size-3.5 rounded bg-ink" />
        Sistema de Gestión
      </div>

      <div className="mt-12 grid size-12 place-items-center rounded-full border border-line bg-card text-ink">
        <KeyRound size={22} strokeWidth={1.6} />
      </div>
      <h1 className="mb-2.5 mt-4 font-display text-4xl font-normal leading-[1.12] tracking-[-0.021em] text-ink">
        Crea tu <span className="rounded bg-wash px-2 text-cyan-edge">contraseña</span>
      </h1>
      <p>
        Hola, {nombre}. Estás usando una contraseña temporal. Para proteger tu cuenta, crea una que
        solo tú conozcas.
      </p>

      <div className="mt-4">
        <FormClave
          primerIngreso
          onListo={() => {
            router.replace("/");
            router.refresh();
          }}
        />
</div>

      <button onClick={salir} className="mt-4 h-11 rounded-full border border-line bg-card text-ink">
        Cerrar sesión
      </button>
    </main>
  );
}
