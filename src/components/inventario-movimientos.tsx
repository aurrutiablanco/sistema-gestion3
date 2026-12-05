"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  deMilesimas,
  formatoCantidad,
  formatoDinero,
  type Medida,
} from "@/lib/inventario/numeros";
import { tiempoRelativo } from "@/lib/tiempo";
import { anularMovimientoAction } from "@/app/(app)/inventario/actions";
import {
  HojaMovimiento,
  type AlmacenSimple,
  type ProductoMov,
} from "@/components/inventario-hoja-movimiento";

export type MovimientoFila = {
  id: string;
  grupoId: string;
  fechaTexto: string;
  ms: number;
  tipo: "entrada" | "salida" | "ajuste" | "traslado";
  motivo: string;
  productoNombre: string;
  productoCodigo: string;
  medida: Medida;
  empaqueNombre: string | null;
  almacenNombre: string;
  cantidad: number; // con signo, milésimas
  saldo: number; // milésimas
  cantidadIngresada: number | null;
  enEmpaques: boolean;
  costoUnitario: number | null;
  precioUnitario: number | null;
  nota: string | null;
  anulado: boolean;
  usuarioNombre: string | null;
};

const MOTIVOS_LABEL: Record<string, string> = {
  compra: "Compra",
  devolucion: "Devolución",
  ajuste_positivo: "Ajuste positivo",
  venta: "Venta",
  merma: "Merma",
  consumo: "Consumo interno",
  ajuste_negativo: "Ajuste negativo",
  conteo: "Conteo físico",
  traslado: "Traslado",
  anulacion: "Anulación",
};

const FILTROS = [
  { clave: "todos", nombre: "Todos" },
  { clave: "entrada", nombre: "Entradas" },
  { clave: "salida", nombre: "Salidas" },
  { clave: "ajuste", nombre: "Ajustes" },
  { clave: "traslado", nombre: "Traslados" },
];

export function InventarioMovimientos({
  movimientos,
  productos,
  almacenes,
  puedeEditar,
  puedeCostos,
  ahora,
}: {
  movimientos: MovimientoFila[];
  productos: ProductoMov[];
  almacenes: AlmacenSimple[];
  puedeEditar: boolean;
  puedeCostos: boolean;
  ahora: number;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [aviso, setAviso] = useState("");
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [porAnular, setPorAnular] = useState<MovimientoFila | null>(null);
  const [notaAnular, setNotaAnular] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [errorAnular, setErrorAnular] = useState("");

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return movimientos.filter((m) => {
      if (filtro !== "todos" && m.tipo !== filtro) return false;
      if (!q) return true;
      return (
        m.productoNombre.toLowerCase().includes(q) ||
        m.productoCodigo.toLowerCase().includes(q) ||
        m.almacenNombre.toLowerCase().includes(q) ||
        (m.nota ?? "").toLowerCase().includes(q) ||
        (m.usuarioNombre ?? "").toLowerCase().includes(q)
      );
    });
  }, [busqueda, filtro, movimientos]);

  async function confirmarAnulacion() {
    if (!porAnular) return;
    setErrorAnular("");
    setOcupado(true);
    const res = await anularMovimientoAction(porAnular.grupoId, notaAnular);
    setOcupado(false);
    if (!res.ok) return setErrorAnular(res.mensaje);
    setPorAnular(null);
    setNotaAnular("");
    setAviso(res.mensaje);
    router.refresh();
  }

  return (
    <div className="pb-24">
      {aviso && (
        <p role="status" className="mb-3 rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink">
          {aviso}
        </p>
      )}

      {/* Buscador */}
      <div className="flex h-11 items-center gap-2.5 rounded-md border border-line-strong bg-card px-3.5 focus-within:ring-2 focus-within:ring-cyan">
        <Search size={18} className="text-ash" />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar producto, nota o usuario"
          className="h-full flex-1 bg-transparent text-base text-ink outline-none placeholder:text-warm"
        />
      </div>

      {/* Filtros por tipo */}
      <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1">
        {FILTROS.map((f) => (
          <button
            key={f.clave}
            type="button"
            onClick={() => setFiltro(f.clave)}
            className={`h-8 shrink-0 rounded-full border px-3 text-[12.5px] ${
              filtro === f.clave ? "border-soot bg-soot text-white" : "border-line bg-card text-ink"
            }`}
          >
            {f.nombre}
          </button>
        ))}
      </div>

      <p className="mt-2.5 text-[12.5px]">
        {filtrados.length} {filtrados.length === 1 ? "movimiento" : "movimientos"} · más recientes primero
      </p>

      {/* Lista de movimientos (Kardex) */}
      <ul className="mt-2 rounded-[10px] border border-line bg-card px-3.5 shadow-card">
        {filtrados.map((m) => {
          const positivo = m.cantidad > 0;
          const Icono =
            m.tipo === "entrada"
              ? ArrowDownLeft
              : m.tipo === "salida"
                ? ArrowUpRight
                : m.tipo === "traslado"
                  ? ArrowLeftRight
                  : SlidersHorizontal;
          const signo = positivo ? "+" : "−";
          const cantAbs = Math.abs(m.cantidad);
          const textoEmpaque =
            m.enEmpaques && m.cantidadIngresada
              ? `${new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 }).format(deMilesimas(m.cantidadIngresada))} ${(m.empaqueNombre || "bulto").toLowerCase()}${deMilesimas(m.cantidadIngresada) === 1 ? "" : "s"}`
              : null;

          return (
            <li key={m.id} className="border-b border-line py-3 last:border-b-0">
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 grid size-[30px] shrink-0 place-items-center rounded-full border ${
                    m.anulado
                      ? "border-line bg-canvas text-ash"
                      : positivo
                        ? "border-cyan-edge bg-wash text-cyan-edge"
                        : "border-line bg-canvas text-ink"
                  }`}
                >
                  <Icono size={15} strokeWidth={1.8} />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className={`truncate font-medium ${m.anulado ? "text-ash line-through" : "text-ink"}`}>
                      {m.productoNombre}
                    </p>
                    <span
                      className={`shrink-0 font-medium ${
                        m.anulado ? "text-ash line-through" : positivo ? "text-cyan-edge" : "text-ink"
                      }`}
                    >
                      {signo}
                      {formatoCantidad(cantAbs, m.medida)}
                    </span>
                  </div>

                  <p className="mt-0.5 text-[12px]">
                    {MOTIVOS_LABEL[m.motivo] ?? m.motivo} · {m.almacenNombre}
                    {textoEmpaque && ` · (${textoEmpaque})`}
                  </p>

                  <p className="mt-0.5 text-[12px] text-ash">
                    Saldo: <span className="text-ink">{formatoCantidad(m.saldo, m.medida)}</span>
                    {puedeCostos && m.costoUnitario != null && ` · Compra ${formatoDinero(m.costoUnitario)}`}
                    {m.precioUnitario != null && ` · Venta ${formatoDinero(m.precioUnitario)}`}
                  </p>

                  {m.nota && <p className="mt-1 text-[12px] text-ink">“{m.nota}”</p>}

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <p className="truncate text-[11.5px] text-ash" title={m.fechaTexto}>
                      {tiempoRelativo(m.ms, ahora)} · {m.fechaTexto}
                      {m.usuarioNombre && ` · ${m.usuarioNombre}`}
                    </p>

                    {m.anulado ? (
                      <span className="shrink-0 rounded-full border border-line px-2 text-[10.5px] text-ash">
                        Anulado
                      </span>
                    ) : (
                      puedeEditar &&
                      m.motivo !== "anulacion" && (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorAnular("");
                            setNotaAnular("");
                            setPorAnular(m);
                          }}
                          className="flex shrink-0 items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11px] text-ink"
                        >
                          <RotateCcw size={11} /> Anular
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}

        {filtrados.length === 0 && (
          <li className="py-8 text-center text-[13px]">
            Aún no hay movimientos registrados.
          </li>
        )}
      </ul>

      {/* Botón flotante para registrar movimiento */}
      {puedeEditar && productos.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md justify-end px-4">
          <button
            type="button"
            onClick={() => {
              setAviso("");
              setNuevoAbierto(true);
            }}
            className="pointer-events-auto flex h-[52px] items-center gap-2 rounded-full border border-cyan-edge bg-cyan pl-4 pr-5 font-medium text-white shadow-[rgba(0,0,0,0.1)_0px_4px_6px_-1px,rgba(0,0,0,0.1)_0px_2px_4px_-2px]"
          >
            <Plus size={22} strokeWidth={2} />
            Movimiento
          </button>
        </div>
      )}

      {puedeEditar && (
        <HojaMovimiento
          abierto={nuevoAbierto}
          onCerrar={() => setNuevoAbierto(false)}
          onListo={(msg) => {
            setNuevoAbierto(false);
            setAviso(msg);
          }}
          productos={productos}
          almacenes={almacenes}
          puedeCostos={puedeCostos}
        />
      )}

      {/* Hoja de confirmación para anular movimiento */}
      <>
        <div
          onClick={() => setPorAnular(null)}
          aria-hidden
          className={`fixed inset-0 z-40 bg-ink/20 backdrop-blur-[3px] transition-opacity duration-300 ${
            porAnular ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
        />
        <div
          role="dialog"
          aria-label="Anular movimiento"
          inert={!porAnular}
          className={`fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md rounded-t-2xl border-t border-line bg-card px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 transition-transform duration-300 ${
            porAnular ? "translate-y-0" : "translate-y-full"
          }`}
        >
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong" />
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[22px] tracking-[-0.025em] text-ink">
              Anular <span className="rounded bg-wash px-1.5 text-cyan-edge">movimiento</span>
            </h2>
            <button
              type="button"
              onClick={() => setPorAnular(null)}
              aria-label="Cerrar"
              className="grid size-9 place-items-center rounded-full border border-line text-ink"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>
          {porAnular && (
            <div className="mt-3">
              <p className="text-[13px]">
                Se creará un movimiento inverso para revertir el stock de{" "}
                <b className="text-ink">{porAnular.productoNombre}</b>. El registro original se conserva marcado como anulado.
              </p>
              <label htmlFor="nota-anular" className="mb-1.5 mt-3 block text-[13px] font-medium text-ink">
                Motivo de anulación <span className="font-normal text-ash">opcional</span>
              </label>
              <input
                id="nota-anular"
                value={notaAnular}
                onChange={(e) => setNotaAnular(e.target.value)}
                placeholder="ej. Cantidad cargada por error"
                className="h-11 w-full rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan"
              />
              {errorAnular && (
                <p role="alert" className="mt-3 rounded-md border border-line bg-canvas px-3 py-2 text-[13px] text-ink">
                  {errorAnular}
                </p>
              )}
              <div className="mt-4 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setPorAnular(null)}
                  className="h-11 flex-1 rounded-full border border-line bg-card text-ink"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={confirmarAnulacion}
                  className="h-11 flex-[1.3] rounded-full bg-soot font-medium text-white disabled:opacity-60"
                >
                  {ocupado ? "Anulando…" : "Sí, anular"}
                </button>
              </div>
            </div>
          )}
        </div>
      </>
    </div>
  );
}
