"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Barcode,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  ESCALA_CANTIDAD,
  aDinero,
  aMilesimas,
  deDinero,
  deMilesimas,
  formatoCantidad,
  formatoDinero,
  leerNumero,
  type Medida,
} from "@/lib/inventario/numeros";
import { crearCompraAction } from "@/app/(app)/compras/actions";

export type ProductoCatalogoCompra = {
  id: string;
  codigo: string;
  nombre: string;
  categoriaId: string | null;
  categoriaNombre: string | null;
  medida: Medida;
  empaqueNombre: string | null;
  empaqueFactor: number | null;
  costoPromedio: number;
  stockTotal: number;
};

type SimpleRef = { id: string; nombre: string };

type Renglon = {
  uid: string;
  producto: ProductoCatalogoCompra;
  almacenId: string;
  cantidadTexto: string;
  enEmpaques: boolean;
  costoTexto: string;
  costoEsPorEmpaque: boolean;
  descuentoPctTexto: string;
  ivaPct: number; // 0 o 1600
};

type ModoBusqueda = "todos" | "nombre" | "codigo" | "categoria";

const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-3 text-[15px] text-ink outline-none focus:ring-2 focus:ring-cyan disabled:bg-canvas disabled:text-ash";
const campoCompacto =
  "h-10 w-full rounded-md border border-line-strong bg-card px-2.5 text-[14px] text-ink outline-none focus:ring-2 focus:ring-cyan";
const etiqueta = "mb-1 block text-[12.5px] font-medium text-ink";

function numATexto(n: number) {
  if (!n) return "";
  return String(n).replace(".", ",");
}

function calcularRenglon(r: Renglon, descGlobalPct: number) {
  const cantNum = leerNumero(r.cantidadTexto) ?? 0;
  const cantidadIngresada = cantNum > 0 ? aMilesimas(cantNum) : 0;

  let cantidadBase = cantidadIngresada;
  const factor = r.producto.empaqueFactor ?? 0;
  if (r.enEmpaques && factor > 0) {
    cantidadBase = Math.round((cantidadIngresada * factor) / ESCALA_CANTIDAD);
  }

  const costoNum = leerNumero(r.costoTexto) ?? 0;
  let costoUnitario = costoNum > 0 ? aDinero(costoNum) : 0;
  if (r.enEmpaques && r.costoEsPorEmpaque && factor > 0) {
    costoUnitario = Math.round((costoUnitario * ESCALA_CANTIDAD) / factor);
  }

  const descNum = Math.min(100, Math.max(0, leerNumero(r.descuentoPctTexto) ?? 0));
  const descPct = Math.round(descNum * 100);

  const bruto = Math.round((cantidadBase * costoUnitario) / ESCALA_CANTIDAD);
  const descMonto = Math.round((bruto * descPct) / 10000);
  const neto = bruto - descMonto;

  const baseImponible = Math.round((neto * (10000 - descGlobalPct)) / 10000);
  const ivaMonto = Math.round((baseImponible * r.ivaPct) / 10000);

  return { cantidadBase, costoUnitario, neto, ivaMonto };
}

export function ComprasNuevaForm({
  productos,
  categorias,
  almacenes,
  fechaHoy,
  numeroSugerido,
}: {
  productos: ProductoCatalogoCompra[];
  categorias: SimpleRef[];
  almacenes: SimpleRef[];
  fechaHoy: string;
  numeroSugerido: string;
}) {
  const router = useRouter();
  const almacenDefecto =
    almacenes.find((a) => a.id === "principal")?.id ?? almacenes[0]?.id ?? "principal";

  // Encabezado
  const [numero, setNumero] = useState(numeroSugerido);
  const [fechaTexto, setFechaTexto] = useState(fechaHoy);
  const [fechaEntregaTexto, setFechaEntregaTexto] = useState("");
  const [condicionPago, setCondicionPago] = useState<"contado" | "credito">("contado");
  const [proveedorNombre, setProveedorNombre] = useState("");
  const [proveedorRif, setProveedorRif] = useState("");
  const [almacenId, setAlmacenId] = useState(almacenDefecto);
  const [descripcion, setDescripcion] = useState("");

  // Detalle
  const [renglones, setRenglones] = useState<Renglon[]>([]);
  const [codigoRapido, setCodigoRapido] = useState("");
  const [errorCodigo, setErrorCodigo] = useState("");

  // Ventana buscadora de artículos
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const [qBuscador, setQBuscador] = useState("");
  const [modoBuscador, setModoBuscador] = useState<ModoBusqueda>("todos");
  const [catBuscador, setCatBuscador] = useState("");

  // Totales globales
  const [descuentoPctTexto, setDescuentoPctTexto] = useState("");
  const [recargoMontoTexto, setRecargoMontoTexto] = useState("");

  // Estado envío
  const [guardando, setGuardando] = useState<"procesar" | "pendiente" | null>(null);
  const [errorGeneral, setErrorGeneral] = useState("");

  const descGlobalNum = Math.min(100, Math.max(0, leerNumero(descuentoPctTexto) ?? 0));
  const descGlobalPct = Math.round(descGlobalNum * 100);
  const recargoNum = Math.max(0, leerNumero(recargoMontoTexto) ?? 0);
  const recargoMonto = aDinero(recargoNum);

  const resumenTotales = useMemo(() => {
    let subtotal = 0;
    let ivaMonto = 0;
    for (const r of renglones) {
      const c = calcularRenglon(r, descGlobalPct);
      subtotal += c.neto;
      ivaMonto += c.ivaMonto;
    }
    const descuentoMonto = Math.round((subtotal * descGlobalPct) / 10000);
    const total = subtotal - descuentoMonto + recargoMonto + ivaMonto;
    return { subtotal, descuentoMonto, recargoMonto, ivaMonto, total };
  }, [renglones, descGlobalPct, recargoMonto]);

  const productosBuscador = useMemo(() => {
    const q = qBuscador.trim().toLowerCase();
    return productos.filter((p) => {
      if (catBuscador && p.categoriaId !== catBuscador) return false;
      if (!q) return true;
      if (modoBuscador === "nombre") return p.nombre.toLowerCase().includes(q);
      if (modoBuscador === "codigo") return p.codigo.toLowerCase().includes(q);
      if (modoBuscador === "categoria") {
        return (p.categoriaNombre ?? "").toLowerCase().includes(q);
      }
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.codigo.toLowerCase().includes(q) ||
        (p.categoriaNombre ?? "").toLowerCase().includes(q)
      );
    });
  }, [productos, qBuscador, modoBuscador, catBuscador]);

  function agregarProducto(p: ProductoCatalogoCompra) {
    const tieneEmpaque = Boolean(p.empaqueFactor && p.empaqueFactor > 0);
    const costoInicial = p.costoPromedio > 0 ? numATexto(deDinero(p.costoPromedio)) : "";

    setRenglones((prev) => [
      ...prev,
      {
        uid: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        producto: p,
        almacenId,
        cantidadTexto: "1",
        enEmpaques: false,
        costoTexto: costoInicial,
        costoEsPorEmpaque: tieneEmpaque,
        descuentoPctTexto: "",
        ivaPct: 1600,
      },
    ]);
    setErrorGeneral("");
  }

  function buscarPorCodigoExacto() {
    const q = codigoRapido.trim().toUpperCase();
    setErrorCodigo("");
    if (!q) return;
    const match = productos.find((p) => p.codigo.toUpperCase() === q);
    if (!match) {
      setErrorCodigo(`No existe un producto activo con código "${q}".`);
      return;
    }
    agregarProducto(match);
    setCodigoRapido("");
  }

  function actualizarRenglon(uid: string, patch: Partial<Renglon>) {
    setRenglones((prev) =>
      prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r))
    );
  }

  function cambiarAlmacenCabecera(nuevoAlmId: string) {
    const anterior = almacenId;
    setAlmacenId(nuevoAlmId);
    // Actualiza renglones que aún tenían el almacén anterior por defecto
    setRenglones((prev) =>
      prev.map((r) => (r.almacenId === anterior ? { ...r, almacenId: nuevoAlmId } : r))
    );
  }

  function quitarRenglon(uid: string) {
    setRenglones((prev) => prev.filter((r) => r.uid !== uid));
  }

  async function guardar(procesar: boolean) {
    setErrorGeneral("");
    if (renglones.length === 0) {
      setErrorGeneral("Agrega al menos un producto en el detalle.");
      return;
    }

    setGuardando(procesar ? "procesar" : "pendiente");
    const res = await crearCompraAction({
      numero,
      fechaTexto,
      fechaEntregaTexto: fechaEntregaTexto || null,
      condicionPago,
      proveedorNombre,
      proveedorRif: proveedorRif || null,
      almacenId,
      descripcion: descripcion || null,
      descuentoPctTexto: descuentoPctTexto || null,
      recargoMontoTexto: recargoMontoTexto || null,
      procesar,
      items: renglones.map((r) => ({
        productoId: r.producto.id,
        almacenId: r.almacenId,
        cantidadTexto: r.cantidadTexto,
        enEmpaques: r.enEmpaques,
        costoTexto: r.costoTexto || "0",
        costoEsPorEmpaque: r.enEmpaques && r.costoEsPorEmpaque,
        descuentoPctTexto: r.descuentoPctTexto || null,
        ivaPct: r.ivaPct,
      })),
    });

    if (!res.ok) {
      setGuardando(null);
      setErrorGeneral(res.mensaje);
      return;
    }

    router.push("/compras");
    router.refresh();
  }

  return (
    <div className="pb-10">
      {/* Encabezado de navegación */}
      <div className="mb-3 flex items-center justify-between">
        <Link
          href="/compras"
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink"
        >
          <ArrowLeft size={16} />
          Volver a compras
        </Link>
        <span className="text-[12px] text-ash">Factura de compra</span>
      </div>

      {/* 1. ENCABEZADO */}
      <section className="rounded-[10px] border border-line bg-card p-4 shadow-card">
        <h2 className="font-display text-lg tracking-[-0.015em] text-ink">
          1. Encabezado
        </h2>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="compra-numero" className={etiqueta}>
              Nº Factura / Doc.
            </label>
            <input
              id="compra-numero"
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              placeholder="FAC-0001"
              className={`${campo} uppercase`}
            />
          </div>

          <div>
            <span className={etiqueta}>Condición de pago</span>
            <div className="grid h-11 grid-cols-2 rounded-md border border-line-strong bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => setCondicionPago("contado")}
                className={`rounded text-[13px] font-medium ${
                  condicionPago === "contado"
                    ? "bg-soot text-white"
                    : "text-warm"
                }`}
              >
                Contado
              </button>
              <button
                type="button"
                onClick={() => setCondicionPago("credito")}
                className={`rounded text-[13px] font-medium ${
                  condicionPago === "credito"
                    ? "bg-soot text-white"
                    : "text-warm"
                }`}
              >
                Crédito
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="compra-fecha" className={etiqueta}>
              Fecha de factura
            </label>
            <input
              id="compra-fecha"
              type="date"
              value={fechaTexto}
              onChange={(e) => setFechaTexto(e.target.value)}
              className={campo}
            />
          </div>
          <div>
            <label htmlFor="compra-entrega" className={etiqueta}>
              Entrega <span className="font-normal text-ash">opcional</span>
            </label>
            <input
              id="compra-entrega"
              type="date"
              value={fechaEntregaTexto}
              onChange={(e) => setFechaEntregaTexto(e.target.value)}
              className={campo}
            />
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="compra-proveedor" className={etiqueta}>
            Proveedor
          </label>
          <input
            id="compra-proveedor"
            value={proveedorNombre}
            onChange={(e) => setProveedorNombre(e.target.value)}
            placeholder="Nombre o razón social del proveedor"
            className={campo}
          />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="compra-rif" className={etiqueta}>
              RIF / ID <span className="font-normal text-ash">opcional</span>
            </label>
            <input
              id="compra-rif"
              value={proveedorRif}
              onChange={(e) => setProveedorRif(e.target.value)}
              placeholder="J-12345678-9"
              className={`${campo} uppercase`}
            />
          </div>

          <div>
            <label htmlFor="compra-almacen" className={etiqueta}>
              Almacén destino
            </label>
            <select
              id="compra-almacen"
              value={almacenId}
              onChange={(e) => cambiarAlmacenCabecera(e.target.value)}
              className={campo}
            >
              {almacenes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-3">
          <label htmlFor="compra-desc" className={etiqueta}>
            Descripción / Observaciones{" "}
            <span className="font-normal text-ash">opcional</span>
          </label>
          <input
            id="compra-desc"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="ej. Reposición semanal de víveres"
            className={campo}
          />
        </div>
      </section>

      {/* 2. DETALLE DE ARTÍCULOS */}
      <section className="mt-3 rounded-[10px] border border-line bg-card p-4 shadow-card">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg tracking-[-0.015em] text-ink">
            2. Detalle de artículos
          </h2>
          <span className="rounded-full border border-line bg-canvas px-2.5 text-[11.5px] text-ink">
            {renglones.length} {renglones.length === 1 ? "renglón" : "renglones"}
          </span>
        </div>

        {/* Entrada rápida por código exacto + botón ventana buscadora */}
        <div className="mt-3 flex gap-2">
          <div className="flex h-11 flex-1 items-center gap-2 rounded-md border border-line-strong bg-canvas px-3 focus-within:bg-card focus-within:ring-2 focus-within:ring-cyan">
            <Barcode size={17} className="shrink-0 text-ash" />
            <input
              value={codigoRapido}
              onChange={(e) => {
                setCodigoRapido(e.target.value);
                if (errorCodigo) setErrorCodigo("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  buscarPorCodigoExacto();
                }
              }}
              placeholder="Código exacto + Enter"
              className="h-full w-full bg-transparent text-[14px] uppercase text-ink outline-none placeholder:normal-case placeholder:text-warm"
            />
          </div>
          <button
            type="button"
            onClick={buscarPorCodigoExacto}
            aria-label="Agregar por código"
            className="grid size-11 shrink-0 place-items-center rounded-md border border-line-strong bg-card text-ink"
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            onClick={() => {
              setQBuscador("");
              setBuscadorAbierto(true);
            }}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-md border border-cyan-edge bg-wash/50 px-3 text-[13px] font-medium text-cyan-edge"
          >
            <Search size={16} />
            Buscar
          </button>
        </div>

        {errorCodigo && (
          <p className="mt-1.5 text-[12px] text-ink">
            {errorCodigo}{" "}
            <button
              type="button"
              onClick={() => {
                setQBuscador(codigoRapido);
                setModoBuscador("codigo");
                setBuscadorAbierto(true);
              }}
              className="font-medium text-cyan-edge underline"
            >
              Abrir buscador
            </button>
          </p>
        )}

        {/* Lista de renglones */}
        {renglones.length === 0 ? (
          <div className="mt-3 rounded-[10px] border border-dashed border-line-strong bg-canvas px-4 py-6 text-center">
            <Package size={22} className="mx-auto text-ash" />
            <p className="mt-2 text-[13px] text-ink">Sin artículos todavía</p>
            <p className="mt-0.5 text-[12px] text-warm">
              Escribe un código exacto arriba o toca <b>Buscar</b> para elegir del catálogo.
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {renglones.map((r, idx) => {
              const calc = calcularRenglon(r, descGlobalPct);
              const p = r.producto;
              const tieneEmpaque = Boolean(p.empaqueFactor && p.empaqueFactor > 0);
              const unidadCorta = p.medida === "peso" ? "kg" : "und";
              const nombreEmpaque = p.empaqueNombre || "Bulto";

              return (
                <div
                  key={r.uid}
                  className="rounded-[10px] border border-line bg-canvas p-3"
                >
                  {/* Cabecera del renglón */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-medium leading-snug text-ink">
                        <span className="text-ash">#{idx + 1}</span> {p.nombre}
                      </p>
                      <p className="text-[11.5px] text-ash">
                        {p.codigo}
                        {p.categoriaNombre ? ` · ${p.categoriaNombre}` : ""}
                        {" · Stock: "}
                        {formatoCantidad(p.stockTotal, p.medida)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => quitarRenglon(r.uid)}
                      aria-label={`Quitar ${p.nombre}`}
                      className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-card text-warm hover:text-ink"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* Toggle Und/Kg <-> Bultos si el producto tiene factor */}
                  {tieneEmpaque && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-md border border-line bg-card px-2.5 py-1.5">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            actualizarRenglon(r.uid, {
                              enEmpaques: false,
                              costoEsPorEmpaque: false,
                            })
                          }
                          className={`h-7 rounded-full px-2.5 text-[12px] font-medium ${
                            !r.enEmpaques
                              ? "bg-soot text-white"
                              : "text-warm"
                          }`}
                        >
                          {p.medida === "peso" ? "Kilos (kg)" : "Unidades (und)"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            actualizarRenglon(r.uid, {
                              enEmpaques: true,
                              costoEsPorEmpaque: true,
                            })
                          }
                          className={`h-7 rounded-full px-2.5 text-[12px] font-medium ${
                            r.enEmpaques
                              ? "bg-cyan text-white"
                              : "text-warm"
                          }`}
                        >
                          {nombreEmpaque}s
                        </button>
                      </div>
                      <span className="text-[11.5px] text-ash">
                        ×{deMilesimas(p.empaqueFactor!)} {unidadCorta}
                      </span>
                    </div>
                  )}

                  {/* Cantidad y Costo */}
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11.5px] font-medium text-ink">
                        Cantidad ({r.enEmpaques ? `${nombreEmpaque}s` : unidadCorta})
                      </label>
                      <input
                        inputMode="decimal"
                        value={r.cantidadTexto}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, { cantidadTexto: e.target.value })
                        }
                        placeholder="1"
                        className={campoCompacto}
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="text-[11.5px] font-medium text-ink">
                          Costo $ (
                          {r.enEmpaques && r.costoEsPorEmpaque
                            ? nombreEmpaque.toLowerCase()
                            : unidadCorta}
                          )
                        </label>
                        {r.enEmpaques && (
                          <button
                            type="button"
                            onClick={() =>
                              actualizarRenglon(r.uid, {
                                costoEsPorEmpaque: !r.costoEsPorEmpaque,
                              })
                            }
                            className="text-[11px] font-medium text-cyan-edge"
                          >
                            /{r.costoEsPorEmpaque ? unidadCorta : nombreEmpaque.toLowerCase()}
                          </button>
                        )}
                      </div>
                      <input
                        inputMode="decimal"
                        value={r.costoTexto}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, { costoTexto: e.target.value })
                        }
                        placeholder="0,00"
                        className={campoCompacto}
                      />
                    </div>
                  </div>

                  {/* Equivalencia en vivo si está en bultos */}
                  {r.enEmpaques && calc.cantidadBase > 0 && (
                    <p className="mt-1.5 rounded bg-wash/45 px-2.5 py-1 text-[11.5px] text-ink">
                      Ingresa{" "}
                      <b>{formatoCantidad(calc.cantidadBase, p.medida)}</b>
                      {calc.costoUnitario > 0 && (
                        <>
                          {" · Costo base: "}
                          <b>
                            {formatoDinero(calc.costoUnitario)}/{unidadCorta}
                          </b>
                        </>
                      )}
                    </p>
                  )}

                  {/* Desc %, IVA y Almacén del renglón */}
                  <div className="mt-2.5 grid grid-cols-12 gap-2">
                    <div className="col-span-3">
                      <label className="mb-1 block text-[11px] text-warm">% Desc.</label>
                      <input
                        inputMode="decimal"
                        value={r.descuentoPctTexto}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, {
                            descuentoPctTexto: e.target.value,
                          })
                        }
                        placeholder="0"
                        className={campoCompacto}
                      />
                    </div>

                    <div className="col-span-4">
                      <span className="mb-1 block text-[11px] text-warm">I.V.A.</span>
                      <div className="grid h-10 grid-cols-2 rounded-md border border-line-strong bg-card p-0.5">
                        <button
                          type="button"
                          onClick={() => actualizarRenglon(r.uid, { ivaPct: 0 })}
                          className={`rounded text-[12px] font-medium ${
                            r.ivaPct === 0 ? "bg-soot text-white" : "text-warm"
                          }`}
                        >
                          0%
                        </button>
                        <button
                          type="button"
                          onClick={() => actualizarRenglon(r.uid, { ivaPct: 1600 })}
                          className={`rounded text-[12px] font-medium ${
                            r.ivaPct === 1600 ? "bg-soot text-white" : "text-warm"
                          }`}
                        >
                          16%
                        </button>
                      </div>
                    </div>

                    <div className="col-span-5">
                      <label className="mb-1 block text-[11px] text-warm">Almacén</label>
                      <select
                        value={r.almacenId}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, { almacenId: e.target.value })
                        }
                        className={campoCompacto}
                      >
                        {almacenes.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Subtotal del renglón */}
                  <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-[12.5px]">
                    <span className="text-warm">
                      {calc.ivaMonto > 0
                        ? `IVA renglón: ${formatoDinero(calc.ivaMonto)}`
                        : "Exento de IVA"}
                    </span>
                    <span className="font-medium text-ink">
                      Neto: {formatoDinero(calc.neto)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. TOTALES */}
      <section className="mt-3 rounded-[10px] border border-line bg-card p-4 shadow-card">
        <h2 className="font-display text-lg tracking-[-0.015em] text-ink">
          3. Totales
        </h2>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="compra-desc-global" className={etiqueta}>
              Desc. global (%)
            </label>
            <input
              id="compra-desc-global"
              inputMode="decimal"
              value={descuentoPctTexto}
              onChange={(e) => setDescuentoPctTexto(e.target.value)}
              placeholder="0"
              className={campo}
            />
          </div>
          <div>
            <label htmlFor="compra-recargo" className={etiqueta}>
              Recargo / Flete ($)
            </label>
            <input
              id="compra-recargo"
              inputMode="decimal"
              value={recargoMontoTexto}
              onChange={(e) => setRecargoMontoTexto(e.target.value)}
              placeholder="0,00"
              className={campo}
            />
          </div>
        </div>

        <dl className="mt-3.5 space-y-1.5 rounded-[10px] border border-line bg-canvas p-3.5 text-[13.5px]">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd className="text-ink">{formatoDinero(resumenTotales.subtotal)}</dd>
          </div>
          {resumenTotales.descuentoMonto > 0 && (
            <div className="flex justify-between">
              <dt>Descuento global ({descGlobalNum}%)</dt>
              <dd className="text-ink">−{formatoDinero(resumenTotales.descuentoMonto)}</dd>
            </div>
          )}
          {resumenTotales.recargoMonto > 0 && (
            <div className="flex justify-between">
              <dt>Recargo / Flete</dt>
              <dd className="text-ink">+{formatoDinero(resumenTotales.recargoMonto)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>I.V.A.</dt>
            <dd className="text-ink">{formatoDinero(resumenTotales.ivaMonto)}</dd>
          </div>
          <div className="flex items-baseline justify-between border-t border-line pt-2.5">
            <dt className="font-medium text-ink">Total a pagar</dt>
            <dd className="font-display text-2xl tracking-[-0.02em] text-ink">
              {formatoDinero(resumenTotales.total)}
            </dd>
          </div>
        </dl>

        {errorGeneral && (
          <p
            role="alert"
            className="mt-3 rounded-md border border-line-strong bg-canvas px-3 py-2.5 text-[13px] text-ink"
          >
            {errorGeneral}
          </p>
        )}

        <div className="mt-4 space-y-2.5">
          <button
            type="button"
            disabled={guardando !== null}
            onClick={() => guardar(true)}
            className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan font-medium text-white disabled:opacity-60"
          >
            <CheckCircle2 size={18} />
            {guardando === "procesar"
              ? "Guardando y procesando…"
              : "Guardar y procesar (entra a inventario)"}
          </button>

          <button
            type="button"
            disabled={guardando !== null}
            onClick={() => guardar(false)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-card text-[13.5px] font-medium text-ink disabled:opacity-60"
          >
            <Clock size={16} />
            {guardando === "pendiente"
              ? "Guardando pendiente…"
              : "Guardar como pendiente (sin procesar)"}
          </button>
        </div>
      </section>

      {/* VENTANA BUSCADORA DE PRODUCTOS */}
      <div
        onClick={() => setBuscadorAbierto(false)}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/25 backdrop-blur-[3px] transition-opacity duration-300 ${
          buscadorAbierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label="Buscar producto"
        inert={!buscadorAbierto}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[86dvh] max-w-md flex-col rounded-t-2xl border-t border-line bg-card transition-transform duration-300 ${
          buscadorAbierto ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="border-b border-line px-4 pb-3 pt-2">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong" />
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[20px] tracking-[-0.02em] text-ink">
              Buscar <span className="rounded bg-wash px-1.5 text-cyan-edge">artículo</span>
            </h2>
            <button
              type="button"
              onClick={() => setBuscadorAbierto(false)}
              aria-label="Cerrar buscador"
              className="grid size-9 place-items-center rounded-full border border-line text-ink"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>

          {/* Input de búsqueda */}
          <div className="mt-2.5 flex h-11 items-center gap-2 rounded-md border border-line-strong bg-canvas px-3 focus-within:bg-card focus-within:ring-2 focus-within:ring-cyan">
            <Search size={17} className="text-ash" />
            <input
              value={qBuscador}
              onChange={(e) => setQBuscador(e.target.value)}
              placeholder={
                modoBuscador === "codigo"
                  ? "Buscar por código…"
                  : modoBuscador === "nombre"
                    ? "Buscar por nombre…"
                    : modoBuscador === "categoria"
                      ? "Buscar por categoría…"
                      : "Buscar por nombre, código o categoría…"
              }
              className="h-full flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-warm"
            />
            {qBuscador && (
              <button
                type="button"
                onClick={() => setQBuscador("")}
                className="text-ash"
                aria-label="Limpiar"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Chips de modo de búsqueda */}
          <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { clave: "todos", nombre: "Todos" },
                { clave: "nombre", nombre: "Nombre" },
                { clave: "codigo", nombre: "Código" },
                { clave: "categoria", nombre: "Categoría" },
              ] as const
            ).map((m) => (
              <button
                key={m.clave}
                type="button"
                onClick={() => setModoBuscador(m.clave)}
                className={`h-7 shrink-0 rounded-full border px-3 text-[12px] ${
                  modoBuscador === m.clave
                    ? "border-soot bg-soot text-white"
                    : "border-line bg-card text-ink"
                }`}
              >
                {m.nombre}
              </button>
            ))}
          </div>

          {/* Filtro por categoría */}
          {categorias.length > 0 && (
            <select
              value={catBuscador}
              onChange={(e) => setCatBuscador(e.target.value)}
              aria-label="Filtrar por categoría"
              className="mt-2 h-9 w-full rounded-md border border-line bg-canvas px-2.5 text-[13px] text-ink outline-none"
            >
              <option value="">Todas las categorías</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Resultados */}
        <ul className="flex-1 overflow-y-auto px-4 py-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {productosBuscador.map((p) => (
            <li key={p.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  agregarProducto(p);
                  setBuscadorAbierto(false);
                }}
                className="flex w-full items-center justify-between gap-2 py-3 text-left"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{p.nombre}</p>
                  <p className="truncate text-[12px] text-warm">
                    <span className="font-medium text-ink">{p.codigo}</span>
                    {p.categoriaNombre ? ` · ${p.categoriaNombre}` : ""}
                    {p.empaqueFactor
                      ? ` · ${p.empaqueNombre || "Bulto"} ×${deMilesimas(p.empaqueFactor)}`
                      : ""}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[12.5px] font-medium text-ink">
                    {formatoCantidad(p.stockTotal, p.medida)}
                  </p>
                  {p.costoPromedio > 0 && (
                    <p className="text-[11.5px] text-ash">
                      Costo {formatoDinero(p.costoPromedio)}
                    </p>
                  )}
                </div>
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-cyan-edge/40 bg-wash/50 text-cyan-edge">
                  <Plus size={16} />
                </span>
              </button>
            </li>
          ))}

          {productosBuscador.length === 0 && (
            <li className="py-10 text-center text-[13px] text-warm">
              No se encontraron productos activos con ese criterio.
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
