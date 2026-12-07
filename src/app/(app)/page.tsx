import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { ChevronRight, Lock } from "lucide-react";
import { db } from "@/db";
import { bitacora, compra, existencia, producto } from "@/db/schema";
import { getSession, iniciales, modulosPermitidos, puede } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/permissions";
import { MODULOS } from "@/modules";
import { formatoDinero } from "@/lib/inventario/numeros";
import { formatoBs } from "@/lib/compras/formato";
import { ahoraMs, tiempoRelativo } from "@/lib/tiempo";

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

  const veInventario = puede(user.role, "inventario", "ver");
  const veCompras = puede(user.role, "compras", "ver");
  const veBitacora = puede(user.role, "user", "list");

  const ahora = ahoraMs();
  const hoyDate = new Date(ahora);
  // Inicio de mes exacto en hora de Venezuela (UTC-4, sin horario de verano)
  const ahoraVe = new Date(ahora - 4 * 60 * 60 * 1000);
  const inicioMes = new Date(
    Date.UTC(ahoraVe.getUTCFullYear(), ahoraVe.getUTCMonth(), 1, 4, 0, 0)
  );
  const fecha = new Intl.DateTimeFormat("es-VE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Caracas",
  }).format(hoyDate);

  const [productosDb, existenciasDb, comprasMesAgg, porPagarAgg, eventosDb] =
    await Promise.all([
      veInventario
        ? db.select().from(producto).where(eq(producto.activo, true))
        : Promise.resolve([]),
      veInventario ? db.select().from(existencia) : Promise.resolve([]),
      veCompras
        ? db
            .select({
              totalUsd: sql<number>`coalesce(sum(${compra.total}), 0)`,
              totalBs: sql<number>`coalesce(sum(${compra.montoBs}), 0)`,
            })
            .from(compra)
            .where(and(eq(compra.estado, "confirmada"), gte(compra.fecha, inicioMes)))
        : Promise.resolve([{ totalUsd: 0, totalBs: 0 }]),
      veCompras
        ? db
            .select({
              saldo: sql<number>`coalesce(sum(${compra.saldoPendienteUsd}), 0)`,
            })
            .from(compra)
            .where(eq(compra.estado, "confirmada"))
        : Promise.resolve([{ saldo: 0 }]),
      veBitacora
        ? db.select().from(bitacora).orderBy(desc(bitacora.fecha)).limit(6)
        : Promise.resolve([]),
    ]);

  // KPIs Inventario
  const stockPorProd = new Map<string, number>();
  for (const ex of existenciasDb) {
    stockPorProd.set(ex.productoId, (stockPorProd.get(ex.productoId) ?? 0) + ex.cantidad);
  }
  const productosActivos = productosDb.length;
  let stockBajo = 0;
  for (const p of productosDb) {
    if (p.stockMinimo > 0 && (stockPorProd.get(p.id) ?? 0) <= p.stockMinimo) {
      stockBajo++;
    }
  }

  // KPIs Compras (agregación directa SQL en Turso, sin límite de filas)
  const comprasMesUsd = Number(comprasMesAgg[0]?.totalUsd ?? 0);
  const comprasMesBs = Number(comprasMesAgg[0]?.totalBs ?? 0);
  const porPagarUsd = Number(porPagarAgg[0]?.saldo ?? 0);

  const hayKpis = veInventario || veCompras;

  return (
    <div className="flex flex-col gap-5">
      {/* Saludo (más compacto en desktop, tarjeta protagonista en móvil) */}
      <div className="flex items-center justify-between gap-3.5 rounded-[12px] border border-line bg-card p-4 shadow-card lg:p-5">
        <div className="flex items-center gap-3.5">
          <div className="grid size-12 shrink-0 place-items-center rounded-full bg-soot font-medium text-white">
            {iniciales(user.name)}
          </div>
          <div>
            <p className="font-display text-2xl leading-tight tracking-[-0.02em] text-ink">
              Hola, {user.name.split(" ")[0]}
            </p>
            <p className="text-[13px] capitalize text-warm">
              {rol} · {fecha}
            </p>
          </div>
        </div>
      </div>

      {/* KPIs principales (2 cols móvil, 4 cols PC) */}
      {hayKpis && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {veInventario && (
            <>
              <Link
                href="/inventario"
                className="rounded-[12px] border border-line bg-card p-4 shadow-card transition-colors hover:border-line-strong"
              >
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ash">
                  Productos activos
                </p>
                <p className="mt-1 font-display text-2xl text-ink lg:text-3xl">
                  {productosActivos}
                </p>
              </Link>
              <Link
                href="/inventario"
                className="rounded-[12px] border border-line bg-card p-4 shadow-card transition-colors hover:border-line-strong"
              >
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ash">
                  Stock bajo
                </p>
                <p
                  className={`mt-1 font-display text-2xl lg:text-3xl ${
                    stockBajo > 0 ? "text-cyan-edge" : "text-ink"
                  }`}
                >
                  {stockBajo}
                </p>
              </Link>
            </>
          )}
          {veCompras && (
            <>
              <Link
                href="/compras"
                className="rounded-[12px] border border-line bg-card p-4 shadow-card transition-colors hover:border-line-strong"
              >
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ash">
                  Compras del mes
                </p>
                <p className="mt-1 truncate font-display text-2xl text-ink lg:text-3xl">
                  {formatoDinero(comprasMesUsd)}
                </p>
                {comprasMesBs > 0 && (
                  <p className="mt-0.5 truncate text-[12px] font-medium text-cyan-edge">
                    {formatoBs(comprasMesBs)}
                  </p>
                )}
              </Link>
              <Link
                href="/compras"
                className="rounded-[12px] border border-line bg-card p-4 shadow-card transition-colors hover:border-line-strong"
              >
                <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-ash">
                  Por pagar (CxP)
                </p>
                <p className="mt-1 truncate font-display text-2xl text-ink lg:text-3xl">
                  {formatoDinero(porPagarUsd)}
                </p>
              </Link>
            </>
          )}
        </div>
      )}

      {/* Layout 2 columnas en PC: Accesos rápidos + Actividad reciente */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className={veBitacora ? "lg:col-span-7" : "lg:col-span-12"}>
          <h2 className="font-display text-[21px] tracking-[-0.025em] text-ink">
            Tus <span className="rounded bg-wash px-1.5 text-cyan-edge">módulos</span>
          </h2>
          <p className="text-[12.5px]">
            {modulos.length}{" "}
            {modulos.length === 1 ? "módulo disponible" : "módulos disponibles"} para tu rol
          </p>

          {/* Cuadrícula compacta en móvil, tarjetas anchas en PC */}
          <div className="mt-3.5 grid grid-cols-4 gap-2.5 lg:grid-cols-2 lg:gap-3">
            {modulos.map((m) => {
              const Icono = m.icono;
              const claseIcono = m.disponible
                ? "border-cyan-edge/50 bg-[#f3f9fe] text-cyan-edge"
                : "border-line bg-canvas text-ash";

              const contenido = (
                <>
                  {/* Móvil: ícono cuadrado arriba + texto abajo */}
                  <div className="flex flex-col items-center gap-1.5 text-center lg:hidden">
                    <span
                      className={`relative grid aspect-square w-full place-items-center rounded-[10px] border ${claseIcono}`}
                    >
                      <Icono size={22} strokeWidth={1.6} />
                      {!m.disponible && (
                        <span className="absolute -right-1 -top-2 rounded-full border border-line bg-card px-1.5 text-[9.5px] leading-[1.7] text-ash">
                          Pronto
                        </span>
                      )}
                    </span>
                    <span
                      className={`text-[11.5px] leading-tight ${
                        m.disponible ? "text-ink" : "text-ash"
                      }`}
                    >
                      {m.nombre}
                    </span>
                  </div>

                  {/* PC: tarjeta horizontal limpia */}
                  <div
                    className={`hidden items-center gap-3.5 rounded-[12px] border bg-card p-4 shadow-card transition-colors lg:flex ${
                      m.disponible
                        ? "border-line hover:border-cyan-edge"
                        : "border-line/70 opacity-70"
                    }`}
                  >
                    <span
                      className={`grid size-11 shrink-0 place-items-center rounded-full border ${claseIcono}`}
                    >
                      <Icono size={20} strokeWidth={1.7} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`truncate font-medium ${
                          m.disponible ? "text-ink" : "text-ash"
                        }`}
                      >
                        {m.nombre}
                      </p>
                      <p className="text-[12px] text-ash">{m.seccion}</p>
                    </div>
                    {m.disponible ? (
                      <ChevronRight size={16} className="shrink-0 text-ash" />
                    ) : (
                      <span className="rounded-full border border-line bg-canvas px-2 py-0.5 text-[10.5px] text-ash">
                        Pronto
                      </span>
                    )}
                  </div>
                </>
              );

              return m.disponible ? (
                <Link key={m.key} href={m.href} className="block">
                  {contenido}
                </Link>
              ) : (
                <div key={m.key} aria-disabled>
                  {contenido}
                </div>
              );
            })}
          </div>
        </section>

        {/* Actividad reciente (solo visible si tiene acceso a bitácora) */}
        {veBitacora && (
          <section className="lg:col-span-5">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-[21px] tracking-[-0.025em] text-ink">
                Actividad reciente
              </h2>
              <Link
                href="/usuarios/bitacora"
                className="text-[12.5px] font-medium text-cyan-edge hover:underline"
              >
                Ver bitácora →
              </Link>
            </div>
            <p className="text-[12.5px]">Últimos registros del sistema</p>

            <ul className="mt-3.5 divide-y divide-line rounded-[12px] border border-line bg-card px-4 shadow-card">
              {eventosDb.map((ev) => (
                <li key={ev.id} className="py-3">
                  <p className="text-[13px] font-medium leading-snug text-ink">
                    {ev.actorNombre ? `${ev.actorNombre} · ` : ""}
                    {ev.objetivoNombre || ev.accion}
                  </p>
                  {ev.detalle && (
                    <p className="mt-0.5 truncate text-[12px] text-warm">{ev.detalle}</p>
                  )}
                  <p className="mt-0.5 text-[11px] text-ash">
                    {ev.accion} · {tiempoRelativo(ev.fecha.getTime(), ahora)}
                  </p>
                </li>
              ))}
              {eventosDb.length === 0 && (
                <li className="py-8 text-center text-[13px] text-warm">
                  Aún no hay actividad registrada.
                </li>
              )}
            </ul>
          </section>
        )}
      </div>

      <p className="flex items-center gap-2.5 rounded-[10px] border border-line bg-card/60 px-3.5 py-2.5 text-[12.5px]">
        <Lock size={15} className="shrink-0 text-ash" />
        Solo ves los módulos y datos que tu rol tiene permitidos.
      </p>
    </div>
  );
}
