"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Pencil,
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
import {
  ESTADO_PAGO_LABEL,
  MONEDAS_LABEL,
  bsAUsd,
  calcularMontoBs,
  dmyAIso,
  formatoBs,
  formatoMoneda,
  formatoTasa,
  isoADmy,
  type EstadoPago,
  type MonedaPago,
} from "@/lib/compras/formato";
import { descargarCsvCompra } from "@/lib/compras/exportar";
import {
  crearCompraAction,
  editarCompraAction,
  obtenerCompraParaFormularioAction,
  type CompraConsultaDetalle,
} from "@/app/(app)/compras/actions";
import { crearProveedorAction } from "@/app/(app)/proveedores/actions";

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
  precioVenta: number;
  stockTotal: number;
};

export type ProveedorCatalogo = {
  id: string;
  codigo: string;
  rif: string | null;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  diasCredito: number;
};

export type CompraNavItem = {
  id: string;
  numero: string;
  estado: "pendiente" | "confirmada" | "anulada";
};

export type CompraInicialEdicion = {
  id: string;
  numero: string;
  numeroFactura: string | null;
  fechaDmy: string;
  fechaRegistroTexto: string;
  condicionPago: "contado" | "credito";
  proveedorId: string | null;
  proveedorCodigo: string | null;
  proveedorRif: string | null;
  proveedorNombre: string;
  almacenId: string;
  descripcion: string | null;
  descuentoPct: number;
  recargoMonto: number;
  tasaCambio: number;
  monedaPago: MonedaPago;
  estadoPago: EstadoPago;
  montoPagado: number;
  observacionFinal: string | null;
  items: {
    productoId: string;
    almacenId: string;
    cantidadIngresada: number;
    enEmpaques: boolean;
    costoUnitario: number;
    descuentoPct: number;
    ivaPct: number;
  }[];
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
  ivaPct: number;
};

type ModoBusqueda = "todos" | "codigo" | "nombre" | "categoria";

const lbl =
  "mb-1 block text-[11px] font-bold uppercase tracking-[0.04em] text-ink";
const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-2.5 text-[15px] text-ink outline-none focus:border-cyan-edge focus:ring-2 focus:ring-cyan/40 disabled:bg-canvas disabled:text-warm lg:h-9 lg:text-[13px]";
const celdaInput =
  "h-8 w-full rounded border border-line-strong bg-card px-2 text-[12.5px] text-ink outline-none focus:border-cyan-edge focus:ring-2 focus:ring-cyan/40";

function numATexto(n: number, dec?: number) {
  if (!n) return "";
  const s = dec !== undefined ? n.toFixed(dec) : String(n);
  return s.replace(".", ",");
}

function textoEmpaque(p: ProductoCatalogoCompra) {
  if (!p.empaqueFactor || p.empaqueFactor <= 0) return null;
  const f = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 }).format(
    deMilesimas(p.empaqueFactor)
  );
  return `${p.empaqueNombre || "Bto"} ×${f}`;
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
  proveedoresIniciales,
  fechaHoyDmy,
  fechaRegistroTexto,
  numeroSugerido,
  edicion,
  comprasNav = [],
  esAdmin = false,
}: {
  productos: ProductoCatalogoCompra[];
  categorias: SimpleRef[];
  almacenes: SimpleRef[];
  proveedoresIniciales: ProveedorCatalogo[];
  fechaHoyDmy: string;
  fechaRegistroTexto: string;
  numeroSugerido: string;
  edicion?: CompraInicialEdicion;
  comprasNav?: CompraNavItem[];
  esAdmin?: boolean;
}) {
  const router = useRouter();
  const esEdicion = Boolean(edicion);
  const almacenDefecto =
    edicion?.almacenId ??
    almacenes.find((a) => a.id === "principal")?.id ??
    almacenes[0]?.id ??
    "principal";

  // Navegación estilo Profit Plus entre correlativos registrados
  const [navIndex, setNavIndex] = useState<number | null>(null);
  const [compraVista, setCompraVista] = useState<CompraConsultaDetalle | null>(null);
  const [cargandoVista, setCargandoVista] = useState(false);

  // En móvil (< lg) wizard de 3 pasos
  const [paso, setPaso] = useState<1 | 2 | 3>(1);

  const [proveedores, setProveedores] = useState<ProveedorCatalogo[]>(proveedoresIniciales);

  // ENCABEZADO
  const [numero] = useState(edicion?.numero ?? numeroSugerido);
  const [numeroFactura, setNumeroFactura] = useState(edicion?.numeroFactura ?? "");
  const [fechaTexto, setFechaTexto] = useState(edicion?.fechaDmy ?? fechaHoyDmy);
  const [condicionPago, setCondicionPago] = useState<"contado" | "credito">(
    edicion?.condicionPago ?? "contado"
  );
  const [almacenId, setAlmacenId] = useState(almacenDefecto);
  const [tasaCambioTexto, setTasaCambioTexto] = useState(
    edicion && edicion.tasaCambio > 0 ? numATexto(deDinero(edicion.tasaCambio)) : ""
  );
  const [descripcion, setDescripcion] = useState(edicion?.descripcion ?? "");

  const provInicial = edicion?.proveedorId
    ? proveedoresIniciales.find((p) => p.id === edicion.proveedorId) ?? null
    : null;
  const [provSel, setProvSel] = useState<ProveedorCatalogo | null>(provInicial);
  const [codigoProvInput, setCodigoProvInput] = useState(
    edicion?.proveedorCodigo ?? provInicial?.codigo ?? ""
  );
  const [errorProv, setErrorProv] = useState("");
  const [modalProvAbierto, setModalProvAbierto] = useState(false);
  const [qProv, setQProv] = useState("");

  // Alta rápida de proveedor dentro del modal
  const [creandoProv, setCreandoProv] = useState(false);
  const [nuevoProvCod, setNuevoProvCod] = useState("");
  const [nuevoProvNom, setNuevoProvNom] = useState("");
  const [nuevoProvRif, setNuevoProvRif] = useState("");
  const [nuevoProvTel, setNuevoProvTel] = useState("");
  const [nuevoProvDir, setNuevoProvDir] = useState("");
  const [guardandoProv, setGuardandoProv] = useState(false);
  const [errorNuevoProv, setErrorNuevoProv] = useState("");

  // RENGLONES + FILA ACTIVA
  const prodPorId = useMemo(
    () => new Map(productos.map((p) => [p.id, p])),
    [productos]
  );

  const [renglones, setRenglones] = useState<Renglon[]>(() => {
    if (!edicion) return [];
    return edicion.items
      .map((it, idx) => {
        const prod = prodPorId.get(it.productoId);
        if (!prod) return null;
        return {
          uid: `edit-${idx}-${it.productoId}`,
          producto: prod,
          almacenId: it.almacenId,
          cantidadTexto: numATexto(deMilesimas(it.cantidadIngresada)),
          enEmpaques: it.enEmpaques,
          costoTexto: numATexto(deDinero(it.costoUnitario)),
          costoEsPorEmpaque: false,
          descuentoPctTexto: it.descuentoPct > 0 ? numATexto(it.descuentoPct / 100) : "",
          ivaPct: it.ivaPct,
        };
      })
      .filter((x): x is Renglon => x !== null);
  });

  const [capProd, setCapProd] = useState<ProductoCatalogoCompra | null>(null);
  const [capCodigo, setCapCodigo] = useState("");
  const [capCantidad, setCapCantidad] = useState("");
  const [capEnEmpaques, setCapEnEmpaques] = useState(false);
  const [capCosto, setCapCosto] = useState("");
  const [capCostoPorEmpaque, setCapCostoPorEmpaque] = useState(false);
  const [capDescPct, setCapDescPct] = useState("");
  const [capIvaPct, setCapIvaPct] = useState(1600);
  const [capAlmacenId, setCapAlmacenId] = useState(almacenDefecto);
  const [errorCap, setErrorCap] = useState("");

  const fechaNativeRef = useRef<HTMLInputElement>(null);
  const codigoProvRef = useRef<HTMLInputElement>(null);
  const codigoRefDesktop = useRef<HTMLInputElement>(null);
  const cantidadRefDesktop = useRef<HTMLInputElement>(null);
  const costoRefDesktop = useRef<HTMLInputElement>(null);
  const codigoRefMobile = useRef<HTMLInputElement>(null);
  const cantidadRefMobile = useRef<HTMLInputElement>(null);
  const costoRefMobile = useRef<HTMLInputElement>(null);

  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const [qBuscador, setQBuscador] = useState("");
  const [modoBuscador, setModoBuscador] = useState<ModoBusqueda>("todos");
  const [catBuscador, setCatBuscador] = useState("");

  const [descuentoPctTexto, setDescuentoPctTexto] = useState(
    edicion && edicion.descuentoPct > 0 ? numATexto(edicion.descuentoPct / 100) : ""
  );
  const [recargoMontoTexto, setRecargoMontoTexto] = useState(
    edicion && edicion.recargoMonto > 0 ? numATexto(deDinero(edicion.recargoMonto)) : ""
  );

  // PAGO Y CIERRE
  const [monedaPago, setMonedaPago] = useState<MonedaPago>(
    edicion?.monedaPago ?? "USD"
  );
  const [estadoPago, setEstadoPago] = useState<EstadoPago>(
    edicion?.estadoPago ?? "pagado"
  );
  const [montoPagadoTexto, setMontoPagadoTexto] = useState(
    edicion && edicion.montoPagado > 0 ? numATexto(deDinero(edicion.montoPagado), 2) : ""
  );
  const [equivalenteUsdTexto, setEquivalenteUsdTexto] = useState("");
  const [observacionFinal, setObservacionFinal] = useState(
    edicion?.observacionFinal ?? ""
  );
  const [confirmandoBorrar, setConfirmandoBorrar] = useState(false);

  const [guardando, setGuardando] = useState<"procesar" | "pendiente" | null>(null);
  const [errorGeneral, setErrorGeneral] = useState("");

  function enfocarElemento(
    desktopRef: React.RefObject<HTMLInputElement | null>,
    mobileRef: React.RefObject<HTMLInputElement | null>,
    seleccionar = false
  ) {
    setTimeout(() => {
      const esDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
      const el = esDesktop ? desktopRef.current : mobileRef.current;
      el?.focus();
      if (seleccionar) el?.select();
    }, 30);
  }

  // Navegación entre correlativos
  async function navegarACompra(idx: number) {
    if (idx < 0 || idx >= comprasNav.length) return;
    const target = comprasNav[idx];
    setCargandoVista(true);
    setErrorGeneral("");
    const res = await obtenerCompraParaFormularioAction(target.id);
    setCargandoVista(false);
    if (!res.ok) {
      setErrorGeneral(res.mensaje);
      return;
    }
    setNavIndex(idx);
    setCompraVista(res.compra);
  }

  function limpiarParaNuevaCompra() {
    if (esEdicion) {
      router.push("/compras/nueva");
      return;
    }
    setNavIndex(null);
    setCompraVista(null);
    setPaso(1);
    setNumeroFactura("");
    setFechaTexto(fechaHoyDmy);
    setCondicionPago("contado");
    setAlmacenId(almacenDefecto);
    setTasaCambioTexto("");
    setDescripcion("");
    setProvSel(null);
    setCodigoProvInput("");
    setErrorProv("");
    setRenglones([]);
    setCapProd(null);
    setCapCodigo("");
    setCapCantidad("");
    setCapEnEmpaques(false);
    setCapCosto("");
    setCapCostoPorEmpaque(false);
    setCapDescPct("");
    setCapIvaPct(1600);
    setCapAlmacenId(almacenDefecto);
    setErrorCap("");
    setDescuentoPctTexto("");
    setRecargoMontoTexto("");
    setMonedaPago("USD");
    setEstadoPago("pagado");
    setMontoPagadoTexto("");
    setEquivalenteUsdTexto("");
    setObservacionFinal("");
    setConfirmandoBorrar(false);
    setErrorGeneral("");
    setTimeout(() => codigoProvRef.current?.focus(), 40);
  }

  function irPrimera() {
    if (comprasNav.length === 0) return;
    navegarACompra(0);
  }
  function irAnterior() {
    if (comprasNav.length === 0) return;
    if (navIndex === null) {
      navegarACompra(comprasNav.length - 1);
    } else if (navIndex > 0) {
      navegarACompra(navIndex - 1);
    }
  }
  function irSiguiente() {
    if (comprasNav.length === 0 || navIndex === null) return;
    if (navIndex < comprasNav.length - 1) {
      navegarACompra(navIndex + 1);
    } else {
      limpiarParaNuevaCompra();
    }
  }
  function irUltima() {
    if (comprasNav.length === 0) return;
    navegarACompra(comprasNav.length - 1);
  }

  // Cálculos en vivo
  const descGlobalNum = Math.min(100, Math.max(0, leerNumero(descuentoPctTexto) ?? 0));
  const descGlobalPct = Math.round(descGlobalNum * 100);
  const recargoNum = Math.max(0, leerNumero(recargoMontoTexto) ?? 0);
  const recargoMonto = aDinero(recargoNum);
  const tasaNum = Math.max(0, leerNumero(tasaCambioTexto) ?? 0);
  const tasaCambio = aDinero(tasaNum);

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
    const montoBs = calcularMontoBs(total, tasaCambio);
    return { subtotal, descuentoMonto, recargoMonto, ivaMonto, total, montoBs };
  }, [renglones, descGlobalPct, recargoMonto, tasaCambio]);

  const montoPagadoMostrado = useMemo(() => {
    if (estadoPago === "pendiente") return "0,00";
    if (estadoPago === "pagado") {
      if (monedaPago === "EUR" && montoPagadoTexto.trim()) return montoPagadoTexto;
      const def =
        monedaPago === "VES" && resumenTotales.montoBs > 0
          ? deDinero(resumenTotales.montoBs)
          : deDinero(resumenTotales.total);
      return def > 0 ? numATexto(def, 2) : "";
    }
    return montoPagadoTexto;
  }, [estadoPago, monedaPago, montoPagadoTexto, resumenTotales.total, resumenTotales.montoBs]);

  const resumenPago = useMemo(() => {
    if (estadoPago === "pendiente") {
      return { pagadoUsd: 0, saldoUsd: resumenTotales.total };
    }
    if (estadoPago === "pagado") {
      return { pagadoUsd: resumenTotales.total, saldoUsd: 0 };
    }
    const rawNum = leerNumero(montoPagadoTexto);
    const pagadoInt = aDinero(Math.max(0, rawNum ?? 0));
    let pagadoUsd = pagadoInt;
    if (monedaPago === "VES") {
      pagadoUsd = tasaCambio > 0 ? bsAUsd(pagadoInt, tasaCambio) : 0;
    } else if (monedaPago === "EUR" && equivalenteUsdTexto.trim()) {
      const eqNum = leerNumero(equivalenteUsdTexto);
      pagadoUsd = eqNum != null && eqNum >= 0 ? aDinero(eqNum) : pagadoInt;
    }
    const saldoUsd = Math.max(0, resumenTotales.total - pagadoUsd);
    return { pagadoUsd, saldoUsd };
  }, [
    estadoPago,
    montoPagadoTexto,
    equivalenteUsdTexto,
    monedaPago,
    tasaCambio,
    resumenTotales.total,
  ]);

  const previewCaptura = useMemo(() => {
    if (!capProd) return null;
    const calc = calcularRenglon(
      {
        uid: "preview",
        producto: capProd,
        almacenId: capAlmacenId,
        cantidadTexto: capCantidad,
        enEmpaques: capEnEmpaques,
        costoTexto: capCosto,
        costoEsPorEmpaque: capCostoPorEmpaque,
        descuentoPctTexto: capDescPct,
        ivaPct: capIvaPct,
      },
      descGlobalPct
    );
    return calc;
  }, [
    capProd,
    capAlmacenId,
    capCantidad,
    capEnEmpaques,
    capCosto,
    capCostoPorEmpaque,
    capDescPct,
    capIvaPct,
    descGlobalPct,
  ]);

  const productosBuscador = useMemo(() => {
    const q = qBuscador.trim().toLowerCase();
    return productos.filter((p) => {
      if (catBuscador && p.categoriaId !== catBuscador) return false;
      if (!q) return true;
      if (modoBuscador === "codigo") return p.codigo.toLowerCase().includes(q);
      if (modoBuscador === "nombre") return p.nombre.toLowerCase().includes(q);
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

  const proveedoresFiltrados = useMemo(() => {
    const q = qProv.trim().toLowerCase();
    if (!q) return proveedores;
    return proveedores.filter(
      (p) =>
        p.codigo.toLowerCase().includes(q) ||
        p.nombre.toLowerCase().includes(q) ||
        (p.rif ?? "").toLowerCase().includes(q)
    );
  }, [proveedores, qProv]);

  function abrirCalendario() {
    const el = fechaNativeRef.current;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
      } catch {
        el.click();
      }
    } else {
      el.click();
    }
  }

  function aplicarProveedorPorCodigo(codRaw: string) {
    const q = codRaw.trim().toUpperCase();
    setErrorProv("");
    if (!q) {
      setProvSel(null);
      return;
    }
    const match = proveedores.find((p) => p.codigo.toUpperCase() === q);
    if (!match) {
      setProvSel(null);
      setErrorProv(`Código "${q}" no registrado.`);
      return;
    }
    seleccionarProveedor(match);
  }

  function seleccionarProveedor(p: ProveedorCatalogo) {
    setProvSel(p);
    setCodigoProvInput(p.codigo);
    setErrorProv("");
    if (p.diasCredito > 0) setCondicionPago("credito");
  }

  async function guardarProveedorRapido(e: React.FormEvent) {
    e.preventDefault();
    setErrorNuevoProv("");
    setGuardandoProv(true);
    const res = await crearProveedorAction({
      codigo: nuevoProvCod,
      nombre: nuevoProvNom,
      rif: nuevoProvRif || null,
      telefono: nuevoProvTel || null,
      direccion: nuevoProvDir || null,
      diasCredito: 0,
      correo: null,
      notas: null,
    });
    setGuardandoProv(false);
    if (!res.ok || !res.proveedor) {
      setErrorNuevoProv(res.mensaje);
      return;
    }
    const nuevo: ProveedorCatalogo = {
      id: res.proveedor.id,
      codigo: res.proveedor.codigo,
      rif: res.proveedor.rif,
      nombre: res.proveedor.nombre,
      telefono: res.proveedor.telefono,
      direccion: res.proveedor.direccion,
      diasCredito: res.proveedor.diasCredito,
    };
    setProveedores((prev) =>
      [...prev, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre))
    );
    seleccionarProveedor(nuevo);
    setCreandoProv(false);
    setModalProvAbierto(false);
    setNuevoProvCod("");
    setNuevoProvNom("");
    setNuevoProvRif("");
    setNuevoProvTel("");
    setNuevoProvDir("");
  }

  function irAPaso2() {
    setErrorGeneral("");
    if (!provSel && !edicion?.proveedorNombre) {
      setErrorGeneral("Selecciona un proveedor registrado.");
      return;
    }
    if (!fechaTexto.trim()) {
      setErrorGeneral("Indica la fecha de la factura.");
      return;
    }
    setCapAlmacenId(almacenId);
    setPaso(2);
    enfocarElemento(codigoRefDesktop, codigoRefMobile);
  }

  function cargarProductoEnCaptura(p: ProductoCatalogoCompra) {
    setCapProd(p);
    setCapCodigo(p.codigo);
    setCapCantidad("1");
    setCapEnEmpaques(false);
    setCapCostoPorEmpaque(false);
    setCapCosto(p.costoPromedio > 0 ? numATexto(deDinero(p.costoPromedio)) : "");
    setCapDescPct("");
    setCapIvaPct(1600);
    setCapAlmacenId(almacenId);
    setErrorCap("");
    enfocarElemento(cantidadRefDesktop, cantidadRefMobile, true);
  }

  function manejarEnterCodigo() {
    const q = capCodigo.trim().toUpperCase();
    setErrorCap("");
    if (!q) {
      setBuscadorAbierto(true);
      return;
    }
    const match = productos.find((p) => p.codigo.toUpperCase() === q);
    if (!match) {
      setErrorCap(`Código "${q}" no encontrado.`);
      return;
    }
    cargarProductoEnCaptura(match);
  }

  function agregarRenglonDesdeCaptura() {
    setErrorCap("");
    if (!capProd) {
      if (capCodigo.trim()) {
        manejarEnterCodigo();
        return;
      }
      setErrorCap("Ingresa un código o busca el producto.");
      enfocarElemento(codigoRefDesktop, codigoRefMobile);
      return;
    }
    const cantNum = leerNumero(capCantidad);
    if (cantNum == null || cantNum <= 0) {
      setErrorCap("Cantidad inválida.");
      enfocarElemento(cantidadRefDesktop, cantidadRefMobile, true);
      return;
    }
    const costoNum = capCosto.trim() ? leerNumero(capCosto) : 0;
    if (costoNum == null || costoNum < 0) {
      setErrorCap("Costo inválido.");
      enfocarElemento(costoRefDesktop, costoRefMobile, true);
      return;
    }

    setRenglones((prev) => [
      ...prev,
      {
        uid: `${capProd.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        producto: capProd,
        almacenId: capAlmacenId,
        cantidadTexto: capCantidad.trim(),
        enEmpaques: capEnEmpaques,
        costoTexto: capCosto.trim() || "0",
        costoEsPorEmpaque: capEnEmpaques && capCostoPorEmpaque,
        descuentoPctTexto: capDescPct.trim(),
        ivaPct: capIvaPct,
      },
    ]);

    setCapProd(null);
    setCapCodigo("");
    setCapCantidad("");
    setCapEnEmpaques(false);
    setCapCosto("");
    setCapCostoPorEmpaque(false);
    setCapDescPct("");
    setErrorGeneral("");
    enfocarElemento(codigoRefDesktop, codigoRefMobile);
  }

  function actualizarRenglon(uid: string, patch: Partial<Renglon>) {
    setRenglones((prev) =>
      prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r))
    );
  }

  function quitarRenglon(uid: string) {
    setRenglones((prev) => prev.filter((r) => r.uid !== uid));
  }

  function irAPaso3() {
    setErrorGeneral("");
    if (renglones.length === 0) {
      setErrorGeneral("Agrega al menos un producto.");
      return;
    }
    if (!esEdicion && estadoPago === "pagado" && !montoPagadoTexto.trim()) {
      const def =
        monedaPago === "VES" && resumenTotales.montoBs > 0
          ? deDinero(resumenTotales.montoBs)
          : deDinero(resumenTotales.total);
      setMontoPagadoTexto(numATexto(def, 2));
    }
    setPaso(3);
  }

  function cambiarMoneda(nueva: MonedaPago) {
    setMonedaPago(nueva);
    if (estadoPago === "pagado") {
      const def =
        nueva === "VES" && resumenTotales.montoBs > 0
          ? deDinero(resumenTotales.montoBs)
          : deDinero(resumenTotales.total);
      setMontoPagadoTexto(numATexto(def, 2));
    }
  }

  function cambiarEstadoPago(nuevo: EstadoPago) {
    setEstadoPago(nuevo);
    if (nuevo === "pendiente") {
      setMontoPagadoTexto("0,00");
    } else if (nuevo === "pagado") {
      const def =
        monedaPago === "VES" && resumenTotales.montoBs > 0
          ? deDinero(resumenTotales.montoBs)
          : deDinero(resumenTotales.total);
      setMontoPagadoTexto(numATexto(def, 2));
    } else if (nuevo === "abonado") {
      if (!montoPagadoTexto.trim() || montoPagadoTexto === "0,00") {
        setMontoPagadoTexto("");
      }
    }
  }

  async function guardar(procesar: boolean) {
    setErrorGeneral("");
    const provNombreFinal = provSel?.nombre ?? edicion?.proveedorNombre ?? "";
    if (!provSel && !esEdicion) {
      setErrorGeneral("Selecciona un proveedor registrado.");
      codigoProvRef.current?.focus();
      return;
    }
    if (!provNombreFinal) {
      setErrorGeneral("Selecciona un proveedor registrado.");
      return;
    }
    if (renglones.length === 0) {
      setErrorGeneral("Agrega al menos un producto.");
      enfocarElemento(codigoRefDesktop, codigoRefMobile);
      return;
    }

    setGuardando(procesar ? "procesar" : "pendiente");
    const payload = {
      numero,
      numeroFactura: numeroFactura.trim() || null,
      fechaTexto,
      fechaEntregaTexto: null,
      condicionPago,
      proveedorId: provSel?.id ?? edicion?.proveedorId ?? null,
      proveedorCodigo: provSel?.codigo ?? edicion?.proveedorCodigo ?? null,
      proveedorRif: provSel?.rif ?? edicion?.proveedorRif ?? null,
      proveedorNombre: provNombreFinal,
      almacenId,
      descripcion: descripcion.trim() || null,
      descuentoPctTexto: descuentoPctTexto.trim() || null,
      recargoMontoTexto: recargoMontoTexto.trim() || null,
      tasaCambioTexto: tasaCambioTexto.trim() || null,
      monedaPago,
      estadoPago,
      montoPagadoTexto:
        estadoPago === "pendiente"
          ? "0"
          : estadoPago === "pagado"
            ? montoPagadoMostrado || null
            : montoPagadoTexto.trim() || null,
      equivalenteUsdTexto:
        monedaPago === "EUR" && estadoPago === "abonado" && equivalenteUsdTexto.trim()
          ? equivalenteUsdTexto.trim()
          : null,
      observacionFinal: observacionFinal.trim() || null,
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
    };

    const res = edicion
      ? await editarCompraAction(edicion.id, payload)
      : await crearCompraAction(payload);

    if (!res.ok) {
      setGuardando(null);
      setErrorGeneral(res.mensaje);
      return;
    }

    router.push("/compras");
    router.refresh();
  }

  const soloLectura = compraVista !== null;
  const hayNavegacion = !esEdicion && comprasNav.length > 0;

  /* ───────────────────── BARRA SUPERIOR ESTILO PROFIT PLUS ───────────────────── */
  const barraNavegacion = (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line-strong bg-card px-3 py-2 shadow-card">
      <div className="flex flex-wrap items-center gap-1.5">
        <Link
          href="/compras"
          className="inline-flex h-8 items-center gap-1 rounded-md border border-line-strong bg-canvas px-2.5 text-[12px] font-semibold text-ink hover:bg-card"
        >
          <ArrowLeft size={14} />
          Compras
        </Link>

        {hayNavegacion && (
          <div className="ml-1 flex items-center gap-0.5 rounded-md border border-line-strong bg-canvas p-0.5">
            <button
              type="button"
              onClick={irPrimera}
              disabled={cargandoVista || navIndex === 0}
              title="Primera compra"
              className="flex h-7 w-7 items-center justify-center rounded text-ink hover:bg-card disabled:opacity-35"
            >
              <ChevronsLeft size={15} />
            </button>
            <button
              type="button"
              onClick={irAnterior}
              disabled={cargandoVista || navIndex === 0}
              title="Compra anterior"
              className="flex h-7 w-7 items-center justify-center rounded text-ink hover:bg-card disabled:opacity-35"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="px-2 font-mono text-[12px] font-bold text-ink">
              {cargandoVista
                ? "…"
                : compraVista
                  ? `${compraVista.numero} (${(navIndex ?? 0) + 1}/${comprasNav.length})`
                  : `${numero} · Nuevo`}
            </span>
            <button
              type="button"
              onClick={irSiguiente}
              disabled={cargandoVista || navIndex === null}
              title="Compra siguiente"
              className="flex h-7 w-7 items-center justify-center rounded text-ink hover:bg-card disabled:opacity-35"
            >
              <ChevronRight size={15} />
            </button>
            <button
              type="button"
              onClick={irUltima}
              disabled={cargandoVista || navIndex === comprasNav.length - 1}
              title="Última compra registrada"
              className="flex h-7 w-7 items-center justify-center rounded text-ink hover:bg-card disabled:opacity-35"
            >
              <ChevronsRight size={15} />
            </button>
          </div>
        )}

        {esEdicion && (
          <span className="ml-1 rounded-md border border-cyan-edge/40 bg-wash/60 px-2.5 py-1 font-mono text-[12px] font-bold text-ink">
            Editando {numero}
          </span>
        )}

        {compraVista && (
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${
              compraVista.estado === "confirmada"
                ? "border-cyan-edge/40 bg-wash/60 text-cyan-edge"
                : compraVista.estado === "pendiente"
                  ? "border-line-strong bg-canvas text-ink"
                  : "border-line bg-canvas text-warm line-through"
            }`}
          >
            {compraVista.estado}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {compraVista ? (
          <>
            <Link
              href={`/compras/${compraVista.id}/factura`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-card px-2.5 text-[12px] font-semibold text-ink hover:bg-canvas"
            >
              <FileText size={14} />
              Ver Factura
            </Link>
            <button
              type="button"
              onClick={() => descargarCsvCompra(compraVista)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-card px-2.5 text-[12px] font-semibold text-ink hover:bg-canvas"
            >
              <Download size={14} />
              Excel
            </button>
            {esAdmin && compraVista.estado !== "anulada" && (
              <Link
                href={`/compras/${compraVista.id}/editar`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-card px-2.5 text-[12px] font-semibold text-ink hover:bg-canvas"
              >
                <Pencil size={13} />
                Editar
              </Link>
            )}
            <button
              type="button"
              onClick={limpiarParaNuevaCompra}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-cyan-edge bg-cyan px-3 text-[12px] font-semibold text-white"
            >
              <FilePlus2 size={14} />
              Nueva
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={limpiarParaNuevaCompra}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-canvas px-2.5 text-[12px] font-semibold text-ink hover:bg-card"
          >
            <FilePlus2 size={14} />
            Limpiar
          </button>
        )}
      </div>
    </div>
  );

  /* ───────────────────── MODO CONSULTA (FLECHAS PROFIT PLUS) ───────────────────── */
  if (soloLectura && compraVista) {
    return (
      <div className="pb-12">
        {barraNavegacion}

        {/* ENCABEZADO SOLO LECTURA */}
        <section className="rounded-[10px] border border-line-strong bg-card p-3.5 shadow-card">
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-[120px_1fr_130px_145px_115px_1fr_115px]">
            <div>
              <span className={lbl}>Correlativo</span>
              <div className="flex h-9 items-center rounded-md border border-line bg-canvas px-2.5 font-mono text-[13px] font-bold text-ink">
                {compraVista.numero}
              </div>
            </div>
            <div>
              <span className={lbl}>N° Factura</span>
              <div className="flex h-9 items-center rounded-md border border-line bg-canvas px-2.5 font-mono text-[13px] font-semibold text-ink">
                {compraVista.numeroFactura || "—"}
              </div>
            </div>
            <div>
              <span className={lbl}>Fecha</span>
              <div className="flex h-9 items-center rounded-md border border-line bg-canvas px-2.5 text-[13px] text-ink">
                {compraVista.fechaTexto}
              </div>
            </div>
            <div>
              <span className={lbl}>Registro</span>
              <div className="flex h-9 items-center truncate rounded-md border border-line bg-canvas px-2.5 text-[12px] text-warm">
                {compraVista.fechaRegistroTexto}
              </div>
            </div>
            <div>
              <span className={lbl}>Condición</span>
              <div className="flex h-9 items-center rounded-md border border-line bg-canvas px-2.5 text-[13px] text-ink">
                {compraVista.condicionPago === "credito" ? "Crédito" : "Contado"}
              </div>
            </div>
            <div>
              <span className={lbl}>Almacén</span>
              <div className="flex h-9 items-center rounded-md border border-line bg-canvas px-2.5 text-[13px] text-ink">
                {compraVista.almacenNombre}
              </div>
            </div>
            <div>
              <span className={lbl}>Tasa Bs/$</span>
              <div className="flex h-9 items-center rounded-md border border-line bg-canvas px-2.5 font-mono text-[13px] text-ink">
                {compraVista.tasaCambio > 0 ? formatoTasa(compraVista.tasaCambio) : "—"}
              </div>
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-1 gap-2.5 lg:grid-cols-[150px_1fr_240px]">
            <div>
              <span className={lbl}>Cód. Proveedor</span>
              <div className="flex h-9 items-center rounded-md border border-line bg-canvas px-2.5 font-mono text-[13px] font-bold text-ink">
                {compraVista.proveedorCodigo || "—"}
              </div>
            </div>
            <div>
              <span className={lbl}>Proveedor</span>
              <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-0.5 rounded-md border border-line bg-canvas px-2.5 py-1.5 text-[13px]">
                <b className="text-ink">{compraVista.proveedorNombre}</b>
                {compraVista.proveedorRif && (
                  <span className="font-mono text-[12px] text-warm">
                    RIF: {compraVista.proveedorRif}
                  </span>
                )}
                {compraVista.proveedorTelefono && (
                  <span className="text-[12px] text-warm">
                    Tel: {compraVista.proveedorTelefono}
                  </span>
                )}
              </div>
            </div>
            <div>
              <span className={lbl}>Nota</span>
              <div className="flex h-9 items-center truncate rounded-md border border-line bg-canvas px-2.5 text-[13px] text-ink">
                {compraVista.descripcion || "—"}
              </div>
            </div>
          </div>
        </section>

        {/* TABLA DETALLE SOLO LECTURA */}
        <section className="mt-3 overflow-hidden rounded-[10px] border border-line-strong bg-card shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead className="border-b border-line-strong bg-canvas text-[11px] font-bold uppercase tracking-[0.04em] text-ink">
                <tr>
                  <th className="w-10 border-r border-line px-2 py-2 text-center">Reng</th>
                  <th className="w-28 border-r border-line px-2.5 py-2">Código</th>
                  <th className="border-r border-line px-2.5 py-2">Descripción</th>
                  <th className="w-28 border-r border-line px-2.5 py-2">Almacén</th>
                  <th className="w-20 border-r border-line px-2 py-2 text-right">Cant.</th>
                  <th className="w-28 border-r border-line px-2 py-2">Magnitud</th>
                  <th className="w-24 border-r border-line px-2 py-2 text-right text-cyan-edge">Neto</th>
                  <th className="w-24 border-r border-line px-2 py-2 text-right">Costo $</th>
                  <th className="w-16 border-r border-line px-2 py-2 text-right">% Desc</th>
                  <th className="w-16 border-r border-line px-2 py-2 text-center">I.V.A.</th>
                  <th className="w-28 px-2.5 py-2 text-right">Total $</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {compraVista.items.map((it) => {
                  const mag = it.enEmpaques
                    ? it.empaqueNombre || "Bulto"
                    : it.medida === "peso"
                      ? "kg"
                      : "und";
                  return (
                    <tr key={`${it.renglon}-${it.productoId}`} className="bg-card">
                      <td className="border-r border-line px-2 py-2 text-center font-mono text-warm">
                        {it.renglon}
                      </td>
                      <td className="border-r border-line px-2.5 py-2 font-mono font-semibold text-ink">
                        {it.productoCodigo}
                      </td>
                      <td className="border-r border-line px-2.5 py-2 font-medium text-ink">
                        {it.productoNombre}
                      </td>
                      <td className="border-r border-line px-2.5 py-2 text-warm">
                        {it.almacenNombre}
                      </td>
                      <td className="border-r border-line px-2 py-2 text-right font-mono text-ink">
                        {new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 }).format(
                          deMilesimas(it.cantidadIngresada)
                        )}
                      </td>
                      <td className="border-r border-line px-2 py-2 text-ink">{mag}</td>
                      <td className="border-r border-line px-2 py-2 text-right font-mono font-semibold text-cyan-edge">
                        {formatoCantidad(it.cantidad, it.medida)}
                      </td>
                      <td className="border-r border-line px-2 py-2 text-right font-mono text-ink">
                        {formatoDinero(it.costoUnitario)}
                      </td>
                      <td className="border-r border-line px-2 py-2 text-right font-mono text-warm">
                        {it.descuentoPct > 0 ? `${(it.descuentoPct / 100).toFixed(1)}%` : "0%"}
                      </td>
                      <td className="border-r border-line px-2 py-2 text-center font-mono text-warm">
                        {it.ivaPct > 0 ? `${(it.ivaPct / 100).toFixed(0)}%` : "Ex."}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-bold text-ink">
                        {formatoDinero(it.neto)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* PIE SOLO LECTURA */}
        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_340px]">
          <section className="rounded-[10px] border border-line-strong bg-card p-3.5 shadow-card text-[13px]">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <span className={lbl}>Moneda</span>
                <p className="font-semibold text-ink">{MONEDAS_LABEL[compraVista.monedaPago]}</p>
              </div>
              <div>
                <span className={lbl}>Pago</span>
                <p className="font-semibold text-ink">{ESTADO_PAGO_LABEL[compraVista.estadoPago]}</p>
              </div>
              <div>
                <span className={lbl}>Pagado</span>
                <p className="font-mono font-bold text-ink">
                  {formatoMoneda(compraVista.montoPagado, compraVista.monedaPago)}
                </p>
              </div>
              <div>
                <span className={lbl}>Saldo</span>
                <p className="font-mono font-bold text-ink">
                  {formatoDinero(compraVista.saldoPendienteUsd)}
                </p>
              </div>
            </div>
            {compraVista.observacionFinal && (
              <div className="mt-3 border-t border-line pt-2.5">
                <span className={lbl}>Observación</span>
                <p className="text-ink">{compraVista.observacionFinal}</p>
              </div>
            )}
          </section>

          <section className="rounded-[10px] border border-line-strong bg-card p-3.5 shadow-card text-[13px]">
            <dl className="space-y-1.5">
              <div className="flex justify-between">
                <dt className="font-semibold text-warm">Subtotal</dt>
                <dd className="font-mono font-semibold text-ink">
                  {formatoDinero(compraVista.subtotal)}
                </dd>
              </div>
              {compraVista.descuentoMonto > 0 && (
                <div className="flex justify-between">
                  <dt className="font-semibold text-warm">
                    Descuento ({(compraVista.descuentoPct / 100).toFixed(1)}%)
                  </dt>
                  <dd className="font-mono text-ink">
                    −{formatoDinero(compraVista.descuentoMonto)}
                  </dd>
                </div>
              )}
              {compraVista.recargoMonto > 0 && (
                <div className="flex justify-between">
                  <dt className="font-semibold text-warm">Recargo</dt>
                  <dd className="font-mono text-ink">
                    +{formatoDinero(compraVista.recargoMonto)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="font-semibold text-warm">I.V.A.</dt>
                <dd className="font-mono font-semibold text-ink">
                  {formatoDinero(compraVista.ivaMonto)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between border-t border-line-strong pt-2 text-ink">
                <dt className="text-[12px] font-bold uppercase">Total USD</dt>
                <dd className="font-display text-xl font-bold">
                  {formatoDinero(compraVista.total)}
                </dd>
              </div>
              {compraVista.tasaCambio > 0 && (
                <div className="flex items-baseline justify-between text-cyan-edge">
                  <dt className="text-[12px] font-bold uppercase">Total Bs</dt>
                  <dd className="font-mono text-base font-bold">
                    {formatoBs(compraVista.montoBs)}
                  </dd>
                </div>
              )}
            </dl>
          </section>
        </div>
      </div>
    );
  }

  /* ───────────────────── FORMULARIO DE REGISTRO / EDICIÓN ───────────────────── */
  const empCap = capProd ? textoEmpaque(capProd) : null;
  const provNombreMostrado = provSel?.nombre ?? edicion?.proveedorNombre ?? "";
  const provRifMostrado = provSel?.rif ?? edicion?.proveedorRif ?? null;
  const filasVaciasRelleno = Math.max(0, 4 - renglones.length);

  return (
    <div className="pb-12">
      {barraNavegacion}

      {/* Selector de pasos SOLO móvil (< lg) */}
      <nav
        aria-label="Pasos"
        className="mb-3 grid grid-cols-3 gap-1.5 rounded-[10px] border border-line-strong bg-card p-1 shadow-card lg:hidden"
      >
        {(
          [
            { n: 1, t: "1. Factura" },
            { n: 2, t: `2. Detalle (${renglones.length})` },
            { n: 3, t: "3. Pago" },
          ] as const
        ).map((item) => (
          <button
            key={item.n}
            type="button"
            onClick={() => {
              if (item.n === 2) irAPaso2();
              else if (item.n === 3) irAPaso3();
              else setPaso(1);
            }}
            className={`h-9 rounded-md text-[12px] font-bold transition-colors ${
              paso === item.n ? "bg-ink text-white" : "text-ink hover:bg-canvas"
            }`}
          >
            {item.t}
          </button>
        ))}
      </nav>

      {/* ═══════════════ SECCIÓN 1: ENCABEZADO DE FACTURA ═══════════════ */}
      <section
        className={`rounded-[10px] border border-line-strong bg-card p-3.5 shadow-card ${
          paso === 1 ? "block" : "hidden lg:block"
        }`}
      >
        {/* Fila 1: Datos de documento */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-[118px_1fr_140px_110px_115px_1fr_115px]">
          <div>
            <label className={lbl}>Correlativo</label>
            <input value={numero} readOnly className={`${campo} font-mono font-bold`} />
          </div>

          <div>
            <label htmlFor="c-nfact" className={lbl}>
              N° Factura
            </label>
            <input
              id="c-nfact"
              value={numeroFactura}
              onChange={(e) => setNumeroFactura(e.target.value)}
              placeholder="00012345"
              className={`${campo} font-mono`}
            />
          </div>

          <div>
            <label htmlFor="c-fecha" className={lbl}>
              Fecha
            </label>
            <div className="relative flex items-center">
              <input
                id="c-fecha"
                value={fechaTexto}
                onChange={(e) => setFechaTexto(e.target.value)}
                onDoubleClick={abrirCalendario}
                placeholder="DD/MM/AAAA"
                className={`${campo} pr-9 font-mono`}
              />
              <input
                ref={fechaNativeRef}
                type="date"
                value={dmyAIso(fechaTexto)}
                onChange={(e) => {
                  if (e.target.value) setFechaTexto(isoADmy(e.target.value));
                }}
                tabIndex={-1}
                aria-hidden="true"
                className="pointer-events-none absolute right-2 h-0 w-0 opacity-0"
              />
              <button
                type="button"
                onClick={abrirCalendario}
                aria-label="Calendario"
                className="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded text-ink hover:bg-canvas"
              >
                <Calendar size={14} />
              </button>
            </div>
          </div>

          <div>
            <label className={lbl}>Registro</label>
            <input value={fechaRegistroTexto} readOnly className={`${campo} font-mono`} />
          </div>

          <div>
            <label htmlFor="c-cond" className={lbl}>
              Condición
            </label>
            <select
              id="c-cond"
              value={condicionPago}
              onChange={(e) => setCondicionPago(e.target.value as "contado" | "credito")}
              className={campo}
            >
              <option value="contado">Contado</option>
              <option value="credito">Crédito</option>
            </select>
          </div>

          <div>
            <label htmlFor="c-alm" className={lbl}>
              Almacén
            </label>
            <select
              id="c-alm"
              value={almacenId}
              onChange={(e) => {
                setAlmacenId(e.target.value);
                setCapAlmacenId(e.target.value);
              }}
              className={campo}
            >
              {almacenes.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <label htmlFor="c-tasa" className={lbl}>
              Tasa Bs/$
            </label>
            <input
              id="c-tasa"
              inputMode="decimal"
              value={tasaCambioTexto}
              onChange={(e) => setTasaCambioTexto(e.target.value)}
              placeholder="0,00"
              className={`${campo} font-mono`}
            />
          </div>
        </div>

        {/* Fila 2: Proveedor (código + auto-relleno) + Nota */}
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 lg:grid-cols-[170px_1fr_250px]">
          <div>
            <label htmlFor="c-prov-cod" className={lbl}>
              Cód. Proveedor
            </label>
            <div className="flex gap-1">
              <input
                ref={codigoProvRef}
                id="c-prov-cod"
                value={codigoProvInput}
                onChange={(e) => {
                  setCodigoProvInput(e.target.value);
                  setErrorProv("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    aplicarProveedorPorCodigo(codigoProvInput);
                  }
                }}
                onBlur={() => {
                  if (
                    codigoProvInput.trim() &&
                    codigoProvInput.trim().toUpperCase() !== provSel?.codigo.toUpperCase()
                  ) {
                    aplicarProveedorPorCodigo(codigoProvInput);
                  }
                }}
                placeholder="PROV-001"
                className={`${campo} font-mono uppercase`}
              />
              <button
                type="button"
                onClick={() => {
                  setQProv("");
                  setCreandoProv(false);
                  setModalProvAbierto(true);
                }}
                aria-label="Buscar proveedor"
                className="flex h-11 w-10 shrink-0 items-center justify-center rounded-md border border-cyan-edge bg-cyan text-white lg:h-9 lg:w-9"
              >
                <Search size={15} />
              </button>
            </div>
            {errorProv && (
              <p className="mt-1 text-[11.5px] font-medium text-ink">{errorProv}</p>
            )}
          </div>

          <div>
            <span className={lbl}>Proveedor</span>
            <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 rounded-md border border-line-strong bg-canvas px-3 py-1.5 text-[13px] lg:min-h-[36px]">
              {provNombreMostrado ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span className="font-bold text-ink">{provNombreMostrado}</span>
                  {provRifMostrado && (
                    <span className="font-mono text-[12px] text-warm">
                      RIF: {provRifMostrado}
                    </span>
                  )}
                  {provSel?.telefono && (
                    <span className="text-[12px] text-warm">Tel: {provSel.telefono}</span>
                  )}
                  {provSel?.direccion && (
                    <span className="hidden text-[12px] text-warm xl:inline">
                      {provSel.direccion}
                    </span>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setQProv("");
                    setCreandoProv(false);
                    setModalProvAbierto(true);
                  }}
                  className="text-left text-[13px] text-warm hover:text-ink"
                >
                  Seleccionar proveedor…
                </button>
              )}
              {provSel && (
                <button
                  type="button"
                  onClick={() => {
                    setProvSel(null);
                    setCodigoProvInput("");
                  }}
                  aria-label="Quitar proveedor"
                  className="text-warm hover:text-ink"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="c-nota" className={lbl}>
              Nota
            </label>
            <input
              id="c-nota"
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Opcional"
              className={campo}
            />
          </div>
        </div>

        {/* Botón continuar (solo móvil) */}
        <div className="mt-3 lg:hidden">
          {errorGeneral && paso === 1 && (
            <p role="alert" className="mb-2 rounded-md border border-line-strong bg-canvas px-3 py-2 text-[12.5px] font-medium text-ink">
              {errorGeneral}
            </p>
          )}
          <button
            type="button"
            onClick={irAPaso2}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan text-[14px] font-semibold text-white"
          >
            Siguiente: Productos
            <ArrowRight size={16} />
          </button>
        </div>
      </section>

      {/* ═══════════════ SECCIÓN 2A: TABLA INLINE DE RENGLONES (PC lg+) ═══════════════ */}
      <section className="mt-3 hidden overflow-hidden rounded-[10px] border border-line-strong bg-card shadow-card lg:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead className="border-b border-line-strong bg-canvas text-[11px] font-bold uppercase tracking-[0.04em] text-ink">
              <tr>
                <th className="w-10 border-r border-line px-2 py-2 text-center">Reng</th>
                <th className="w-36 border-r border-line px-2 py-2">Código</th>
                <th className="min-w-[200px] border-r border-line px-2 py-2">Descripción</th>
                <th className="w-28 border-r border-line px-2 py-2">Almacén</th>
                <th className="w-20 border-r border-line px-2 py-2 text-right">Cant.</th>
                <th className="w-32 border-r border-line px-2 py-2">Magnitud</th>
                <th className="w-24 border-r border-line px-2 py-2 text-right text-cyan-edge">Neto</th>
                <th className="w-28 border-r border-line px-2 py-2 text-right">Costo $</th>
                <th className="w-16 border-r border-line px-2 py-2 text-right">% Desc</th>
                <th className="w-20 border-r border-line px-2 py-2 text-center">I.V.A.</th>
                <th className="w-24 border-r border-line px-2 py-2 text-right">Total $</th>
                <th className="w-10 px-1 py-2 text-center"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {/* Renglones agregados (editables inline) */}
              {renglones.map((r, idx) => {
                const c = calcularRenglon(r, descGlobalPct);
                const emp = textoEmpaque(r.producto);
                const unidadBase = r.producto.medida === "peso" ? "kg" : "und";
                return (
                  <tr key={r.uid} className="bg-card hover:bg-canvas/50">
                    <td className="border-r border-line px-2 py-1.5 text-center font-mono text-[12px] font-semibold text-warm">
                      {idx + 1}
                    </td>
                    <td className="border-r border-line px-2 py-1.5 font-mono text-[12px] font-bold text-ink">
                      {r.producto.codigo}
                    </td>
                    <td className="border-r border-line px-2 py-1.5 font-medium text-ink">
                      {r.producto.nombre}
                    </td>
                    <td className="border-r border-line px-1.5 py-1">
                      <select
                        value={r.almacenId}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, { almacenId: e.target.value })
                        }
                        className={celdaInput}
                      >
                        {almacenes.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nombre}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="border-r border-line px-1.5 py-1">
                      <input
                        inputMode="decimal"
                        value={r.cantidadTexto}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, { cantidadTexto: e.target.value })
                        }
                        className={`${celdaInput} text-right font-mono`}
                      />
                    </td>
                    <td className="border-r border-line px-1.5 py-1">
                      {emp ? (
                        <select
                          value={r.enEmpaques ? "emp" : "base"}
                          onChange={(e) => {
                            const usarEmp = e.target.value === "emp";
                            actualizarRenglon(r.uid, {
                              enEmpaques: usarEmp,
                              costoEsPorEmpaque: usarEmp ? r.costoEsPorEmpaque : false,
                            });
                          }}
                          className={celdaInput}
                        >
                          <option value="base">{unidadBase}</option>
                          <option value="emp">{emp}</option>
                        </select>
                      ) : (
                        <span className="px-1.5 text-[12px] font-medium text-ink">
                          {unidadBase}
                        </span>
                      )}
                    </td>
                    <td className="border-r border-line px-2 py-1.5 text-right font-mono text-[12px] font-semibold text-cyan-edge">
                      {formatoCantidad(c.cantidadBase, r.producto.medida)}
                    </td>
                    <td className="border-r border-line px-1.5 py-1">
                      <div className="flex items-center gap-1">
                        <input
                          inputMode="decimal"
                          value={r.costoTexto}
                          onChange={(e) =>
                            actualizarRenglon(r.uid, { costoTexto: e.target.value })
                          }
                          className={`${celdaInput} text-right font-mono`}
                        />
                        {r.enEmpaques && (
                          <button
                            type="button"
                            onClick={() =>
                              actualizarRenglon(r.uid, {
                                costoEsPorEmpaque: !r.costoEsPorEmpaque,
                              })
                            }
                            title={
                              r.costoEsPorEmpaque
                                ? "Costo por empaque (clic para cambiar a unitario)"
                                : "Costo unitario (clic para cambiar a empaque)"
                            }
                            className={`h-8 shrink-0 rounded border px-1 text-[10px] font-bold ${
                              r.costoEsPorEmpaque
                                ? "border-cyan-edge bg-wash text-ink"
                                : "border-line-strong bg-canvas text-warm"
                            }`}
                          >
                            {r.costoEsPorEmpaque ? "bto" : unidadBase}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="border-r border-line px-1.5 py-1">
                      <input
                        inputMode="decimal"
                        value={r.descuentoPctTexto}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, { descuentoPctTexto: e.target.value })
                        }
                        placeholder="0"
                        className={`${celdaInput} text-right font-mono`}
                      />
                    </td>
                    <td className="border-r border-line px-1.5 py-1">
                      <select
                        value={r.ivaPct}
                        onChange={(e) =>
                          actualizarRenglon(r.uid, { ivaPct: Number(e.target.value) })
                        }
                        className={celdaInput}
                      >
                        <option value={1600}>16%</option>
                        <option value={0}>Ex.</option>
                      </select>
                    </td>
                    <td className="border-r border-line px-2 py-1.5 text-right font-mono font-bold text-ink">
                      {formatoDinero(c.neto)}
                    </td>
                    <td className="px-1 py-1 text-center">
                      <button
                        type="button"
                        onClick={() => quitarRenglon(r.uid)}
                        aria-label="Quitar renglón"
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-warm hover:bg-canvas hover:text-ink"
                      >
                        <X size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {/* FILA ACTIVA DE CAPTURA INLINE (ESTILO PROFIT PLUS) */}
              <tr className="bg-wash/25">
                <td className="border-r border-line px-2 py-1.5 text-center font-mono text-[12px] font-bold text-cyan-edge">
                  {renglones.length + 1}
                </td>
                <td className="border-r border-line px-1.5 py-1.5">
                  <div className="flex items-center gap-1">
                    <input
                      ref={codigoRefDesktop}
                      value={capCodigo}
                      onChange={(e) => {
                        setCapCodigo(e.target.value);
                        setErrorCap("");
                        if (capProd && e.target.value.trim().toUpperCase() !== capProd.codigo.toUpperCase()) {
                          setCapProd(null);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          manejarEnterCodigo();
                        } else if (e.key === "F2") {
                          e.preventDefault();
                          setQBuscador("");
                          setBuscadorAbierto(true);
                        }
                      }}
                      placeholder="Código"
                      className={`${celdaInput} font-mono uppercase`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setQBuscador("");
                        setBuscadorAbierto(true);
                      }}
                      aria-label="Buscar producto"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-cyan-edge bg-cyan text-white"
                    >
                      <Search size={14} />
                    </button>
                  </div>
                </td>
                <td className="border-r border-line px-2 py-1.5">
                  {capProd ? (
                    <span className="font-semibold text-ink">{capProd.nombre}</span>
                  ) : (
                    <span className="text-[12px] text-warm">—</span>
                  )}
                </td>
                <td className="border-r border-line px-1.5 py-1.5">
                  <select
                    value={capAlmacenId}
                    onChange={(e) => setCapAlmacenId(e.target.value)}
                    disabled={!capProd}
                    className={`${celdaInput} disabled:bg-canvas disabled:text-warm`}
                  >
                    {almacenes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="border-r border-line px-1.5 py-1.5">
                  <input
                    ref={cantidadRefDesktop}
                    inputMode="decimal"
                    value={capCantidad}
                    onChange={(e) => setCapCantidad(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        costoRefDesktop.current?.focus();
                        costoRefDesktop.current?.select();
                      }
                    }}
                    disabled={!capProd}
                    placeholder="0"
                    className={`${celdaInput} text-right font-mono disabled:bg-canvas`}
                  />
                </td>
                <td className="border-r border-line px-1.5 py-1.5">
                  {capProd ? (
                    empCap ? (
                      <select
                        value={capEnEmpaques ? "emp" : "base"}
                        onChange={(e) => {
                          const usarEmp = e.target.value === "emp";
                          setCapEnEmpaques(usarEmp);
                          if (!usarEmp) setCapCostoPorEmpaque(false);
                        }}
                        className={celdaInput}
                      >
                        <option value="base">
                          {capProd.medida === "peso" ? "kg" : "und"}
                        </option>
                        <option value="emp">{empCap}</option>
                      </select>
                    ) : (
                      <span className="px-1.5 text-[12px] font-semibold text-ink">
                        {capProd.medida === "peso" ? "kg" : "und"}
                      </span>
                    )
                  ) : (
                    <span className="px-1.5 text-[12px] text-warm">—</span>
                  )}
                </td>
                <td className="border-r border-line px-2 py-1.5 text-right font-mono text-[12px] font-semibold text-cyan-edge">
                  {capProd && previewCaptura
                    ? formatoCantidad(previewCaptura.cantidadBase, capProd.medida)
                    : "—"}
                </td>
                <td className="border-r border-line px-1.5 py-1.5">
                  <div className="flex items-center gap-1">
                    <input
                      ref={costoRefDesktop}
                      inputMode="decimal"
                      value={capCosto}
                      onChange={(e) => setCapCosto(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          agregarRenglonDesdeCaptura();
                        }
                      }}
                      disabled={!capProd}
                      placeholder="0,00"
                      className={`${celdaInput} text-right font-mono disabled:bg-canvas`}
                    />
                    {capProd && capEnEmpaques && (
                      <button
                        type="button"
                        onClick={() => setCapCostoPorEmpaque((v) => !v)}
                        title={
                          capCostoPorEmpaque
                            ? "Costo por empaque"
                            : "Costo unitario"
                        }
                        className={`h-8 shrink-0 rounded border px-1 text-[10px] font-bold ${
                          capCostoPorEmpaque
                            ? "border-cyan-edge bg-wash text-ink"
                            : "border-line-strong bg-canvas text-warm"
                        }`}
                      >
                        {capCostoPorEmpaque
                          ? "bto"
                          : capProd.medida === "peso"
                            ? "kg"
                            : "und"}
                      </button>
                    )}
                  </div>
                </td>
                <td className="border-r border-line px-1.5 py-1.5">
                  <input
                    inputMode="decimal"
                    value={capDescPct}
                    onChange={(e) => setCapDescPct(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        agregarRenglonDesdeCaptura();
                      }
                    }}
                    disabled={!capProd}
                    placeholder="0"
                    className={`${celdaInput} text-right font-mono disabled:bg-canvas`}
                  />
                </td>
                <td className="border-r border-line px-1.5 py-1.5">
                  <select
                    value={capIvaPct}
                    onChange={(e) => setCapIvaPct(Number(e.target.value))}
                    disabled={!capProd}
                    className={`${celdaInput} disabled:bg-canvas`}
                  >
                    <option value={1600}>16%</option>
                    <option value={0}>Ex.</option>
                  </select>
                </td>
                <td className="border-r border-line px-2 py-1.5 text-right font-mono font-bold text-ink">
                  {capProd && previewCaptura
                    ? formatoDinero(previewCaptura.neto)
                    : "—"}
                </td>
                <td className="px-1 py-1.5 text-center">
                  <button
                    type="button"
                    onClick={agregarRenglonDesdeCaptura}
                    disabled={!capProd}
                    title="Agregar renglón (Enter)"
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-cyan-edge bg-cyan text-white disabled:opacity-40"
                  >
                    <Plus size={15} />
                  </button>
                </td>
              </tr>

              {/* Filas de cuadrícula vacías estilo Profit Plus */}
              {Array.from({ length: filasVaciasRelleno }).map((_, i) => (
                <tr key={`empty-${i}`} className="h-9 bg-card">
                  <td className="border-r border-line px-2 text-center font-mono text-[11px] text-line-strong">
                    {renglones.length + 2 + i}
                  </td>
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td className="border-r border-line" />
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {errorCap && (
          <div className="border-t border-line-strong bg-canvas px-3 py-1.5 text-[12px] font-semibold text-ink">
            {errorCap}
          </div>
        )}
      </section>

      {/* ═══════════════ SECCIÓN 2B: PRODUCTOS EN MÓVIL (< lg) ═══════════════ */}
      <div className={`space-y-3 lg:hidden ${paso === 2 ? "block" : "hidden"}`}>
        <section className="rounded-[10px] border border-line-strong bg-card p-3.5 shadow-card">
          <div className="flex gap-1.5">
            <input
              ref={codigoRefMobile}
              value={capCodigo}
              onChange={(e) => {
                setCapCodigo(e.target.value);
                setErrorCap("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  manejarEnterCodigo();
                }
              }}
              placeholder="Código producto"
              className={`${campo} font-mono uppercase`}
            />
            <button
              type="button"
              onClick={() => {
                setQBuscador("");
                setBuscadorAbierto(true);
              }}
              aria-label="Buscar producto"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-cyan-edge bg-cyan text-white"
            >
              <Search size={17} />
            </button>
          </div>

          {capProd && (
            <div className="mt-2.5 space-y-2.5 border-t border-line pt-2.5">
              <div className="flex items-center justify-between">
                <p className="font-bold text-ink">{capProd.nombre}</p>
                <span className="font-mono text-[12px] text-warm">{capProd.codigo}</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={lbl}>Cantidad</label>
                  <input
                    ref={cantidadRefMobile}
                    inputMode="decimal"
                    value={capCantidad}
                    onChange={(e) => setCapCantidad(e.target.value)}
                    className={`${campo} font-mono`}
                  />
                </div>
                <div>
                  <label className={lbl}>Magnitud</label>
                  {empCap ? (
                    <select
                      value={capEnEmpaques ? "emp" : "base"}
                      onChange={(e) => setCapEnEmpaques(e.target.value === "emp")}
                      className={campo}
                    >
                      <option value="base">
                        {capProd.medida === "peso" ? "kg" : "und"}
                      </option>
                      <option value="emp">{empCap}</option>
                    </select>
                  ) : (
                    <input
                      readOnly
                      value={capProd.medida === "peso" ? "kg" : "und"}
                      className={campo}
                    />
                  )}
                </div>
                <div>
                  <label className={lbl}>Costo $</label>
                  <input
                    ref={costoRefMobile}
                    inputMode="decimal"
                    value={capCosto}
                    onChange={(e) => setCapCosto(e.target.value)}
                    placeholder="0,00"
                    className={`${campo} font-mono`}
                  />
                </div>
                <div>
                  <label className={lbl}>I.V.A.</label>
                  <select
                    value={capIvaPct}
                    onChange={(e) => setCapIvaPct(Number(e.target.value))}
                    className={campo}
                  >
                    <option value={1600}>16%</option>
                    <option value={0}>Exento</option>
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={agregarRenglonDesdeCaptura}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full border border-cyan-edge bg-cyan text-[13.5px] font-semibold text-white"
              >
                <Plus size={16} />
                Agregar renglón
              </button>
            </div>
          )}

          {errorCap && (
            <p className="mt-2 text-[12px] font-semibold text-ink">{errorCap}</p>
          )}
        </section>

        {renglones.length > 0 && (
          <section className="overflow-hidden rounded-[10px] border border-line-strong bg-card shadow-card">
            <ul className="divide-y divide-line">
              {renglones.map((r, idx) => {
                const c = calcularRenglon(r, descGlobalPct);
                return (
                  <li key={r.uid} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-ink">
                        {idx + 1}. {r.producto.nombre}
                      </p>
                      <p className="font-mono text-[11.5px] text-warm">
                        {r.cantidadTexto}{" "}
                        {r.enEmpaques
                          ? r.producto.empaqueNombre || "bto"
                          : r.producto.medida === "peso"
                            ? "kg"
                            : "und"}{" "}
                        · Neto {formatoCantidad(c.cantidadBase, r.producto.medida)} ·{" "}
                        {formatoDinero(c.costoUnitario)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[13px] font-bold text-ink">
                        {formatoDinero(c.neto)}
                      </span>
                      <button
                        type="button"
                        onClick={() => quitarRenglon(r.uid)}
                        className="flex h-7 w-7 items-center justify-center rounded border border-line text-warm"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setPaso(1)}
            className="h-11 flex-1 rounded-full border border-line-strong bg-card text-[13.5px] font-semibold text-ink"
          >
            Atrás
          </button>
          <button
            type="button"
            onClick={irAPaso3}
            className="flex h-11 flex-[1.5] items-center justify-center gap-1.5 rounded-full border border-cyan-edge bg-cyan text-[13.5px] font-semibold text-white"
          >
            Pago ({formatoDinero(resumenTotales.total)})
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {/* ═══════════════ SECCIÓN 3: PAGO Y TOTALES (PIE PROFIT PLUS) ═══════════════ */}
      <div
        className={`mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[1fr_360px] ${
          paso === 3 ? "grid" : "hidden lg:grid"
        }`}
      >
        {/* Izquierda: Pago multimoneda + Observación */}
        <section className="rounded-[10px] border border-line-strong bg-card p-3.5 shadow-card">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_140px_130px]">
            <div>
              <span className={lbl}>Moneda</span>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: "USD", label: "USD" },
                    { id: "VES", label: "Bs" },
                    { id: "EUR", label: "€" },
                    { id: "USDT", label: "USDT" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => cambiarMoneda(m.id)}
                    className={`h-9 rounded-md border text-[12px] font-bold ${
                      monedaPago === m.id
                        ? "border-cyan-edge bg-wash text-ink"
                        : "border-line-strong bg-card text-warm hover:text-ink"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className={lbl}>Pago</span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: "pagado", label: "Pagado" },
                    { id: "abonado", label: "Abonado" },
                    { id: "pendiente", label: "Crédito" },
                  ] as const
                ).map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    onClick={() => cambiarEstadoPago(e.id)}
                    className={`h-9 rounded-md border text-[12px] font-bold ${
                      estadoPago === e.id
                        ? "border-ink bg-ink text-white"
                        : "border-line-strong bg-card text-ink hover:bg-canvas"
                    }`}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="c-monto-pag" className={lbl}>
                Monto ({monedaPago})
              </label>
              <input
                id="c-monto-pag"
                inputMode="decimal"
                disabled={estadoPago === "pendiente"}
                value={montoPagadoMostrado}
                onChange={(e) => {
                  if (estadoPago === "pagado") setEstadoPago("abonado");
                  setMontoPagadoTexto(e.target.value);
                }}
                placeholder="0,00"
                className={`${campo} text-right font-mono font-bold`}
              />
            </div>

            <div>
              <span className={lbl}>Saldo</span>
              <div className="flex h-11 items-center justify-end rounded-md border border-line bg-canvas px-2.5 font-mono text-[13px] font-bold text-ink lg:h-9">
                {formatoDinero(resumenPago.saldoUsd)}
              </div>
            </div>
          </div>

          {monedaPago === "EUR" && estadoPago === "abonado" && (
            <div className="mt-2.5 max-w-[200px]">
              <label htmlFor="c-eur-usd" className={lbl}>
                Equiv. USD
              </label>
              <input
                id="c-eur-usd"
                inputMode="decimal"
                value={equivalenteUsdTexto}
                onChange={(e) => setEquivalenteUsdTexto(e.target.value)}
                placeholder="0,00"
                className={`${campo} font-mono`}
              />
            </div>
          )}

          <div className="mt-2.5">
            <label htmlFor="c-obs" className={lbl}>
              Observación
            </label>
            <input
              id="c-obs"
              value={observacionFinal}
              onChange={(e) => setObservacionFinal(e.target.value)}
              placeholder="Referencia, banco o detalle"
              className={campo}
            />
          </div>
        </section>

        {/* Derecha: Ajustes, Totales y Botones */}
        <section className="rounded-[10px] border border-line-strong bg-card p-3.5 shadow-card">
          <div className="grid grid-cols-2 gap-2 pb-2.5 border-b border-line">
            <div>
              <label htmlFor="c-desc-g" className={lbl}>
                % Desc. Global
              </label>
              <input
                id="c-desc-g"
                inputMode="decimal"
                value={descuentoPctTexto}
                onChange={(e) => setDescuentoPctTexto(e.target.value)}
                placeholder="0"
                className={`${campo} text-right font-mono`}
              />
            </div>
            <div>
              <label htmlFor="c-rec" className={lbl}>
                Recargo $
              </label>
              <input
                id="c-rec"
                inputMode="decimal"
                value={recargoMontoTexto}
                onChange={(e) => setRecargoMontoTexto(e.target.value)}
                placeholder="0,00"
                className={`${campo} text-right font-mono`}
              />
            </div>
          </div>

          <dl className="mt-2.5 space-y-1 text-[13px]">
            <div className="flex justify-between">
              <dt className="font-semibold text-warm">Subtotal</dt>
              <dd className="font-mono font-semibold text-ink">
                {formatoDinero(resumenTotales.subtotal)}
              </dd>
            </div>
            {resumenTotales.descuentoMonto > 0 && (
              <div className="flex justify-between">
                <dt className="font-semibold text-warm">Descuento</dt>
                <dd className="font-mono text-ink">
                  −{formatoDinero(resumenTotales.descuentoMonto)}
                </dd>
              </div>
            )}
            {resumenTotales.recargoMonto > 0 && (
              <div className="flex justify-between">
                <dt className="font-semibold text-warm">Recargo</dt>
                <dd className="font-mono text-ink">
                  +{formatoDinero(resumenTotales.recargoMonto)}
                </dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="font-semibold text-warm">I.V.A.</dt>
              <dd className="font-mono font-semibold text-ink">
                {formatoDinero(resumenTotales.ivaMonto)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-line-strong pt-1.5 text-ink">
              <dt className="text-[12px] font-bold uppercase">Total USD</dt>
              <dd className="font-display text-xl font-bold">
                {formatoDinero(resumenTotales.total)}
              </dd>
            </div>
            {tasaCambio > 0 && (
              <div className="flex items-baseline justify-between text-cyan-edge">
                <dt className="text-[12px] font-bold uppercase">Total Bs</dt>
                <dd className="font-mono text-base font-bold">
                  {formatoBs(resumenTotales.montoBs)}
                </dd>
              </div>
            )}
          </dl>

          {errorGeneral && (
            <p
              role="alert"
              className="mt-2.5 rounded-md border border-line-strong bg-canvas px-2.5 py-2 text-[12px] font-semibold text-ink"
            >
              {errorGeneral}
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={guardando !== null}
              onClick={() => guardar(true)}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-md border border-cyan-edge bg-cyan px-3 text-[13px] font-bold text-white disabled:opacity-50"
            >
              <CheckCircle2 size={15} />
              {guardando === "procesar"
                ? "Guardando…"
                : esEdicion
                  ? "Guardar"
                  : "Confirmar"}
            </button>
            <button
              type="button"
              disabled={guardando !== null}
              onClick={() => guardar(false)}
              className="flex h-10 items-center justify-center gap-1.5 rounded-md border border-line-strong bg-card px-3 text-[12.5px] font-semibold text-ink hover:bg-canvas disabled:opacity-50"
            >
              <Clock size={14} />
              {guardando === "pendiente" ? "…" : "Pendiente"}
            </button>
            {confirmandoBorrar ? (
              <button
                type="button"
                onClick={limpiarParaNuevaCompra}
                className="flex h-10 items-center justify-center rounded-md border border-ink bg-ink px-2.5 text-[12px] font-bold text-white"
              >
                Confirmar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmandoBorrar(true)}
                title="Limpiar formulario"
                className="flex h-10 w-10 items-center justify-center rounded-md border border-line-strong bg-card text-warm hover:text-ink"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </section>
      </div>

      {/* ═══════════════ MODAL BUSCADOR DE PRODUCTOS (TABLA HORIZONTAL) ═══════════════ */}
      {buscadorAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4"
          onClick={() => setBuscadorAbierto(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full flex-col rounded-t-[16px] border border-line-strong bg-card shadow-xl sm:max-w-2xl sm:rounded-[12px] lg:max-w-5xl"
          >
            {/* Cabecera del modal */}
            <div className="flex items-center justify-between border-b border-line-strong px-4 py-3">
              <h2 className="text-[14px] font-bold uppercase tracking-[0.04em] text-ink">
                Buscar producto ({productosBuscador.length})
              </h2>
              <button
                type="button"
                onClick={() => setBuscadorAbierto(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md border border-line-strong text-ink hover:bg-canvas"
              >
                <X size={16} />
              </button>
            </div>

            {/* Filtros */}
            <div className="space-y-2 border-b border-line bg-canvas px-4 py-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_200px]">
                <div className="relative">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm"
                  />
                  <input
                    autoFocus
                    value={qBuscador}
                    onChange={(e) => setQBuscador(e.target.value)}
                    placeholder="Buscar por código, nombre o categoría…"
                    className={`${campo} pl-9`}
                  />
                </div>

                <select
                  value={catBuscador}
                  onChange={(e) => setCatBuscador(e.target.value)}
                  className={campo}
                >
                  <option value="">Todas las categorías</option>
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[12px] font-semibold text-ink">
                {(
                  [
                    { id: "todos", label: "Todos" },
                    { id: "codigo", label: "Código" },
                    { id: "nombre", label: "Nombre" },
                    { id: "categoria", label: "Categoría" },
                  ] as const
                ).map((m) => (
                  <label key={m.id} className="inline-flex cursor-pointer items-center gap-1.5">
                    <input
                      type="radio"
                      name="modo-busq-prod"
                      checked={modoBuscador === m.id}
                      onChange={() => setModoBuscador(m.id)}
                      className="accent-cyan-edge"
                    />
                    {m.label}
                  </label>
                ))}
              </div>
            </div>

            {/* Lista / Tabla horizontal de resultados */}
            <div className="flex-1 overflow-auto">
              {productosBuscador.length === 0 ? (
                <p className="p-8 text-center text-[13px] font-medium text-warm">
                  Sin productos coincidentes.
                </p>
              ) : (
                <>
                  {/* Tabla horizontal PC (sm+) */}
                  <table className="hidden w-full border-collapse text-left text-[12.5px] sm:table">
                    <thead className="sticky top-0 z-10 border-b border-line-strong bg-canvas text-[11px] font-bold uppercase tracking-[0.04em] text-ink">
                      <tr>
                        <th className="border-r border-line px-3 py-2.5">Código</th>
                        <th className="border-r border-line px-3 py-2.5">Nombre</th>
                        <th className="border-r border-line px-3 py-2.5">Categoría</th>
                        <th className="border-r border-line px-3 py-2.5 text-right">Stock</th>
                        <th className="border-r border-line px-3 py-2.5">Magnitud</th>
                        <th className="border-r border-line px-3 py-2.5 text-right">
                          Costo Compra
                        </th>
                        <th className="px-3 py-2.5 text-right">Precio Venta</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {productosBuscador.map((p) => {
                        const emp = textoEmpaque(p);
                        const baseUnit = p.medida === "peso" ? "kg" : "und";
                        return (
                          <tr
                            key={p.id}
                            onClick={() => {
                              cargarProductoEnCaptura(p);
                              setBuscadorAbierto(false);
                            }}
                            className="cursor-pointer bg-card transition-colors hover:bg-wash/35"
                          >
                            <td className="border-r border-line px-3 py-2 font-mono font-bold text-ink">
                              {p.codigo}
                            </td>
                            <td className="border-r border-line px-3 py-2 font-semibold text-ink">
                              {p.nombre}
                            </td>
                            <td className="border-r border-line px-3 py-2 text-warm">
                              {p.categoriaNombre || "—"}
                            </td>
                            <td className="border-r border-line px-3 py-2 text-right font-mono font-semibold text-ink">
                              {formatoCantidad(p.stockTotal, p.medida)}
                            </td>
                            <td className="border-r border-line px-3 py-2 text-ink">
                              <span className="font-mono text-[12px] font-semibold">
                                {baseUnit}
                              </span>
                              {emp && (
                                <span className="ml-1.5 rounded border border-cyan-edge/30 bg-wash/50 px-1.5 py-0.5 text-[10.5px] font-semibold text-ink">
                                  {emp}
                                </span>
                              )}
                            </td>
                            <td className="border-r border-line px-3 py-2 text-right font-mono font-semibold text-ink">
                              {p.costoPromedio > 0 ? formatoDinero(p.costoPromedio) : "—"}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-semibold text-cyan-edge">
                              {p.precioVenta > 0 ? formatoDinero(p.precioVenta) : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* Lista compacta móvil (< sm) */}
                  <ul className="divide-y divide-line sm:hidden">
                    {productosBuscador.map((p) => {
                      const emp = textoEmpaque(p);
                      return (
                        <li key={p.id}>
                          <button
                            type="button"
                            onClick={() => {
                              cargarProductoEnCaptura(p);
                              setBuscadorAbierto(false);
                            }}
                            className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left active:bg-wash/40"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-[13.5px] font-bold text-ink">
                                {p.nombre}
                              </p>
                              <p className="font-mono text-[11.5px] text-warm">
                                {p.codigo}
                                {p.categoriaNombre ? ` · ${p.categoriaNombre}` : ""}
                                {emp ? ` · ${emp}` : ""}
                              </p>
                            </div>
                            <div className="shrink-0 text-right font-mono">
                              <p className="text-[12.5px] font-bold text-ink">
                                {formatoCantidad(p.stockTotal, p.medida)}
                              </p>
                              <p className="text-[11px] text-warm">
                                C: {p.costoPromedio > 0 ? formatoDinero(p.costoPromedio) : "—"} · V:{" "}
                                {p.precioVenta > 0 ? formatoDinero(p.precioVenta) : "—"}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════ MODAL BUSCADOR / ALTA DE PROVEEDORES ═══════════════ */}
      {modalProvAbierto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4"
          onClick={() => setModalProvAbierto(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full flex-col rounded-t-[16px] border border-line-strong bg-card shadow-xl sm:max-w-2xl sm:rounded-[12px]"
          >
            <div className="flex items-center justify-between border-b border-line-strong px-4 py-3">
              <h2 className="text-[14px] font-bold uppercase tracking-[0.04em] text-ink">
                {creandoProv ? "Nuevo proveedor" : "Seleccionar proveedor"}
              </h2>
              <div className="flex items-center gap-1.5">
                {!creandoProv && (
                  <button
                    type="button"
                    onClick={() => setCreandoProv(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-cyan-edge bg-cyan px-2.5 text-[12px] font-bold text-white"
                  >
                    <Plus size={14} />
                    Nuevo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalProvAbierto(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-line-strong text-ink hover:bg-canvas"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {creandoProv ? (
              <form onSubmit={guardarProveedorRapido} className="space-y-3 overflow-y-auto p-4">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className={lbl}>Código</label>
                    <input
                      required
                      value={nuevoProvCod}
                      onChange={(e) => setNuevoProvCod(e.target.value)}
                      placeholder="PROV-005"
                      className={`${campo} font-mono uppercase`}
                    />
                  </div>
                  <div>
                    <label className={lbl}>RIF</label>
                    <input
                      value={nuevoProvRif}
                      onChange={(e) => setNuevoProvRif(e.target.value)}
                      placeholder="J-12345678-9"
                      className={`${campo} font-mono uppercase`}
                    />
                  </div>
                </div>
                <div>
                  <label className={lbl}>Nombre / Razón social</label>
                  <input
                    required
                    value={nuevoProvNom}
                    onChange={(e) => setNuevoProvNom(e.target.value)}
                    className={campo}
                  />
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className={lbl}>Teléfono</label>
                    <input
                      value={nuevoProvTel}
                      onChange={(e) => setNuevoProvTel(e.target.value)}
                      className={campo}
                    />
                  </div>
                  <div>
                    <label className={lbl}>Dirección</label>
                    <input
                      value={nuevoProvDir}
                      onChange={(e) => setNuevoProvDir(e.target.value)}
                      className={campo}
                    />
                  </div>
                </div>

                {errorNuevoProv && (
                  <p className="text-[12px] font-semibold text-ink">{errorNuevoProv}</p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setCreandoProv(false)}
                    className="h-9 rounded-md border border-line-strong px-3 text-[12.5px] font-semibold text-ink"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoProv}
                    className="h-9 rounded-md border border-cyan-edge bg-cyan px-4 text-[12.5px] font-bold text-white disabled:opacity-50"
                  >
                    {guardandoProv ? "Guardando…" : "Guardar"}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="border-b border-line bg-canvas px-4 py-2.5">
                  <div className="relative">
                    <Search
                      size={15}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-warm"
                    />
                    <input
                      autoFocus
                      value={qProv}
                      onChange={(e) => setQProv(e.target.value)}
                      placeholder="Buscar por código, nombre o RIF…"
                      className={`${campo} pl-9`}
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-auto">
                  {proveedoresFiltrados.length === 0 ? (
                    <p className="p-6 text-center text-[13px] text-warm">
                      Sin proveedores coincidentes.
                    </p>
                  ) : (
                    <table className="w-full border-collapse text-left text-[12.5px]">
                      <thead className="sticky top-0 border-b border-line-strong bg-canvas text-[11px] font-bold uppercase tracking-[0.04em] text-ink">
                        <tr>
                          <th className="border-r border-line px-3 py-2">Código</th>
                          <th className="border-r border-line px-3 py-2">Nombre</th>
                          <th className="border-r border-line px-3 py-2">RIF</th>
                          <th className="px-3 py-2">Teléfono</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {proveedoresFiltrados.map((p) => (
                          <tr
                            key={p.id}
                            onClick={() => {
                              seleccionarProveedor(p);
                              setModalProvAbierto(false);
                            }}
                            className="cursor-pointer bg-card hover:bg-wash/35"
                          >
                            <td className="border-r border-line px-3 py-2 font-mono font-bold text-ink">
                              {p.codigo}
                            </td>
                            <td className="border-r border-line px-3 py-2 font-semibold text-ink">
                              {p.nombre}
                            </td>
                            <td className="border-r border-line px-3 py-2 font-mono text-warm">
                              {p.rif || "—"}
                            </td>
                            <td className="px-3 py-2 text-warm">{p.telefono || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
