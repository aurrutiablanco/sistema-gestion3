import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { getSession, iniciales, modulosPermitidos } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { MODULOS } from "@/modules";

export default function InicioPage() {
  return (
    <Suspense fallback={<p>Cargando…</p>}>
      <Inicio />
    </Suspense>
  );
}

async function Inicio() {
  const session = await getSession();
  if (!session) redirect("/login");

  const { user } = session;
  const rol = ROLE_LABELS[user.role ?? ""] ?? user.role ?? "";
  const permitidos = modulosPermitidos(user.role);
  const modulos = MODULOS.filter((m) => permitidos.includes(m.key));
  const fecha = new Intl.DateTimeFormat("es-VE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Caracas",
  }).format(new Date());

  return (
    <div className="flex flex-col">
      {/* Saludo */}
      <div className="mb-6 flex items-center gap-3.5 rounded-[10px] border border-line bg-card p-[18px] shadow-card">
        <div className="grid size-12 shrink-0 place-items-center rounded-full bg-soot font-medium text-white">
          {iniciales(user.name)}
        </div>
        <div>
          <p className="font-display text-2xl leading-tight tracking-[-0.02em] text-ink">
            Hola, {user.name.split(" ")[0]}
          </p>
          <p>
            {rol} · {fecha}
          </p>
        </div>
      </div>

      {/* Módulos */}
      <h2 className="font-display text-[22px] tracking-[-0.025em] text-ink">
        Tus <span className="rounded bg-wash px-1.5 text-cyan-edge">módulos</span>
      </h2>
      <p className="text-[12.5px]">
        {modulos.length} {modulos.length === 1 ? "módulo disponible" : "módulos disponibles"} para tu rol
      </p>

      <div className="mb-6 mt-4 grid grid-cols-4 gap-2.5">
        {modulos.map((m) => {
          const Icono = m.icono;
          const contenido = (
            <>
              <span
                className={`relative grid aspect-square w-full place-items-center rounded-[10px] border ${
                  m.disponible
                    ? "border-cyan-edge bg-[#f3f9fe] text-cyan-edge"
                    : "border-line bg-canvas text-ash"
                }`}
              >
                <Icono size={22} strokeWidth={1.6} />
                {!m.disponible && (
                  <span className="absolute -right-1 -top-2 rounded-full border border-line bg-card px-1.5 text-[9.5px] leading-[1.7] text-ash">
                    Pronto
                  </span>
                )}
              </span>
              <span className={`text-[11.5px] leading-tight ${m.disponible ? "text-ink" : "text-ash"}`}>
                {m.nombre}
              </span>
            </>
          );

          return m.disponible ? (
            <Link key={m.key} href={m.href} className="flex flex-col items-center gap-1.5 text-center">
              {contenido}
            </Link>
) : (
            <div key={m.key} aria-disabled className="flex flex-col items-center gap-1.5 text-center">
              {contenido}
            </div>
          );
        })}
      </div>

      <p className="flex items-center gap-2.5 rounded-[10px] border border-line px-3.5 py-3 text-[12.5px]">
        <Lock size={16} className="shrink-0 text-ash" />
        Solo ves los módulos que tu rol tiene permitidos.
      </p>
    </div>
  );
}
