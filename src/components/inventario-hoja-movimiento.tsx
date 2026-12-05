"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, SlidersHorizontal, X } from "lucide-react";
import {
  ESCALA_CANTIDAD,
  aDinero,
  aMilesimas,
  deDinero,
  equivalenteEmpaque,
  formatoCantidad,
  formatoDinero,
  leerNumero,
  type Medida,
} from "@/lib/inventario/numeros";
import {
  registrarMovimientoAction,
  type DatosMovimiento,
} from "@/app/(app)/inventario/actions";

export type AlmacenSimple = {
  id: string;
  nombre: string;
  activo: boolean;
};

export type ProductoMov = {
  id: string;
  codigo: string;
  nombre: string;
  medida: Medida;
  empaqueNombre: string | null;
  empaqueFactor: number | null;
  costoPromedio: number | null;
  precioVenta: number;
  stockPorAlmacen: Record<string, number>;
};

type Tipo = DatosMovimiento["tipo"];
type Motivo = DatosMovimiento["motivo"];

const TIPOS: { clave: Tipo; nombre: string; icono: typeof ArrowDownLeft }[] = [
  { clave: "entrada", nombre: "Entrada", icono: ArrowDownLeft },
  { clave: "salida", nombre: "Salida", icono: ArrowUpRight },
  { clave: "ajuste", nombre: "Ajuste", icono: SlidersHorizontal },
  { clave: "traslado", nombre: "Traslado", icono: ArrowLeftRight },
];

const MOTIVOS_POR_TIPO: Record<Tipo, { clave: Motivo; nombre: string }[]> = {
  entrada: [
    { clave: "compra", nombre: "Compra a proveedor" },
    { clave: "devolucion", nombre: "Devolución de cliente" },
    { clave: "ajuste_positivo", nombre: "Ingreso por ajuste" },
  ],
  salida: [
    { clave: "venta", nombre: "Venta" },
    { clave: "merma", nombre: "Merma / daño / vencimiento" },
    { clave: "consumo", nombre: "Consumo interno" },
  ],
  ajuste: [
    { clave: "ajuste_positivo", nombre: "Ajuste positivo (sumar)" },
    { clave: "ajuste_negativo", nombre: "Ajuste negativo (restar)" },
    { clave: "conteo", nombre: "Diferencia de conteo (sumar)" },
  ],
  traslado: [{ clave: "traslado", nombre: "Traslado entre almacenes" }],
};

const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan disabled:bg-canvas disabled:text-ash";
const etiqueta = "mb-1.5 mt-3 text-[13px] font-medium text-ink";
const botonPrincipal =
  "h-[50px] w-full rounded-full border border-cyan-edge bg-cyan font-medium text-white disabled:opacity-60";

function fechaLocalInput() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function HojaMovimiento({
  abierto,
  onCerrar,
  onListo,
  productos,
  almacenes,
  puedeCostos,
  productoInicialId,
  tipoInicial = "entrada",
}: {
  abierto: boolean;
  onCerrar: () => void;
  onListo: (msg: string) => void;
  productos: ProductoMov[];
  almacenes: AlmacenSimple[];
  puedeCostos: boolean;
  productoInicialId?: string;
  tipoInicial?: Tipo;
}) {
  const router = useRouter();
  const almacenesActivos = useMemo(() => almacenes.filter((a) => a.activo), [almacenes]);
  const almacenDefecto = almacenesActivos[0]?.id ?? "principal";

  const [tipo, setTipo] = useState<Tipo>(tipoInicial);
  const [motivo, setMotivo] = useState<Motivo>(MOTIVOS_POR_TIPO[tipoInicial][0].clave);
  const [productoId, setProductoId] = useState(productoInicialId || productos[0]?.id || "");
  const [almacenId, setAlmacenId] = useState(almacenDefecto);
  const [almacenDestinoId, setAlmacenDestinoId] = useState(
    almacenesActivos.find((a) => a.id !== almacenDefecto)?.id ?? ""
  );
  const [fechaTexto, setFechaTexto] = useState(fechaLocalInput);
  const [cantidadTexto, setCantidadTexto] = useState("");
  const [enEmpaques, setEnEmpaques] = useState(false);
  const [valorTexto, setValorTexto] = useState("");
  const [valorEsPorEmpaque, setValorEsPorEmpaque] = useState(false);
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const prod = useMemo(
    () => productos.find((p) => p.id === productoId) ?? null,
    [productos, productoId]
  );

  useEffect(() => {
    if (!abierto) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [abierto]);

  // Reinicia valores cada vez que se abre la hoja
  useEffect(() => {
    if (!abierto) return;
    const t = tipoInicial;
    const pId = productoInicialId || productos[0]?.id || "";
    const pSel = productos.find((p) => p.id === pId);
    setTipo(t);
    setMotivo(MOTIVOS_POR_TIPO[t][0].clave);
    setProductoId(pId);
    setAlmacenId(almacenDefecto);
    setAlmacenDestinoId(almacenesActivos.find((a) => a.id !== almacenDefecto)?.id ?? "");
    setFechaTexto(fechaLocalInput());
    setCantidadTexto("");
    setEnEmpaques(false);
    setValorEsPorEmpaque(false);
    if (t === "salida" && pSel && pSel.precioVenta > 0) {
      setValorTexto(String(deDinero(pSel.precioVenta)).replace(".", ","));
    } else if (t === "entrada" && puedeCostos && pSel?.costoPromedio && pSel.costoPromedio > 0) {
      setValorTexto(String(deDinero(pSel.costoPromedio)).replace(".", ","));
    } else {
      setValorTexto("");
    }
    setNota("");
    setError("");
  }, [abierto, tipoInicial, productoInicialId, productos, almacenDefecto, almacenesActivos, puedeCostos]);

  function cambiarTipo(nuevo: Tipo) {
    setTipo(nuevo);
    setMotivo(MOTIVOS_POR_TIPO[nuevo][0].clave);
    setError("");
    if (nuevo === "salida" && prod && prod.precioVenta > 0) {
      setValorTexto(String(deDinero(prod.precioVenta)).replace(".", ","));
      setValorEsPorEmpaque(false);
    } else if (nuevo === "entrada" && puedeCostos && prod?.costoPromedio && prod.costoPromedio > 0) {
      setValorTexto(String(deDinero(prod.costoPromedio)).replace(".", ","));
      setValorEsPorEmpaque(false);
    } else {
      setValorTexto("");
    }
  }

  function cambiarProducto(idNuevo: string) {
    setProductoId(idNuevo);
    const pSel = productos.find((p) => p.id === idNuevo);
    if (!pSel?.empaqueFactor) {
      setEnEmpaques(false);
      setValorEsPorEmpaque(false);
    }
    if (tipo === "salida" && pSel && pSel.precioVenta > 0) {
      setValorTexto(String(deDinero(pSel.precioVenta)).replace(".", ","));
    } else if (tipo === "entrada" && puedeCostos && pSel?.costoPromedio && pSel.costoPromedio > 0) {
      setValorTexto(String(deDinero(pSel.costoPromedio)).replace(".", ","));
    } else {
      setValorTexto("");
    }
  }

  const tieneEmpaque = Boolean(prod?.empaqueFactor && prod.empaqueFactor > 0);
  const unidadBase = prod?.medida === "peso" ? "kg" : "und";
  const nombreEmpaque = prod?.empaqueNombre || "Bulto";
  const stockActual = prod?.stockPorAlmacen[almacenId] ?? 0;

  // Cálculo en vivo: si está en bultos, multiplica automáticamente por el factor
  const cantidadNum = leerNumero(cantidadTexto);
  const cantidadBaseMilesimas = useMemo(() => {
    if (!prod || cantidadNum == null || cantidadNum <= 0) return 0;
    const ingresada = aMilesimas(cantidadNum);
    if (enEmpaques && prod.empaqueFactor && prod.empaqueFactor > 0) {
      return Math.round((ingresada * prod.empaqueFactor) / ESCALA_CANTIDAD);
    }
    return ingresada;
  }, [prod, cantidadNum, enEmpaques]);

  const esNegativo =
    tipo === "salida" ||
    tipo === "traslado" ||
    (tipo === "ajuste" && motivo === "ajuste_negativo");
  const stockResultante =
    cantidadBaseMilesimas > 0
      ? stockActual + (esNegativo ? -cantidadBaseMilesimas : cantidadBaseMilesimas)
      : stockActual;

  // Vista previa del monto unitario y total
  const valorNum = leerNumero(valorTexto);
  const resumenDinero = useMemo(() => {
    if (!prod || valorNum == null || valorNum <= 0 || cantidadBaseMilesimas <= 0) return null;
    let unitario = aDinero(valorNum);
    if (enEmpaques && valorEsPorEmpaque && prod.empaqueFactor && prod.empaqueFactor > 0) {
      unitario = Math.round((unitario * ESCALA_CANTIDAD) / prod.empaqueFactor);
    }
    const total = Math.round((unitario * cantidadBaseMilesimas) / ESCALA_CANTIDAD);
    return { unitario, total };
  }, [prod, valorNum, cantidadBaseMilesimas, enEmpaques, valorEsPorEmpaque]);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!prod) return setError("Elige un producto.");
    if (cantidadNum == null || cantidadNum <= 0) {
      return setError("Escribe una cantidad mayor que cero.");
    }
    if (tipo === "traslado" && (!almacenDestinoId || almacenDestinoId === almacenId)) {
      return setError("Elige un almacén de destino diferente al de origen.");
    }

    setError("");
    setGuardando(true);
    const res = await registrarMovimientoAction({
      tipo,
      motivo,
      productoId: prod.id,
      almacenId,
      almacenDestinoId: tipo === "traslado" ? almacenDestinoId : null,
      fechaTexto,
      cantidadTexto,
      enEmpaques: tieneEmpaque && enEmpaques,
      valorTexto: valorTexto.trim() || null,
      valorEsPorEmpaque: tieneEmpaque && enEmpaques && valorEsPorEmpaque,
      nota: nota.trim() || null,
    });
    setGuardando(false);

    if (!res.ok) return setError(res.mensaje);
    router.refresh();
    onListo(res.mensaje);
  }

  return (
    <>
      <div
        onClick={onCerrar}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/20 backdrop-blur-[3px] transition-opacity duration-300 ${
          abierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label="Registrar movimiento"
        inert={!abierto}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92dvh] max-w-md overflow-y-auto rounded-t-2xl border-t border-line bg-card px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 transition-transform duration-300 ${
          abierto ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong" />
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[22px] tracking-[-0.025em] text-ink">
            Registrar <span className="rounded bg-wash px-1.5 text-cyan-edge">movimiento</span>
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-9 place-items-center rounded-full border border-line text-ink"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>

        {/* Selector de tipo de movimiento */}
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {TIPOS.map((t) => {
            const Icono = t.icono;
            const activo = tipo === t.clave;
            return (
              <button
                key={t.clave}
                type="button"
                onClick={() => cambiarTipo(t.clave)}
                className={`flex h-11 flex-col items-center justify-center rounded-lg border text-[11.5px] font-medium ${
                  activo
                    ? "border-soot bg-soot text-white"
                    : "border-line bg-canvas text-ink"
                }`}
              >
                <Icono size={15} strokeWidth={1.8} />
                {t.nombre}
              </button>
            );
          })}
        </div>

        <form onSubmit={enviar} className="mt-2 flex flex-col">
          <label htmlFor="mov-prod" className={etiqueta}>Producto</label>
          <select
            id="mov-prod"
            value={productoId}
            onChange={(e) => cambiarProducto(e.target.value)}
            className={campo}
          >
            {productos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} ({p.codigo})
              </option>
            ))}
          </select>

          {prod && (
            <div className="mt-2 flex items-center justify-between rounded-lg border border-line bg-canvas px-3 py-2 text-[12.5px]">
              <span>Stock actual en almacén</span>
              <span className="font-medium text-ink">
                {formatoCantidad(stockActual, prod.medida)}
                {tieneEmpaque &&
                  ` (${equivalenteEmpaque(stockActual, prod.empaqueFactor, prod.empaqueNombre)})`}
              </span>
            </div>
          )}

          {/* Cantidad + Toggle automático Und/Kg <-> Bulto */}
          <div className="mt-3 flex items-center justify-between">
            <label htmlFor="mov-cant" className="text-[13px] font-medium text-ink">
              Cantidad {tieneEmpaque && enEmpaques ? `en ${nombreEmpaque.toLowerCase()}s` : `en ${unidadBase}`}
            </label>
            {tieneEmpaque && (
              <div className="flex rounded-full border border-line bg-canvas p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => {
                    setEnEmpaques(false);
                    setValorEsPorEmpaque(false);
                  }}
                  className={`rounded-full px-2.5 py-0.5 font-medium ${
                    !enEmpaques ? "bg-soot text-white" : "text-ink"
                  }`}
                >
                  {unidadBase}
                </button>
                <button
                  type="button"
                  onClick={() => setEnEmpaques(true)}
                  className={`rounded-full px-2.5 py-0.5 font-medium ${
                    enEmpaques ? "bg-cyan text-white" : "text-ink"
                  }`}
                >
                  {nombreEmpaque}
                </button>
              </div>
            )}
          </div>

          <input
            id="mov-cant"
            inputMode="decimal"
            value={cantidadTexto}
            onChange={(e) => setCantidadTexto(e.target.value)}
            placeholder={enEmpaques ? `ej. 2 (${nombreEmpaque.toLowerCase()}s)` : `ej. 10 (${unidadBase})`}
            className={`${campo} mt-1.5`}
          />

          {/* Equivalencia automática en vivo cuando opera en Bultos */}
          {prod && tieneEmpaque && enEmpaques && (
            <div className="mt-2 rounded-lg border border-cyan-edge/40 bg-wash/40 px-3 py-2 text-[12.5px] text-ink">
              1 {nombreEmpaque.toLowerCase()} ={" "}
              <b>{formatoCantidad(prod.empaqueFactor ?? 0, prod.medida)}</b>
              {cantidadBaseMilesimas > 0 && (
                <>
                  {" "}→ Total:{" "}
                  <b className="text-cyan-edge">
                    {formatoCantidad(cantidadBaseMilesimas, prod.medida)}
                  </b>
                </>
              )}
            </div>
          )}

          {/* Stock resultante en vivo */}
          {prod && cantidadBaseMilesimas > 0 && (
            <p className="mt-1.5 text-[12px]">
              Nuevo stock en almacén:{" "}
              <b className="font-medium text-ink">
                {formatoCantidad(stockResultante, prod.medida)}
              </b>
            </p>
          )}

          {/* Valor de compra (entradas, si tiene permiso costos) o valor de venta (salidas) */}
          {((tipo === "entrada" && puedeCostos) || tipo === "salida") && (
            <>
              <div className="mt-3 flex items-center justify-between">
                <label htmlFor="mov-valor" className="text-[13px] font-medium text-ink">
                  {tipo === "entrada" ? "Valor de compra (USD)" : "Valor de venta (USD)"}{" "}
                  <span className="font-normal text-ash">opcional</span>
                </label>
                {tieneEmpaque && enEmpaques && (
                  <button
                    type="button"
                    onClick={() => setValorEsPorEmpaque(!valorEsPorEmpaque)}
                    className="rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[11.5px] text-ink"
                  >
                    {valorEsPorEmpaque ? `Por ${nombreEmpaque.toLowerCase()}` : `Por ${unidadBase}`}
                  </button>
                )}
              </div>
              <input
                id="mov-valor"
                inputMode="decimal"
                value={valorTexto}
                onChange={(e) => setValorTexto(e.target.value)}
                placeholder="ej. 1,50"
                className={`${campo} mt-1.5`}
              />
              {resumenDinero && (
                <p className="mt-1 text-[12px]">
                  Unitario: <b className="text-ink">{formatoDinero(resumenDinero.unitario)}/{unidadBase}</b> · Total:{" "}
                  <b className="text-ink">{formatoDinero(resumenDinero.total)}</b>
                </p>
              )}
            </>
          )}

          {/* Almacén (y destino si es traslado) */}
          <div className={tipo === "traslado" ? "grid grid-cols-2 gap-2.5" : ""}>
            <div>
              <label htmlFor="mov-alm" className={etiqueta}>
                {tipo === "traslado" ? "Desde almacén" : "Almacén"}
              </label>
              <select
                id="mov-alm"
                value={almacenId}
                onChange={(e) => setAlmacenId(e.target.value)}
                className={campo}
              >
                {almacenesActivos.map((a) => (
                  <option key={a.id} value={a.id}>{a.nombre}</option>
                ))}
              </select>
            </div>

            {tipo === "traslado" && (
              <div>
                <label htmlFor="mov-dest" className={etiqueta}>Hacia almacén</label>
                <select
                  id="mov-dest"
                  value={almacenDestinoId}
                  onChange={(e) => setAlmacenDestinoId(e.target.value)}
                  className={campo}
                >
                  <option value="">Elegir…</option>
                  {almacenesActivos
                    .filter((a) => a.id !== almacenId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>{a.nombre}</option>
                    ))}
                </select>
              </div>
            )}
          </div>

          {tipo !== "traslado" && (
            <>
              <label htmlFor="mov-motivo" className={etiqueta}>Motivo</label>
              <select
                id="mov-motivo"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value as Motivo)}
                className={campo}
              >
                {MOTIVOS_POR_TIPO[tipo].map((m) => (
                  <option key={m.clave} value={m.clave}>{m.nombre}</option>
                ))}
              </select>
            </>
          )}

          <label htmlFor="mov-fecha" className={etiqueta}>Fecha y hora del movimiento</label>
          <input
            id="mov-fecha"
            type="datetime-local"
            value={fechaTexto}
            onChange={(e) => setFechaTexto(e.target.value)}
            className={campo}
          />

          <label htmlFor="mov-nota" className={etiqueta}>
            Nota <span className="font-normal text-ash">opcional</span>
          </label>
          <input
            id="mov-nota"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="ej. Factura #104, proveedor, observación…"
            className={`${campo} placeholder:text-ash`}
          />

          {error && (
            <p role="alert" className="mt-4 rounded-md border border-line bg-canvas px-3 py-2.5 text-[13px] text-ink">
              {error}
            </p>
          )}

          <button type="submit" disabled={guardando} className={`${botonPrincipal} mt-5`}>
            {guardando ? "Guardando…" : `Guardar ${tipo}`}
          </button>
        </form>
      </div>
    </>
  );
}
