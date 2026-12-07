"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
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
import {
  MONEDAS_LABEL,
  bsAUsd,
  calcularMontoBs,
  dmyAIso,
  formatoBs,
  isoADmy,
  type EstadoPago,
  type MonedaPago,
} from "@/lib/compras/formato";
import {
  crearCompraAction,
  editarCompraAction,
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
  ivaPct: number; // 0 o 1600
};

type ModoBusqueda = "todos" | "codigo" | "nombre" | "categoria";

const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-3 text-[15px] text-ink outline-none focus:ring-2 focus:ring-cyan disabled:bg-canvas disabled:text-ash lg:h-10 lg:text-[14px]";
const campoCompacto =
  "h-10 w-full rounded-md border border-line-strong bg-card px-2.5 text-[14px] text-ink outline-none focus:ring-2 focus:ring-cyan";

function numATexto(n: number, dec?: number) {
  if (!n) return "";
  const s = dec !== undefined ? n.toFixed(dec) : String(n);
  return s.replace(".", ",");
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
}: {
  productos: ProductoCatalogoCompra[];
  categorias: SimpleRef[];
  almacenes: SimpleRef[];
  proveedoresIniciales: ProveedorCatalogo[];
  fechaHoyDmy: string;
  fechaRegistroTexto: string;
  numeroSugerido: string;
  edicion?: CompraInicialEdicion;
}) {
  const router = useRouter();
  const esEdicion = Boolean(edicion);
  const almacenDefecto =
    edicion?.almacenId ??
    almacenes.find((a) => a.id === "principal")?.id ??
    almacenes[0]?.id ??
    "principal";

  // En móvil (< lg) se usa wizard de 3 pasos; en PC (lg+) las 3 secciones se ven juntas en 1 pantalla
  const [paso, setPaso] = useState<1 | 2 | 3>(1);

  const [proveedores, setProveedores] = useState<ProveedorCatalogo[]>(proveedoresIniciales);

  // SECCIÓN 1 — ENCABEZADO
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
  const [modoProvManual, setModoProvManual] = useState(
    Boolean(edicion && !provInicial && edicion.proveedorNombre)
  );
  const [proveedorNombreManual, setProveedorNombreManual] = useState(
    edicion?.proveedorNombre ?? ""
  );
  const [proveedorRifManual, setProveedorRifManual] = useState(
    edicion?.proveedorRif ?? ""
  );
  const [errorProv, setErrorProv] = useState("");
  const [modalProvAbierto, setModalProvAbierto] = useState(false);
  const [qProv, setQProv] = useState("");

  const [creandoProv, setCreandoProv] = useState(false);
  const [nuevoProvCod, setNuevoProvCod] = useState("");
  const [nuevoProvNom, setNuevoProvNom] = useState("");
  const [nuevoProvRif, setNuevoProvRif] = useState("");
  const [nuevoProvTel, setNuevoProvTel] = useState("");
  const [nuevoProvDir, setNuevoProvDir] = useState("");
  const [guardandoProv, setGuardandoProv] = useState(false);
  const [errorNuevoProv, setErrorNuevoProv] = useState("");

  // SECCIÓN 2 — CAPTURA RÁPIDA + RENGLONES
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
  const codigoRef = useRef<HTMLInputElement>(null);
  const cantidadRef = useRef<HTMLInputElement>(null);
  const costoRef = useRef<HTMLInputElement>(null);

  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const [qBuscador, setQBuscador] = useState("");
  const [modoBuscador, setModoBuscador] = useState<ModoBusqueda>("todos");
  const [catBuscador, setCatBuscador] = useState("");

  const [mostrarAjustesTotales, setMostrarAjustesTotales] = useState(
    Boolean(edicion && (edicion.descuentoPct > 0 || edicion.recargoMonto > 0))
  );
  const [descuentoPctTexto, setDescuentoPctTexto] = useState(
    edicion && edicion.descuentoPct > 0 ? numATexto(edicion.descuentoPct / 100) : ""
  );
  const [recargoMontoTexto, setRecargoMontoTexto] = useState(
    edicion && edicion.recargoMonto > 0 ? numATexto(deDinero(edicion.recargoMonto)) : ""
  );

  // SECCIÓN 3 — PAGO MULTIMONEDA, OBSERVACIÓN Y ESTATUS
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

  // Cuando el estado es "pagado", sincroniza automáticamente el monto total en vivo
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
    const cantNum = leerNumero(capCantidad) ?? 0;
    if (cantNum <= 0) return { netoBase: 0, costoBase: 0 };
    const cantMil = aMilesimas(cantNum);
    const factor = capProd.empaqueFactor ?? 0;
    const netoBase =
      capEnEmpaques && factor > 0
        ? Math.round((cantMil * factor) / ESCALA_CANTIDAD)
        : cantMil;

    const costoNum = leerNumero(capCosto) ?? 0;
    let costoBase = aDinero(Math.max(0, costoNum));
    if (capEnEmpaques && capCostoPorEmpaque && factor > 0) {
      costoBase = Math.round((costoBase * ESCALA_CANTIDAD) / factor);
    }
    return { netoBase, costoBase };
  }, [capProd, capCantidad, capEnEmpaques, capCosto, capCostoPorEmpaque]);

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
      setErrorProv(`No existe proveedor con código "${q}". Usa Buscar o créalo rápido.`);
      return;
    }
    seleccionarProveedor(match);
  }

  function seleccionarProveedor(p: ProveedorCatalogo) {
    setProvSel(p);
    setCodigoProvInput(p.codigo);
    setModoProvManual(false);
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
  }

  function irAPaso2() {
    setErrorGeneral("");
    const nombreProvFinal = provSel ? provSel.nombre : proveedorNombreManual.trim();
    if (!nombreProvFinal) {
      setErrorGeneral("Selecciona un proveedor por código o escribe su nombre.");
      return;
    }
    if (!fechaTexto.trim()) {
      setErrorGeneral("Indica la fecha de la factura.");
      return;
    }
    setCapAlmacenId(almacenId);
    setPaso(2);
    setTimeout(() => codigoRef.current?.focus(), 60);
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
    setTimeout(() => {
      cantidadRef.current?.focus();
      cantidadRef.current?.select();
    }, 30);
  }

  function manejarEnterCodigo() {
    const q = capCodigo.trim().toUpperCase();
    setErrorCap("");
    if (!q) return;
    const match = productos.find((p) => p.codigo.toUpperCase() === q);
    if (!match) {
      setErrorCap(`No se encontró el código "${q}".`);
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
      setErrorCap("Escribe un código o toca la lupa para seleccionar un producto.");
      codigoRef.current?.focus();
      return;
    }
    const cantNum = leerNumero(capCantidad);
    if (cantNum == null || cantNum <= 0) {
      setErrorCap("Indica una cantidad mayor a cero.");
      cantidadRef.current?.focus();
      return;
    }
    const costoNum = capCosto.trim() ? leerNumero(capCosto) : 0;
    if (costoNum == null || costoNum < 0) {
      setErrorCap("El costo ingresado no es válido.");
      costoRef.current?.focus();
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
    setTimeout(() => codigoRef.current?.focus(), 30);
  }

  function quitarRenglon(uid: string) {
    setRenglones((prev) => prev.filter((r) => r.uid !== uid));
  }

  function irAPaso3() {
    setErrorGeneral("");
    if (renglones.length === 0) {
      setErrorGeneral("Agrega al menos un producto antes de continuar al pago.");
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
    const provNombreFinal = provSel ? provSel.nombre : proveedorNombreManual.trim();
    if (!provNombreFinal) {
      setErrorGeneral("Selecciona un proveedor por código o escribe su nombre.");
      return;
    }
    if (renglones.length === 0) {
      setErrorGeneral("Agrega al menos un producto a la compra.");
      return;
    }
    const provRifFinal = provSel ? provSel.rif : proveedorRifManual.trim() || null;

    setGuardando(procesar ? "procesar" : "pendiente");
    const payload = {
      numero,
      numeroFactura: numeroFactura.trim() || null,
      fechaTexto,
      fechaEntregaTexto: null,
      condicionPago,
      proveedorId: provSel?.id ?? null,
      proveedorCodigo: provSel?.codigo ?? (codigoProvInput.trim() || null),
      proveedorRif: provRifFinal,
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

  const nombreProvResumen = provSel?.nombre || proveedorNombreManual || "Sin proveedor";

  const bloqueTotalizados = (
    <section className="rounded-[12px] border border-line bg-card p-4 shadow-card">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ash">
          Totalizados y cierre
        </p>
        <button
          type="button"
          onClick={() => setMostrarAjustesTotales(!mostrarAjustesTotales)}
          className="text-[11.5px] font-medium text-cyan-edge"
        >
          {mostrarAjustesTotales ? "Ocultar desc./flete" : "+ Desc. global / Flete"}
        </button>
      </div>

      {mostrarAjustesTotales && (
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11.5px] text-warm">Desc. global (%)</label>
            <input
              inputMode="decimal"
              value={descuentoPctTexto}
              onChange={(e) => setDescuentoPctTexto(e.target.value)}
              placeholder="0"
              className={campoCompacto}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] text-warm">Recargo / Flete ($)</label>
            <input
              inputMode="decimal"
              value={recargoMontoTexto}
              onChange={(e) => setRecargoMontoTexto(e.target.value)}
              placeholder="0,00"
              className={campoCompacto}
            />
          </div>
        </div>
      )}

      <dl className="mt-2.5 space-y-1.5 text-[13.5px]">
        <div className="flex justify-between">
          <dt>Subtotal</dt>
          <dd className="text-ink">{formatoDinero(resumenTotales.subtotal)}</dd>
        </div>
        {resumenTotales.descuentoMonto > 0 && (
          <div className="flex justify-between">
            <dt>Descuento ({descGlobalNum}%)</dt>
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
        <div className="flex items-baseline justify-between border-t border-line pt-2 font-semibold text-ink">
          <dt>Total USD</dt>
          <dd className="font-display text-xl">{formatoDinero(resumenTotales.total)}</dd>
        </div>
        {tasaCambio > 0 && (
          <div className="flex items-baseline justify-between font-medium text-cyan-edge">
            <dt className="text-[13px]">Total Bs (Tasa {tasaCambioTexto})</dt>
            <dd className="font-display text-base">
              {formatoBs(resumenTotales.montoBs)}
            </dd>
          </div>
        )}
      </dl>

      {/* Botones de cierre integrados en PC (en móvil van en Paso 3) */}
      <div className="mt-4 hidden space-y-2 border-t border-line pt-3.5 lg:block">
        {errorGeneral && (
          <p role="alert" className="rounded-md border border-line-strong bg-canvas px-3 py-2 text-[12.5px] text-ink">
            {errorGeneral}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={guardando !== null}
            onClick={() => guardar(true)}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-cyan-edge bg-cyan px-4 text-[13px] font-medium text-white disabled:opacity-60"
          >
            <CheckCircle2 size={16} />
            {guardando === "procesar"
              ? "Guardando…"
              : esEdicion
                ? "Guardar cambios"
                : "Confirmar compra"}
          </button>
          <button
            type="button"
            disabled={guardando !== null}
            onClick={() => guardar(false)}
            className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-line-strong bg-card px-4 text-[13px] font-medium text-ink disabled:opacity-60"
          >
            <Clock size={15} />
            {guardando === "pendiente" ? "Guardando…" : "Guardar pendiente"}
          </button>
          {!esEdicion && (
            !confirmandoBorrar ? (
              <button
                type="button"
                onClick={() => setConfirmandoBorrar(true)}
                className="h-10 rounded-full border border-line bg-canvas px-3.5 text-[12.5px] text-warm hover:text-ink"
              >
                Borrar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => router.push("/compras")}
                className="h-10 rounded-full bg-soot px-3.5 text-[12.5px] font-medium text-white"
              >
                ¿Descartar? Sí
              </button>
            )
          )}
        </div>
      </div>
    </section>
  );

  return (
    <div className="pb-12 lg:space-y-4 lg:pb-8">
      {/* BARRA SUPERIOR MÓVIL (< lg) */}
      <div className="mb-3 flex items-center justify-between gap-2 lg:hidden">
        {paso === 1 ? (
          <Link
            href="/compras"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-[12.5px] font-medium text-ink"
          >
            <ArrowLeft size={14} />
            Volver a Compras
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => setPaso(paso === 3 ? 2 : 1)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-card px-3 text-[12.5px] font-medium text-ink"
          >
            <ArrowLeft size={14} />
            {paso === 2 ? "Encabezado" : "Productos"}
          </button>
        )}

        <span className="rounded-full bg-wash px-3 py-1 text-[12px] font-medium text-cyan-edge">
          {esEdicion ? `Editando · ${numero}` : `Paso ${paso} de 3 · ${numero}`}
        </span>
      </div>

      {/* BARRA SUPERIOR PC (lg+) */}
      <div className="hidden items-center justify-between gap-3 lg:flex">
        <div className="flex items-center gap-3">
          <Link
            href="/compras"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-[13px] font-medium text-ink hover:border-line-strong"
          >
            <ArrowLeft size={15} />
            Volver a Compras
          </Link>
          <h2 className="font-display text-2xl tracking-[-0.02em] text-ink">
            {esEdicion ? "Editar compra" : "Nueva compra"}
          </h2>
          <span className="rounded-full border border-line bg-card px-3 py-0.5 font-mono text-[12.5px] font-medium text-ink">
            {numero}
          </span>
        </div>

        <span className="rounded-full border border-line bg-card px-3.5 py-1 text-[12.5px] font-medium text-ink">
          {tasaCambio > 0 ? `Tasa: Bs ${tasaCambioTexto}/$` : "Tasa del día sin cargar"}
        </span>
      </div>

      {/* ================================================================ */}
      {/* SECCIÓN 1: ENCABEZADO Y PROVEEDOR (Paso 1 móvil / siempre en PC) */}
      {/* ================================================================ */}
      <div className={paso === 1 ? "space-y-3" : "hidden space-y-3 lg:block"}>
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <h2 className="font-display text-2xl tracking-[-0.02em] text-ink">
            {esEdicion ? "Editar compra" : "Nueva compra"}
          </h2>
          <span className="rounded-full border border-line bg-card px-3 py-0.5 font-mono text-[12px] font-medium text-ink">
            {numero}
          </span>
        </div>

        {/* Tarjeta unificada en PC / tarjetas limpias en móvil */}
        <section className="rounded-[12px] border border-line bg-card p-4 shadow-card">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ash">
              1 · Encabezado y proveedor
            </p>
            <button
              type="button"
              onClick={() => {
                setModoProvManual(!modoProvManual);
                setErrorProv("");
              }}
              className="text-[11.5px] font-medium text-cyan-edge"
            >
              {modoProvManual ? "Usar código proveedor" : "Escribir proveedor manual"}
            </button>
          </div>

          {/* Fila A: Datos de factura (2 cols móvil, 6 cols PC) */}
          <div className="mt-2.5 grid grid-cols-2 gap-2.5 lg:grid-cols-6">
            <div className="rounded-lg border border-line bg-canvas/70 px-3 py-1.5">
              <span className="block text-[11px] text-ash">Correlativo</span>
              <span className="font-mono text-[14px] font-semibold text-ink">
                {numero}
              </span>
            </div>

            <div className="rounded-lg border border-line-strong bg-card px-3 py-1.5 focus-within:ring-2 focus-within:ring-cyan">
              <label htmlFor="in-num-factura" className="block text-[11px] text-ash">
                Nº Factura Prov.
              </label>
              <input
                id="in-num-factura"
                value={numeroFactura}
                onChange={(e) => setNumeroFactura(e.target.value)}
                placeholder="00-048291"
                className="w-full bg-transparent text-[14px] font-medium uppercase text-ink outline-none placeholder:font-normal placeholder:text-ash"
              />
            </div>

            <div className="rounded-lg border border-line-strong bg-card px-3 py-1.5 focus-within:ring-2 focus-within:ring-cyan">
              <label htmlFor="in-fecha-fac" className="block text-[11px] text-ash">
                Fecha factura <span className="text-[10px]">(2× clic)</span>
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="in-fecha-fac"
                  value={fechaTexto}
                  onChange={(e) => setFechaTexto(e.target.value)}
                  onDoubleClick={abrirCalendario}
                  placeholder="DD/MM/AAAA"
                  className="w-full bg-transparent text-[14px] font-medium text-ink outline-none"
                />
                <input
                  ref={fechaNativeRef}
                  type="date"
                  value={dmyAIso(fechaTexto)}
                  onChange={(e) => {
                    if (e.target.value) setFechaTexto(isoADmy(e.target.value));
                  }}
                  className="sr-only"
                  tabIndex={-1}
                />
                <button
                  type="button"
                  onClick={abrirCalendario}
                  aria-label="Abrir calendario"
                  className="shrink-0 rounded p-0.5 text-warm hover:text-ink"
                >
                  <Calendar size={14} />
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-canvas/70 px-3 py-1.5">
              <span className="block text-[11px] text-ash">Fecha registro</span>
              <span className="text-[13px] font-medium text-warm">
                {fechaRegistroTexto}
              </span>
            </div>

            <div className="rounded-lg border border-line-strong bg-card px-3 py-1.5 focus-within:ring-2 focus-within:ring-cyan">
              <label htmlFor="in-tasa" className="block text-[11px] text-ash">
                Tasa del día (Bs/$)
              </label>
              <input
                id="in-tasa"
                inputMode="decimal"
                value={tasaCambioTexto}
                onChange={(e) => setTasaCambioTexto(e.target.value)}
                placeholder="54,80"
                className="w-full bg-transparent text-[14px] font-semibold text-ink outline-none placeholder:font-normal placeholder:text-ash"
              />
            </div>

            <div className="rounded-lg border border-line-strong bg-card px-3 py-1.5">
              <label htmlFor="in-almacen" className="block text-[11px] text-ash">
                Almacén
              </label>
              <select
                id="in-almacen"
                value={almacenId}
                onChange={(e) => {
                  setAlmacenId(e.target.value);
                  setCapAlmacenId(e.target.value);
                }}
                className="w-full bg-transparent text-[14px] font-medium text-ink outline-none"
              >
                {almacenes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Fila B: Proveedor + Condición + Nota (apilada en móvil, 1 línea en PC) */}
          <div className="mt-3 grid grid-cols-1 gap-2.5 lg:grid-cols-12 lg:items-end">
            {!modoProvManual ? (
              <>
                <div className="lg:col-span-3">
                  <label className="mb-1 block text-[11.5px] text-warm">
                    Código proveedor
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      value={codigoProvInput}
                      onChange={(e) => {
                        setCodigoProvInput(e.target.value);
                        if (errorProv) setErrorProv("");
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
                          codigoProvInput.trim().toUpperCase() !== provSel?.codigo
                        ) {
                          aplicarProveedorPorCodigo(codigoProvInput);
                        }
                      }}
                      placeholder="PROV-01"
                      className="h-10 flex-1 rounded-md border border-line-strong bg-card px-3 font-mono text-[14px] uppercase text-ink outline-none focus:ring-2 focus:ring-cyan placeholder:font-sans placeholder:normal-case placeholder:text-warm"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setQProv("");
                        setCreandoProv(false);
                        setModalProvAbierto(true);
                      }}
                      className="flex h-10 shrink-0 items-center gap-1 rounded-md border border-cyan-edge bg-cyan px-3 text-[12.5px] font-medium text-white"
                    >
                      <Search size={15} />
                      <span className="lg:hidden">Buscar</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-4">
                  <span className="mb-1 hidden text-[11.5px] text-warm lg:block">
                    Empresa autocompletada
                  </span>
                  {provSel ? (
                    <div className="flex min-h-10 items-center justify-between gap-2 rounded-md border border-line bg-canvas px-3 py-1.5">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-ink">
                          {provSel.nombre}
                        </p>
                        <p className="truncate text-[11.5px] text-warm">
                          {provSel.rif ? `RIF: ${provSel.rif}` : "Sin RIF"}
                          {provSel.telefono ? ` · ${provSel.telefono}` : ""}
                          {provSel.direccion ? ` · ${provSel.direccion}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProvSel(null);
                          setCodigoProvInput("");
                        }}
                        aria-label="Quitar proveedor"
                        className="shrink-0 text-ash hover:text-ink"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <div className="flex h-10 items-center rounded-md border border-dashed border-line-strong bg-canvas/60 px-3 text-[12px] text-ash">
                      Escribe código + Enter o busca con la lupa
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="lg:col-span-4">
                  <label className="mb-1 block text-[11.5px] text-warm">Proveedor</label>
                  <input
                    value={proveedorNombreManual}
                    onChange={(e) => {
                      setProveedorNombreManual(e.target.value);
                      setProvSel(null);
                    }}
                    placeholder="Nombre o razón social"
                    className={campoCompacto}
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className="mb-1 block text-[11.5px] text-warm">RIF (opcional)</label>
                  <input
                    value={proveedorRifManual}
                    onChange={(e) => setProveedorRifManual(e.target.value)}
                    placeholder="J-40574145-7"
                    className={`${campoCompacto} uppercase`}
                  />
                </div>
              </>
            )}

            <div className="lg:col-span-2">
              <span className="mb-1 block text-[11.5px] text-warm">Condición</span>
              <div className="grid h-10 grid-cols-2 rounded-md border border-line bg-canvas p-0.5 text-[12px] font-medium">
                <button
                  type="button"
                  onClick={() => setCondicionPago("contado")}
                  className={`rounded ${
                    condicionPago === "contado" ? "bg-soot text-white" : "text-warm"
                  }`}
                >
                  Contado
                </button>
                <button
                  type="button"
                  onClick={() => setCondicionPago("credito")}
                  className={`rounded ${
                    condicionPago === "credito" ? "bg-soot text-white" : "text-warm"
                  }`}
                >
                  Crédito
                </button>
              </div>
            </div>

            <div className="lg:col-span-3">
              <label htmlFor="in-nota-enc" className="mb-1 block text-[11.5px] text-warm">
                Nota de factura <span className="text-ash">(opcional)</span>
              </label>
              <input
                id="in-nota-enc"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Observaciones..."
                className={campoCompacto}
              />
            </div>
          </div>

          {errorProv && <p className="mt-2 text-[12px] text-ink">{errorProv}</p>}
        </section>

        {errorGeneral && (
          <p role="alert" className="rounded-md border border-line-strong bg-card px-3 py-2 text-[13px] text-ink lg:hidden">
            {errorGeneral}
          </p>
        )}

        <button
          type="button"
          onClick={irAPaso2}
          className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan font-medium text-white shadow-card lg:hidden"
        >
          Siguiente: Agregar productos
          <ArrowRight size={17} />
        </button>
      </div>

      {/* ================================================================ */}
      {/* SECCIÓN 2: CAPTURA RÁPIDA (1 RENGLÓN EN PC) + LISTA DE ARTÍCULOS */}
      {/* ================================================================ */}
      <div className={paso === 2 ? "space-y-3" : "hidden space-y-3 lg:block"}>
        <div className="flex items-baseline justify-between gap-2 lg:hidden">
          <h2 className="font-display text-2xl tracking-[-0.02em] text-ink">
            Agregar productos
          </h2>
          <span className="truncate text-[12px] text-warm">{nombreProvResumen}</span>
        </div>

        {/* CUADRO CAPTURA RÁPIDA + TABLA DE RENGLONES (unificada estilo Profit Plus en PC) */}
        <section className="rounded-[12px] border-2 border-cyan/50 bg-card p-3.5 shadow-card lg:p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">
              2 · Captura rápida (1 renglón · foco automático)
            </p>
            <span className="hidden text-[11.5px] text-ash lg:inline">
              Código + Enter → Cantidad → Costo + Enter (regresa a Código)
            </span>
          </div>

          {/* 1 RENGLÓN HORIZONTAL EN PC (grid-cols-12) / 2 FILAS EN MÓVIL */}
          <div className="mt-2.5 grid grid-cols-12 items-end gap-2">
            {/* Código + Lupa */}
            <div className="col-span-8 lg:col-span-2">
              <label htmlFor="cap-codigo" className="mb-1 block text-[11px] text-warm">
                Código
              </label>
              <div className="flex gap-1.5">
                <input
                  id="cap-codigo"
                  ref={codigoRef}
                  value={capCodigo}
                  onChange={(e) => {
                    setCapCodigo(e.target.value);
                    if (errorCap) setErrorCap("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      manejarEnterCodigo();
                    }
                  }}
                  placeholder="HAR-01"
                  className="h-10 w-full rounded-md border border-line-strong bg-card px-2.5 font-mono text-[14px] uppercase text-ink outline-none focus:ring-2 focus:ring-cyan"
                />
                <button
                  type="button"
                  onClick={() => {
                    setQBuscador("");
                    setBuscadorAbierto(true);
                  }}
                  aria-label="Buscar producto con lupa"
                  className="grid size-10 shrink-0 place-items-center rounded-md border border-cyan-edge bg-cyan text-white"
                >
                  <Search size={16} />
                </button>
              </div>
            </div>

            {/* Cantidad (en móvil a la derecha del código; en PC col 5) */}
            <div className="col-span-4 lg:order-3 lg:col-span-1">
              <label htmlFor="cap-cantidad" className="mb-1 block text-[11px] text-warm">
                Cantidad
              </label>
              <input
                id="cap-cantidad"
                ref={cantidadRef}
                inputMode="decimal"
                value={capCantidad}
                onChange={(e) => setCapCantidad(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    costoRef.current?.focus();
                    costoRef.current?.select();
                  }
                }}
                placeholder="0"
                className="h-10 w-full rounded-md border border-line-strong bg-card px-2.5 text-[14px] font-semibold text-ink outline-none focus:ring-2 focus:ring-cyan"
              />
            </div>

            {/* Producto detectado */}
            <div className="col-span-12 lg:order-2 lg:col-span-3">
              <span className="mb-1 hidden text-[11px] text-warm lg:block">Producto</span>
              <div className="flex h-10 items-center truncate rounded-md border border-line bg-canvas/80 px-2.5 text-[12.5px] font-medium text-ink">
                <span className="truncate">
                  {capProd
                    ? `${capProd.nombre} (Stock: ${formatoCantidad(capProd.stockTotal, capProd.medida)})`
                    : "Escribe código + Enter o busca con 🔍"}
                </span>
              </div>
            </div>

            {/* Magnitud */}
            <div className="col-span-5 lg:order-4 lg:col-span-2">
              <label htmlFor="cap-magnitud" className="mb-1 block text-[11px] text-warm">
                Magnitud
              </label>
              <select
                id="cap-magnitud"
                disabled={!capProd}
                value={capEnEmpaques ? "bulto" : "base"}
                onChange={(e) => {
                  const esBulto = e.target.value === "bulto";
                  setCapEnEmpaques(esBulto);
                  setCapCostoPorEmpaque(esBulto);
                }}
                className="h-10 w-full rounded-md border border-line-strong bg-card px-2 text-[13px] font-medium text-ink outline-none disabled:bg-canvas disabled:text-ash"
              >
                <option value="base">
                  {capProd?.medida === "peso" ? "Kilos (kg)" : "Unidades (und)"}
                </option>
                {capProd?.empaqueFactor && capProd.empaqueFactor > 0 && (
                  <option value="bulto">
                    {capProd.empaqueNombre || "Bulto"} (×{deMilesimas(capProd.empaqueFactor)})
                  </option>
                )}
              </select>
            </div>

            {/* Columna NETO (equivalente en unidades/kg) */}
            <div className="col-span-3 lg:order-5 lg:col-span-1">
              <span className="mb-1 block text-[11px] font-medium text-cyan-edge">Neto</span>
              <div className="flex h-10 items-center justify-center rounded-md bg-wash/75 px-1.5 text-center text-[12px] font-semibold text-ink">
                {capProd && previewCaptura && previewCaptura.netoBase > 0
                  ? formatoCantidad(previewCaptura.netoBase, capProd.medida)
                  : "—"}
              </div>
            </div>

            {/* Costo $ */}
            <div className="col-span-4 lg:order-6 lg:col-span-1">
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="cap-costo" className="text-[11px] text-warm">
                  Costo $
                </label>
                {capProd && capEnEmpaques && (
                  <button
                    type="button"
                    onClick={() => setCapCostoPorEmpaque(!capCostoPorEmpaque)}
                    className="text-[10px] font-medium text-cyan-edge"
                  >
                    /{capCostoPorEmpaque ? "bto" : capProd.medida === "peso" ? "kg" : "und"}
                  </button>
                )}
              </div>
              <input
                id="cap-costo"
                ref={costoRef}
                inputMode="decimal"
                value={capCosto}
                onChange={(e) => setCapCosto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    agregarRenglonDesdeCaptura();
                  }
                }}
                placeholder="0,00"
                className={campoCompacto}
              />
            </div>

            {/* IVA + Botón Agregar */}
            <div className="col-span-12 flex items-center gap-1.5 lg:order-7 lg:col-span-2">
              <button
                type="button"
                onClick={() => setCapIvaPct(capIvaPct === 1600 ? 0 : 1600)}
                className={`h-10 shrink-0 rounded-md px-2.5 text-[12px] font-medium ${
                  capIvaPct === 1600
                    ? "bg-wash text-cyan-edge"
                    : "border border-line bg-canvas text-warm"
                }`}
              >
                {capIvaPct === 1600 ? "16%" : "0%"}
              </button>
              <button
                type="button"
                onClick={agregarRenglonDesdeCaptura}
                className="flex h-10 flex-1 items-center justify-center gap-1 rounded-full bg-soot px-3 text-[12.5px] font-medium text-white"
              >
                <Plus size={15} />
                Agregar
              </button>
            </div>
          </div>

          {/* Opciones secundarias del renglón (Desc% y Almacén) */}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
            <label className="inline-flex items-center gap-1.5 text-warm">
              % Desc:
              <input
                inputMode="decimal"
                value={capDescPct}
                onChange={(e) => setCapDescPct(e.target.value)}
                placeholder="0"
                className="h-7 w-14 rounded border border-line bg-canvas px-2 text-center text-[12px] text-ink outline-none focus:bg-card focus:ring-1 focus:ring-cyan"
              />
            </label>
            {almacenes.length > 1 && (
              <label className="inline-flex items-center gap-1.5 text-warm">
                Almacén:
                <select
                  value={capAlmacenId}
                  onChange={(e) => setCapAlmacenId(e.target.value)}
                  className="h-7 rounded border border-line bg-canvas px-2 text-[12px] text-ink outline-none"
                >
                  {almacenes.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {errorCap && <span className="font-medium text-ink">{errorCap}</span>}
          </div>

          {/* TABLA ANCHA DE RENGLONES DENTRO DE LA MISMA SECCIÓN EN PC */}
          <div className="mt-3 hidden border-t border-line pt-3 lg:block">
            {renglones.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-ash">
                Aún no hay productos en esta factura. Escribe un código arriba o toca 🔍 para agregar el primero.
              </p>
            ) : (
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-line bg-canvas text-[11px] uppercase tracking-[0.04em] text-ash">
                  <tr>
                    <th className="px-2.5 py-2 font-medium">#</th>
                    <th className="px-2.5 py-2 font-medium">Código</th>
                    <th className="px-2.5 py-2 font-medium">Producto</th>
                    <th className="px-2.5 py-2 text-right font-medium">Ingresado</th>
                    <th className="px-2.5 py-2 text-right font-medium text-cyan-edge">
                      Neto (stock)
                    </th>
                    <th className="px-2.5 py-2 text-right font-medium">Costo u.</th>
                    <th className="px-2.5 py-2 text-right font-medium">IVA</th>
                    <th className="px-2.5 py-2 text-right font-medium">Subtotal $</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {renglones.map((r, idx) => {
                    const calc = calcularRenglon(r, descGlobalPct);
                    const p = r.producto;
                    const magTexto = r.enEmpaques
                      ? `${r.cantidadTexto} ${(p.empaqueNombre || "bulto").toLowerCase()}s`
                      : formatoCantidad(calc.cantidadBase, p.medida);
                    return (
                      <tr key={r.uid} className="hover:bg-canvas/60">
                        <td className="px-2.5 py-2.5 text-ash">{idx + 1}</td>
                        <td className="px-2.5 py-2.5 font-mono text-[12px] font-medium text-ink">
                          {p.codigo}
                        </td>
                        <td className="px-2.5 py-2.5 font-medium text-ink">{p.nombre}</td>
                        <td className="px-2.5 py-2.5 text-right text-warm">{magTexto}</td>
                        <td className="px-2.5 py-2.5 text-right">
                          <span className="rounded-full bg-wash/75 px-2.5 py-0.5 text-[12px] font-semibold text-ink">
                            {formatoCantidad(calc.cantidadBase, p.medida)}
                          </span>
                        </td>
                        <td className="px-2.5 py-2.5 text-right text-ink">
                          {formatoDinero(calc.costoUnitario)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right text-warm">
                          {r.ivaPct > 0 ? "16%" : "0%"}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-semibold text-ink">
                          {formatoDinero(calc.neto)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => quitarRenglon(r.uid)}
                            aria-label={`Quitar ${p.nombre}`}
                            className="text-ash hover:text-ink"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* LISTA DE PRODUCTOS MÓVIL (< lg) */}
        <section className="rounded-[12px] border border-line bg-card p-3.5 shadow-card lg:hidden">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ash">
              Productos en factura ({renglones.length})
            </p>
            <span className="text-[11px] text-ash">Neto = unidades al stock</span>
          </div>

          {renglones.length === 0 ? (
            <div className="mt-2.5 rounded-[10px] border border-dashed border-line-strong bg-canvas px-4 py-6 text-center">
              <Package size={20} className="mx-auto text-ash" />
              <p className="mt-1.5 text-[13px] text-ink">Aún no has agregado artículos</p>
              <p className="text-[12px] text-warm">
                Agrega el primer producto desde el cuadro superior.
              </p>
            </div>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {renglones.map((r, idx) => {
                const calc = calcularRenglon(r, descGlobalPct);
                const p = r.producto;
                const magTexto = r.enEmpaques
                  ? `${r.cantidadTexto} ${(p.empaqueNombre || "bulto").toLowerCase()}s`
                  : formatoCantidad(calc.cantidadBase, p.medida);
                return (
                  <li key={r.uid} className="flex items-start justify-between gap-2 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13.5px] font-medium leading-snug text-ink">
                        #{idx + 1} {p.nombre}{" "}
                        <span className="font-mono text-[11.5px] font-normal text-ash">
                          ({p.codigo})
                        </span>
                      </p>
                      <p className="mt-0.5 text-[12px] text-warm">
                        {magTexto} ·{" "}
                        <span className="font-medium text-cyan-edge">
                          Neto: {formatoCantidad(calc.cantidadBase, p.medida)}
                        </span>{" "}
                        · {formatoDinero(calc.costoUnitario)}/
                        {p.medida === "peso" ? "kg" : "und"}
                        {r.ivaPct > 0 ? " · IVA 16%" : " · Ex."}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-medium text-ink">
                        {formatoDinero(calc.neto)}
                      </span>
                      <button
                        type="button"
                        onClick={() => quitarRenglon(r.uid)}
                        aria-label={`Quitar ${p.nombre}`}
                        className="grid size-7 place-items-center rounded-full border border-line text-ash hover:text-ink"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Totalizados solo en móvil Paso 2 (en PC se muestra en la grilla inferior junto al pago) */}
        <div className="lg:hidden">{bloqueTotalizados}</div>

        {errorGeneral && (
          <p role="alert" className="rounded-md border border-line-strong bg-card px-3 py-2 text-[13px] text-ink lg:hidden">
            {errorGeneral}
          </p>
        )}

        <button
          type="button"
          onClick={irAPaso3}
          className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan font-medium text-white shadow-card lg:hidden"
        >
          Continuar a pago y cierre
          <ArrowRight size={17} />
        </button>
      </div>

      {/* ================================================================ */}
      {/* SECCIÓN 3: PAGO MULTIMONEDA + TOTALIZADOS Y CIERRE               */}
      {/* (Paso 3 en móvil / 2 columnas lado a lado en PC)                 */}
      {/* ================================================================ */}
      <div
        className={
          paso === 3
            ? "space-y-3 lg:grid lg:grid-cols-12 lg:items-start lg:gap-4 lg:space-y-0"
            : "hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-4"
        }
      >
        <h2 className="font-display text-2xl tracking-[-0.02em] text-ink lg:hidden">
          Pago y estatus
        </h2>

        {/* Resumen compacto solo móvil en Paso 3 */}
        <section className="rounded-[12px] border border-line bg-card p-4 shadow-card lg:hidden">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ash">
            Resumen de factura
          </p>
          <p className="mt-1.5 font-medium text-ink">{nombreProvResumen}</p>
          <p className="text-[12.5px] text-warm">
            {numero}
            {numeroFactura ? ` · Fact. ${numeroFactura.toUpperCase()}` : ""}
            {` · ${fechaTexto}`}
            {` · ${renglones.length} ${renglones.length === 1 ? "art." : "arts."}`}
          </p>
          <div className="mt-3 flex items-baseline justify-between border-t border-line pt-2.5">
            <span className="font-display text-2xl text-ink">
              {formatoDinero(resumenTotales.total)}
            </span>
            {tasaCambio > 0 ? (
              <div className="text-right">
                <p className="font-display text-lg text-cyan-edge">
                  {formatoBs(resumenTotales.montoBs)}
                </p>
                <p className="text-[11px] text-ash">Tasa Bs {tasaCambioTexto}</p>
              </div>
            ) : (
              <span className="text-[12px] text-ash">Sin tasa Bs cargada</span>
            )}
          </div>
        </section>

        {/* Columna izquierda PC (7 cols): Pago multimoneda + Observación */}
        <section className="rounded-[12px] border border-line bg-card p-4 shadow-card lg:col-span-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ash">
            3 · Pago multimoneda y observación
          </p>

          {/* 4 monedas: 2x2 móvil, 4 en línea PC */}
          <div className="mt-2.5 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {(["USD", "VES", "EUR", "USDT"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => cambiarMoneda(m)}
                className={`h-9 rounded-full border text-[12.5px] font-medium ${
                  monedaPago === m
                    ? "border-cyan-edge bg-soot text-white"
                    : "border-line-strong bg-card text-ink hover:bg-canvas"
                }`}
              >
                {MONEDAS_LABEL[m]}
              </button>
            ))}
          </div>

          {/* Estado de pago + Monto pagado + Saldo */}
          <div className="mt-3 grid grid-cols-1 gap-2.5 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-5">
              <span className="mb-1 block text-[11.5px] text-warm">Estado del pago</span>
              <div className="grid h-10 grid-cols-3 rounded-full border border-line bg-canvas p-0.5 text-[12px] font-medium">
                {(
                  [
                    { clave: "pagado", label: "Pagado" },
                    { clave: "abonado", label: "Abonado" },
                    { clave: "pendiente", label: "Crédito" },
                  ] as const
                ).map((op) => (
                  <button
                    key={op.clave}
                    type="button"
                    onClick={() => cambiarEstadoPago(op.clave)}
                    className={`rounded-full ${
                      estadoPago === op.clave ? "bg-soot text-white" : "text-warm"
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 lg:col-span-7">
              <div>
                <label htmlFor="in-monto-pagado" className="mb-1 block text-[11.5px] text-warm">
                  {estadoPago === "abonado" ? "Abonado" : "Pagado"} (
                  {monedaPago === "VES" ? "Bs" : monedaPago})
                </label>
                <input
                  id="in-monto-pagado"
                  inputMode="decimal"
                  disabled={estadoPago === "pendiente" || (estadoPago === "pagado" && monedaPago !== "EUR")}
                  value={montoPagadoMostrado}
                  onChange={(e) => setMontoPagadoTexto(e.target.value)}
                  placeholder="0,00"
                  className={campo}
                />
              </div>

              <div>
                <span className="mb-1 block text-[11.5px] text-warm">Saldo pendiente</span>
                <div className="flex h-11 flex-col justify-center rounded-md border border-line bg-canvas px-3 lg:h-10">
                  <span className="font-display text-base leading-tight text-ink">
                    {formatoDinero(resumenPago.saldoUsd)}
                  </span>
                  {tasaCambio > 0 && resumenPago.saldoUsd > 0 && (
                    <span className="text-[10px] leading-tight text-ash">
                      {formatoBs(calcularMontoBs(resumenPago.saldoUsd, tasaCambio))}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {monedaPago === "EUR" && estadoPago === "abonado" && (
            <div className="mt-2.5">
              <label htmlFor="in-eur-usd" className="mb-1 block text-[11.5px] text-warm">
                Equivalente abonado en USD ($) <span className="text-ash">(opcional, para cuadrar saldo CxP)</span>
              </label>
              <input
                id="in-eur-usd"
                inputMode="decimal"
                value={equivalenteUsdTexto}
                onChange={(e) => setEquivalenteUsdTexto(e.target.value)}
                placeholder="Ej. 162,00 (si el euro equivale a $1,08)"
                className={campoCompacto}
              />
            </div>
          )}

          <div className="mt-3">
            <label htmlFor="in-obs-final" className="mb-1 block text-[11.5px] text-warm">
              Observación de la compra <span className="text-ash">(opcional)</span>
            </label>
            <textarea
              id="in-obs-final"
              rows={2}
              value={observacionFinal}
              onChange={(e) => setObservacionFinal(e.target.value)}
              placeholder="Ej. Abono inicial en divisas, saldo pendiente para el viernes..."
              className="w-full rounded-md border border-line-strong bg-card p-2.5 text-[13.5px] text-ink outline-none focus:ring-2 focus:ring-cyan"
            />
          </div>
        </section>

        {/* Columna derecha PC (5 cols): Totalizados y Cierre */}
        <div className="hidden lg:col-span-5 lg:block">{bloqueTotalizados}</div>

        {/* Botones de cierre móvil (Paso 3) */}
        <div className="space-y-2.5 pt-1 lg:hidden">
          {errorGeneral && (
            <p role="alert" className="rounded-md border border-line-strong bg-card px-3 py-2.5 text-[13px] text-ink">
              {errorGeneral}
            </p>
          )}
          <button
            type="button"
            disabled={guardando !== null}
            onClick={() => guardar(true)}
            className="flex h-[50px] w-full items-center justify-center gap-2 rounded-full border border-cyan-edge bg-cyan font-medium text-white disabled:opacity-60"
          >
            <CheckCircle2 size={18} />
            {guardando === "procesar"
              ? "Guardando…"
              : esEdicion
                ? "Guardar cambios confirmados"
                : "Confirmar compra (entra a stock)"}
          </button>

          <button
            type="button"
            disabled={guardando !== null}
            onClick={() => guardar(false)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-line-strong bg-card text-[13.5px] font-medium text-ink disabled:opacity-60"
          >
            <Clock size={16} />
            {guardando === "pendiente"
              ? "Guardando pendiente…"
              : "Guardar como pendiente"}
          </button>

          {!esEdicion &&
            (!confirmandoBorrar ? (
              <button
                type="button"
                disabled={guardando !== null}
                onClick={() => setConfirmandoBorrar(true)}
                className="h-11 w-full rounded-full border border-line bg-canvas text-[13.5px] font-medium text-warm hover:text-ink"
              >
                Borrar borrador
              </button>
            ) : (
              <div className="flex gap-2 rounded-full border border-line-strong bg-card p-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmandoBorrar(false)}
                  className="h-9 flex-1 rounded-full border border-line text-[13px] text-ink"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/compras")}
                  className="h-9 flex-1 rounded-full bg-soot text-[13px] font-medium text-white"
                >
                  Sí, descartar
                </button>
              </div>
            ))}
        </div>
      </div>

      {/* ================================================================ */}
      {/* MODAL BUSCADOR INTELIGENTE DE PRODUCTOS (LUPA + RADIO BUTTONS)   */}
      {/* ================================================================ */}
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
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[86dvh] max-w-md flex-col rounded-t-2xl border-t border-line bg-card transition-all duration-300 lg:inset-y-10 lg:h-auto lg:max-w-xl lg:rounded-2xl lg:border lg:shadow-float ${
          buscadorAbierto
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-full lg:translate-y-4 lg:opacity-0"
        }`}
      >
        <div className="border-b border-line px-4 pb-3 pt-2 lg:pt-4">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong lg:hidden" />
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-[20px] tracking-[-0.02em] text-ink">
                Buscar <span className="rounded bg-wash px-1.5 text-cyan-edge">producto</span>
              </h2>
              <p className="text-[11.5px] text-ash">
                1 clic selecciona el producto y salta directo a Cantidad
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBuscadorAbierto(false)}
              aria-label="Cerrar buscador"
              className="grid size-9 place-items-center rounded-full border border-line text-ink"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>

          <div className="mt-2.5 flex h-11 items-center gap-2 rounded-md border border-line-strong bg-canvas px-3 focus-within:bg-card focus-within:ring-2 focus-within:ring-cyan">
            <Search size={17} className="text-ash" />
            <input
              value={qBuscador}
              onChange={(e) => setQBuscador(e.target.value)}
              placeholder="Escribe para filtrar al instante…"
              className="h-full flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-warm"
            />
            {qBuscador && (
              <button type="button" onClick={() => setQBuscador("")} className="text-ash">
                <X size={15} />
              </button>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[12.5px] text-ink">
            <span className="text-[11.5px] text-ash">Buscar por:</span>
            {(
              [
                { clave: "todos", nombre: "Todos" },
                { clave: "codigo", nombre: "Código" },
                { clave: "nombre", nombre: "Nombre" },
                { clave: "categoria", nombre: "Categoría" },
              ] as const
            ).map((op) => (
              <label key={op.clave} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="modo-busqueda-prod"
                  value={op.clave}
                  checked={modoBuscador === op.clave}
                  onChange={() => setModoBuscador(op.clave)}
                  className="accent-cyan"
                />
                {op.nombre}
              </label>
            ))}
          </div>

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

        <ul className="flex-1 overflow-y-auto px-4 py-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {productosBuscador.map((p) => (
            <li key={p.id} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => {
                  setBuscadorAbierto(false);
                  cargarProductoEnCaptura(p);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-3 text-left hover:bg-canvas active:bg-wash/30"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{p.nombre}</p>
                  <p className="truncate text-[12px] text-warm">
                    <span className="font-mono font-medium text-ink">{p.codigo}</span>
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
                    <p className="text-[11.5px] text-cyan-edge">
                      {formatoDinero(p.costoPromedio)}
                    </p>
                  )}
                </div>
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

      {/* ================================================================ */}
      {/* MODAL BUSCADOR / ALTA RÁPIDA DE PROVEEDORES                      */}
      {/* ================================================================ */}
      <div
        onClick={() => !guardandoProv && setModalProvAbierto(false)}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/25 backdrop-blur-[3px] transition-opacity duration-300 ${
          modalProvAbierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label="Seleccionar proveedor"
        inert={!modalProvAbierto}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[84dvh] max-w-md flex-col rounded-t-2xl border-t border-line bg-card transition-all duration-300 lg:inset-y-12 lg:h-auto lg:max-w-lg lg:rounded-2xl lg:border lg:shadow-float ${
          modalProvAbierto
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-full lg:translate-y-4 lg:opacity-0"
        }`}
      >
        <div className="border-b border-line px-4 pb-3 pt-2 lg:pt-4">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong lg:hidden" />
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[20px] tracking-[-0.02em] text-ink">
              {creandoProv ? "Nuevo" : "Elegir"}{" "}
              <span className="rounded bg-wash px-1.5 text-cyan-edge">proveedor</span>
            </h2>
            <button
              type="button"
              onClick={() => setModalProvAbierto(false)}
              aria-label="Cerrar"
              className="grid size-9 place-items-center rounded-full border border-line text-ink"
            >
              <X size={18} strokeWidth={1.6} />
            </button>
          </div>

          {!creandoProv && (
            <div className="mt-2.5 flex gap-2">
              <div className="flex h-10 flex-1 items-center gap-2 rounded-md border border-line-strong bg-canvas px-3 focus-within:bg-card focus-within:ring-2 focus-within:ring-cyan">
                <Search size={16} className="text-ash" />
                <input
                  value={qProv}
                  onChange={(e) => setQProv(e.target.value)}
                  placeholder="Código, nombre o RIF…"
                  className="h-full flex-1 bg-transparent text-[14px] text-ink outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setNuevoProvCod(`PROV-${String(proveedores.length + 1).padStart(2, "0")}`);
                  setNuevoProvNom("");
                  setNuevoProvRif("");
                  setNuevoProvTel("");
                  setNuevoProvDir("");
                  setErrorNuevoProv("");
                  setCreandoProv(true);
                }}
                className="flex h-10 shrink-0 items-center gap-1 rounded-md border border-cyan-edge bg-cyan px-3 text-[12.5px] font-medium text-white"
              >
                <Plus size={15} />
                Nuevo
              </button>
            </div>
          )}
        </div>

        {!creandoProv ? (
          <ul className="flex-1 overflow-y-auto px-4 py-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {proveedoresFiltrados.map((p) => (
              <li key={p.id} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  onClick={() => {
                    seleccionarProveedor(p);
                    setModalProvAbierto(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-3 text-left hover:bg-canvas"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full border border-line bg-canvas text-ink">
                    <Building2 size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-ink">{p.nombre}</p>
                    <p className="truncate text-[12px] text-warm">
                      <span className="font-mono font-medium text-ink">{p.codigo}</span>
                      {p.rif ? ` · ${p.rif}` : ""}
                      {p.telefono ? ` · ${p.telefono}` : ""}
                    </p>
                  </div>
                </button>
              </li>
            ))}
            {proveedoresFiltrados.length === 0 && (
              <li className="py-10 text-center text-[13px] text-warm">
                No hay proveedores. Toca <b>+ Nuevo</b> para crear uno al instante.
              </li>
            )}
          </ul>
        ) : (
          <form
            onSubmit={guardarProveedorRapido}
            className="flex-1 overflow-y-auto px-4 py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">Código</label>
                <input
                  required
                  value={nuevoProvCod}
                  onChange={(e) => setNuevoProvCod(e.target.value)}
                  className={`${campoCompacto} uppercase`}
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">RIF</label>
                <input
                  value={nuevoProvRif}
                  onChange={(e) => setNuevoProvRif(e.target.value)}
                  placeholder="J-40128394-5"
                  className={`${campoCompacto} uppercase`}
                />
              </div>
            </div>

            <label className="mb-1 mt-2.5 block text-[12px] font-medium text-ink">
              Nombre / Razón social
            </label>
            <input
              required
              value={nuevoProvNom}
              onChange={(e) => setNuevoProvNom(e.target.value)}
              placeholder="Distribuidora Apak Caracas C.A."
              className={campoCompacto}
            />

            <label className="mb-1 mt-2.5 block text-[12px] font-medium text-ink">
              Teléfono
            </label>
            <input
              value={nuevoProvTel}
              onChange={(e) => setNuevoProvTel(e.target.value)}
              placeholder="0414-555-8210"
              className={campoCompacto}
            />

            <label className="mb-1 mt-2.5 block text-[12px] font-medium text-ink">
              Dirección
            </label>
            <input
              value={nuevoProvDir}
              onChange={(e) => setNuevoProvDir(e.target.value)}
              placeholder="Zona Industrial II, Galpón 14"
              className={campoCompacto}
            />

            {errorNuevoProv && (
              <p className="mt-2.5 rounded border border-line bg-canvas px-3 py-2 text-[12.5px] text-ink">
                {errorNuevoProv}
              </p>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={guardandoProv}
                onClick={() => setCreandoProv(false)}
                className="h-11 flex-1 rounded-full border border-line text-[13px] text-ink"
              >
                Volver
              </button>
              <button
                type="submit"
                disabled={guardandoProv}
                className="h-11 flex-[1.4] rounded-full border border-cyan-edge bg-cyan text-[13.5px] font-medium text-white disabled:opacity-60"
              >
                {guardandoProv ? "Guardando…" : "Crear y usar"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
