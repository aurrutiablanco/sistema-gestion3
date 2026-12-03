import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { roles } from "@/lib/permissions";
import { MODULOS } from "@/modules";

// Sesión del usuario actual (se consulta una sola vez por solicitud)
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers() })
);

// ¿El rol tiene permiso para esta acción?
export function puede(role: string | null | undefined, recurso: string, accion: string) {
  const r = roles[(role ?? "") as keyof typeof roles];
  if (!r) return false;
  return r.authorize({ [recurso]: [accion] } as never).success;
}

// Claves de los módulos que el rol puede ver
export function modulosPermitidos(role: string | null | undefined) {
  return MODULOS.filter((m) => puede(role, m.permiso[0], m.permiso[1])).map((m) => m.key);
}

export function iniciales(nombre: string) {
  return nombre
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0,2)
    .join("")
    .toUpperCase();
}
