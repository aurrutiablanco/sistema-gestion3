/*
  Conversión entre lo que escribe la persona y lo que se guarda.
  Cantidades: milésimas (1 und = 1000, 1,25 kg = 1250).
  Dinero USD: diezmilésimas ($1,50 = 15000).
*/

export const ESCALA_CANTIDAD = 1000;
export const ESCALA_DINERO = 10000;

export type Medida = "unidad" | "peso";

// Lee números escritos como "1.250,5", "1250.5" o "1,25"
export function leerNumero(texto: string): number | null {
  let t = texto.trim().replace(/\s/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const aMilesimas = (n: number) => Math.round(n * ESCALA_CANTIDAD);
export const deMilesimas = (n: number) => n / ESCALA_CANTIDAD;
export const aDinero = (n: number) => Math.round(n * ESCALA_DINERO);
export const deDinero = (n: number) => n / ESCALA_DINERO;

const unidadCorta = (m: Medida) => (m === "peso" ? "kg" : "und");

// 12000 -> "12 und" | 1250 -> "1,25 kg"
export function formatoCantidad(milesimas: number, medida: Medida) {
  const n = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 }).format(deMilesimas(milesimas));
  return `${n} ${unidadCorta(medida)}`;
}

// Equivalente en empaques: 123000 und con factor 24000 -> "5,125 bultos"
export function equivalenteEmpaque(milesimas: number, factor: number | null, nombre: string | null) {
  if (!factor || factor <= 0) return null;
  const n = milesimas / factor;
  const texto = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 }).format(n);
  const empaque = (nombre || "empaque").toLowerCase();
  return `${texto} ${n === 1 ? empaque : plural(empaque)}`;
}

function plural(p: string) {
  return /[aeiou]$/.test(p) ? `${p}s` : `${p}es`;
}

// 15000 -> "$1,50" | 417 -> "$0,0417" (menos de $1 muestra hasta 4 decimales)
export function formatoDinero(diezmilesimas: number) {
  const n = deDinero(diezmilesimas);
  const texto = new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.abs(n) < 1 && n !== 0 ? 4 : 2,
  }).format(Math.abs(n));
  return `${n < 0 ? "-" : ""}$${texto}`;
}

/*
  Costo promedio ponderado después de una entrada con costo.
  stockActual y cantidad en milésimas, costos en diezmilésimas.
  Si el stock estaba en cero o negativo, el nuevo costo es el de la compra.
*/
export function nuevoCostoPromedio(stockActual: number, costoActual: number, cantidad: number, costoCompra: number) {
  if (stockActual <= 0) return costoCompra;
  const total = stockActual + cantidad;
  if (total <= 0) return costoCompra;
  return Math.round((stockActual * costoActual + cantidad * costoCompra) / total);
}
