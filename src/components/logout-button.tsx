"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function LogoutButton() {
  const router = useRouter();

  async function salir() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      onClick={salir}
      className="h-11 w-full rounded-full border border-line bg-card text-ink"
    >
      Cerrar sesión
    </button>
  );
}
