import { Suspense } from "react";
import { redirect } from "next/navigation";
import { count } from "drizzle-orm";
import { Check, Eye, Minus } from "lucide-react";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getSession, puede } from "@/lib/session";
import { ROLE_LABELS,roles } from "@/lib/permissions";
import { MODULOS } from "@/modules";
import { AccesoRestringido } from "@/components/acceso-restringido";

const DESCRIPCION: Record<string, string> = {
  administrador: "Acceso total. Es el único que gestiona usuarios.",
  gerente: "Ve y edita todos los módulos del negocio.",
  contador: "Facturación, cuentas por cobrar y pagar, clientes y proveedores.",
  vendedor: "Clientes y facturación. Consulta el inventario.",
  despachador: "Despachos. Consulta el inventario.",
};

export default function RolesPage() {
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

  // Cuántos usuarios tiene cada rol
  const filas = await db.select({ rol: user.role, n: count() }).from(user).groupBy(user.role);
  const cuantos = Object.fromEntries(filas.map((f) => [f.rol ?? "", f.n]));

  return (
    <div className="flex flex-col gap-3 pb-6">
      <p className="text-[12.5px]">
        Qué puede hacer cada rol. Para cambiar el rol de una persona, edítala en la pestaña Usuarios.
      </p>

      {(Object.keys(roles) as (keyof typeof roles)[]).map((r) => {
        const n = cuantos[r] ?? 0;
        return (
          <section key={r} className="rounded-[10px] border border-line bg-card p-4 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-xl tracking-[-0.02em] text-ink">{ROLE_LABELS[r]}</h2>
              <span className="rounded-full border border-line bg-canvas px-2.5 text-[11px] leading-[1.8] text-ink">
                {n} {n === 1 ? "usuario" : "usuarios"}
              </span>
            </div>
            <p className="mt-1 text-[12.5px]">{DESCRIPCION[r]}</p>

            <ul className="mt-3 border-t border-line">
              {MODULOS.map((m) => {
                // Usuarios: se revisa "crear"; los demás: "editar" y "ver"
                const recurso = m.permiso[0];
                const edita = puede(r, recurso, recurso === "user" ? "create" : "editar");
                const ve = puede(r, m.permiso[0], m.permiso[1]);
                return (
                  <li key={m.key} className="flex items-center justify-between border-b border-line py-2 text-[13px] last:border-b-0">
                    <span className={ve ? "text-ink" : "text-ash"}>{m.nombre}</span>
                    {edita ? (
                      <span className="flex items-center gap-1 text-cyan-edge">
                        <Check size={14} strokeWidth={2} /> Ver y editar
                      </span>
                    ) : ve ? (
                      <span className="flex items-center gap-1 text-ink">
                        <Eye size={14} strokeWidth={1.8} /> Solo ver
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-ash">
                        <Minus size={14} /> Sin acceso
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
