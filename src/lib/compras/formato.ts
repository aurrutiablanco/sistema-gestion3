import { ESCALA_DINERO, deDinero } from "@/lib/inventario/numeros";

export type MonedaPago = "USD" | "VES" | "EUR" | "USDT";
export type EstadoPago = "pagado" | "abonado" | "pendiente";

export const MONEDAS_LABEL: Record<MonedaPago, string> = {
  USD: "Divisas ($)",
  VES: "Bolívares (Bs)",
  EUR: "Euros (€)",
  USDT: "USDT",
};

export const ESTADO_PAGO_LABEL: Record<EstadoPago, string> = {
  pagado: "Pagada",
  abonado: "Abonada",
  pendiente: "Por pagar",
};

// Multiplica dos montos en diezmilésimas sin desbordar enteros grandes
export function calcularMontoBs(totalUsdDiezmilesimas: number, tasaDiezmilesimas: number): number {
  if (totalUsdDiezmilesimas <= 0 || tasaDiezmilesimas <= 0) return 0;
  return Math.round((totalUsdDiezmilesimas / ESCALA_DINERO) * tasaDiezmilesimas);
}

// Convierte un monto en Bs (diezmilésimas) a USD (diezmilésimas) usando la tasa
export function bsAUsd(montoBsDiezmilesimas: number, tasaDiezmilesimas: number): number {
  if (montoBsDiezmilesimas <= 0 || tasaDiezmilesimas <= 0) return 0;
  return Math.round((montoBsDiezmilesimas / tasaDiezmilesimas) * ESCALA_DINERO);
}

export function formatoBs(diezmilesimas: number) {
  const n = deDinero(diezmilesimas);
  const texto = new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(n));
  return `${n < 0 ? "-" : ""}Bs ${texto}`;
}

export function formatoTasa(diezmilesimas: number) {
  if (!diezmilesimas) return "—";
  const n = deDinero(diezmilesimas);
  const texto = new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(n);
  return `Bs ${texto}`;
}

export function formatoMoneda(diezmilesimas: number, moneda: MonedaPago) {
  const n = deDinero(diezmilesimas);
  const texto = new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.abs(n) < 1 && n !== 0 ? 4 : 2,
  }).format(Math.abs(n));
  const signo = n < 0 ? "-" : "";
  if (moneda === "VES") return `${signo}Bs ${texto}`;
  if (moneda === "EUR") return `${signo}€${texto}`;
  if (moneda === "USDT") return `${signo}${texto} USDT`;
  return `${signo}$${texto}`;
}

// Acepta "DD/MM/AAAA", "DD-MM-AAAA" o "YYYY-MM-DD"
export function parsearFechaFlexible(texto: string): Date | null {
  const t = texto.trim();
  if (!t) return null;

  const dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(t);
  if (dmy) {
    const dia = Number(dmy[1]);
    const mes = Number(dmy[2]);
    const anio = Number(dmy[3]);
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
    const d = new Date(anio, mes - 1, dia, 12, 0, 0);
    if (d.getFullYear() !== anio || d.getMonth() !== mes - 1 || d.getDate() !== dia) {
      return null;
    }
    return d;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    const d = new Date(`${t}T12:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fechaADmy(fecha: Date): string {
  const d = String(fecha.getDate()).padStart(2, "0");
  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const y = fecha.getFullYear();
  return `${d}/${m}/${y}`;
}

export function isoADmy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function dmyAIso(dmy: string): string {
  const m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(dmy.trim());
  if (!m) return "";
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}
