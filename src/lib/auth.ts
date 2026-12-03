import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, username } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { ac, roles } from "@/lib/permissions";

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "sqlite", schema }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: true, // nadie se registra solo
    minPasswordLength: 8,
  },

  session: {
    expiresIn: 60 * 60 * 8, // 8 horas
    updateAge: 60 * 60, // se renueva cada hora de uso
  },

  rateLimit: {
    enabled: true,
    window: 60, // segundos
    max: 10, // intentos por ventana
  },

  plugins: [
    username(),
    admin({
      ac,
      roles,
defaultRole: "vendedor",
      adminRoles: ["administrador"],
      bannedUserMessage: "Tu usuario está desactivado. Contacta al administrador.",
    }),
    nextCookies(), // siempre de último
  ],
});