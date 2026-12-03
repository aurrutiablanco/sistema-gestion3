import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin, username } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { and, count, eq, isNull, or }
from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { ac, roles, ROLE_LABELS } from "@/lib/permissions";
import { ipDe, registrar } from "@/lib/auditoria";

const { user: tablaUsuarios } = schema;

type Usuario = typeof tablaUsuarios.$inferSelect;
type Cuerpo = { userId?: string; role?: string; username?: string; data?: Record<string, unknown> };

// Rutas del administrador que pueden dejar al sistema sin administradores
const RUTAS_PROTEGIDAS = ["/admin/set-role", "/admin/ban-user", "/admin/remove-user", "/admin/update-user"];

// Nombres de los usuarios que se están eliminando (para la bitácora)
const eliminando = new Map<string, string>();

const nombreDe = (u: Pick<Usuario, "name" | "username">) => `${u.name} (@${u.username ?? ""})`;
const rolDe = (r?: string | null) => ROLE_LABELS[r ?? ""] ?? r ?? "";

function buscarUsuario(id?: string) {
  if (!id) return undefined;
  return db.query.user.findFirst({ where: eq(tablaUsuarios.id, id) });
}

async function administradoresActivos() {
  const [fila] = await db
    .select({ n: count() })
    .from(tablaUsuarios)
    .where(
      and(
        eq(tablaUsuarios.role, "administrador"),
        or(eq(tablaUsuarios.banned, false), isNull(tablaUsuarios.banned))
      )
    );
  return fila?.n ?? 0;
}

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

  // Campos extra del usuario (paso 7)
  user: {
    additionalFields: {
      mustChangePassword: { type: "boolean", defaultValue: false, input: false },
      lastLoginAt: { type: "date", required: false, input: false },
    },
  },

  databaseHooks: {
    user: {
      create: {
        // Todo usuario nuevo debe crear su propia contraseña al entrar
        before: async (u) => ({ data: { ...u, mustChangePassword: true } }),
      },
    },
  },

  hooks: {
    // ANTES de cada acción
    before: createAuthMiddleware(async (ctx) => {
      // Cerrar sesión: se anota antes, porque después ya no hay sesión
      if (ctx.path === "/sign-out") {
        const s = await getSessionFromCtx(ctx);
        if (s) {
          await registrar({
            categoria: "accesos",
            accion: "sesion.cerrada",
            actorId: s.user.id,
            actorNombre: s.user.name,
            ip: ipDe(ctx.headers),
          });
        }
        return;
      }

      if (!RUTAS_PROTEGIDAS.includes(ctx.path)) return;

      const cuerpo = (ctx.body ?? {}) as Cuerpo;
      const actor = await getSessionFromCtx(ctx);
      const objetivo = await buscarUsuario(cuerpo.userId);
      if (!actor || !objetivo || actor.user.role !== "administrador") return; // Better Auth responde

      if (ctx.path === "/admin/remove-user") eliminando.set(objetivo.id, nombreDe(objetivo));

      // ¿Esta acción le quita a alguien el poder de administrador?
      const esAdminActivo = objetivo.role === "administrador" && !objetivo.banned;
      const datos = cuerpo.data ?? {};
      const quitaAdmin =
        esAdminActivo &&
        (ctx.path === "/admin/ban-user" ||
          ctx.path === "/admin/remove-user" ||
          (ctx.path === "/admin/set-role" && cuerpo.role !== "administrador") ||
          (ctx.path === "/admin/update-user" &&
            (("role" in datos && datos.role !== "administrador") || datos.banned === true)));
      if (!quitaAdmin) return;

      let motivo = "";
      if (objetivo.id === actor.user.id) {
        motivo = "No puedes quitarte el rol de administrador, desactivarte ni eliminarte.";
      } else if ((await administradoresActivos()) <= 1) {
        motivo = "Es el único administrador activo: no se puede cambiar su rol, desactivar ni eliminar.";
      }
      if (!motivo) return;
eliminando.delete(objetivo.id);
      await registrar({
        categoria: "seguridad",
        accion: "bloqueo.ultimo_admin",
        actorId: actor.user.id,
        actorNombre: actor.user.name,
        objetivoId: objetivo.id,
        objetivoNombre: nombreDe(objetivo),
        detalle: motivo,
        ip: ipDe(ctx.headers),
      });
      throw new APIError("BAD_REQUEST", { message: motivo });
    }),

    // DESPUÉS de cada acción: bitácora y datos extra
    after: createAuthMiddleware(async (ctx) => {
      const resultado = ctx.context.returned;
      const fallo = isAPIError(resultado);
      const cuerpo = (ctx.body ?? {}) as Cuerpo;
      const ip = ipDe(ctx.headers);

      // Inicio de sesión (correcto o fallido)
      if (ctx.path === "/sign-in/username") {
        if (fallo) {
          const desactivado = (resultado.body as { code?: string } | undefined)?.code === "BANNED_USER";
          await registrar({
            categoria: "accesos",
            accion: desactivado ? "sesion.desactivado" : "sesion.fallida",
            objetivoNombre: `@${String(cuerpo.username ?? "").trim().toLowerCase()}`,
            detalle: desactivado ? "Usuario desactivado" : "Usuario o contraseña incorrectos",
            ip,
          });
          return;
        }
        const u = (resultado as { user?: Usuario } | undefined)?.user;
        if (!u) return;
        await db.update(tablaUsuarios).set({ lastLoginAt: new Date() }).where(eq(tablaUsuarios.id, u.id));
        await registrar({
          categoria: "accesos",
          accion: "sesion.iniciada",
          actorId: u.id,
          actorNombre: u.name,
          ip,
        });
        return;
      }

      if (fallo) return; // si la acción falló, no se anota nada más

      // El usuario cambió su propia contraseña
      if (ctx.path === "/change-password") {
        const u = (resultado as { user?: Usuario } | undefined)?.user;
        if (!u) return;
        await db.update(tablaUsuarios).set({ mustChangePassword: false }).where(eq(tablaUsuarios.id, u.id));
        await registrar({
          categoria: "seguridad",
          accion: "clave.cambiada",
          actorId: u.id,
          actorNombre: u.name,
          ip,
        });
        return;
      }

      // El usuario cambió su nombre en "Mi perfil"
      if (ctx.path === "/update-user") {
        const s = await getSessionFromCtx(ctx);
        if (!s) return;
        await registrar({
          categoria: "usuarios",
          accion: "perfil.editado",
          actorId: s.user.id,
          actorNombre: s.user.name,
          objetivoId: s.user.id,
          objetivoNombre: nombreDe(s.user as Usuario),
          ip,
        });
        return;
      }

      if (!ctx.path.startsWith("/admin/")) return;

      const actor = await getSessionFromCtx(ctx);
      const base = {
        categoria: "usuarios" as const,
        actorId: actor?.user.id ?? null,
        actorNombre: actor?.user.name ?? "Sistema",
        ip,
      };

      switch (ctx.path) {
        case "/admin/create-user": {
          const u = (resultado as { user?: Usuario } | undefined)?.user;
          if (!u) return;
          await registrar({
            ...base,
            accion: "usuario.creado",
            objetivoId: u.id,
            objetivoNombre: nombreDe(u),
            detalle: `Rol: ${rolDe(u.role)}`,
          });
          return;
        }
        case "/admin/remove-user": {
          const nombre = eliminando.get(cuerpo.userId ?? "");
          eliminando.delete(cuerpo.userId ?? "");
          await registrar({ ...base, accion: "usuario.eliminado", objetivoId: cuerpo.userId, objetivoNombre: nombre });
          return;
        }
      }

      const objetivo = await buscarUsuario(cuerpo.userId);
      if (!objetivo) return;
      const sobre = { ...base, objetivoId: objetivo.id, objetivoNombre: nombreDe(objetivo) };

      switch (ctx.path) {
        case "/admin/update-user": {
          const etiquetas: Record<string, string> = { name: "nombre", username: "usuario" };
          const cambios =
Object.keys(cuerpo.data ?? {})
            .map((k) => etiquetas[k])
            .filter(Boolean);
          await registrar({ ...sobre, accion: "usuario.editado", detalle: `Cambió: ${cambios.join(", ") || "datos"}` });
          return;
        }
        case "/admin/set-role":
          await registrar({ ...sobre, accion: "usuario.rol", detalle: `Nuevo rol: ${rolDe(objetivo.role)}` });
          return;
        case "/admin/set-user-password":
          // Si no es para sí mismo, deberá crear su propia contraseña al entrar
          if (objetivo.id !== actor?.user.id) {
            await db
              .update(tablaUsuarios)
              .set({ mustChangePassword: true })
              .where(eq(tablaUsuarios.id, objetivo.id));
          }
          await registrar({ ...sobre, accion: "usuario.clave_restablecida" });
          return;
        case "/admin/ban-user":
          await registrar({ ...sobre, accion: "usuario.desactivado" });
          return;
        case "/admin/unban-user":
          await registrar({ ...sobre, accion: "usuario.activado" });
          return;
      }
    }),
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
