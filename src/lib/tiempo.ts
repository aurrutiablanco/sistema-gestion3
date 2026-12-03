// "hace 5 min", "hace 2 h", "hace 3 días"…
export function tiempoRelativo(ms: number | null | undefined, ahora: number) {
  if (!ms) return "Nunca";
  const seg = Math.max(0, Math.round((ahora - ms) / 1000));
  if (seg < 60) return "Ahora mismo";
  const min = Math.round(seg / 60);
  if (min < 60) return `Hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return "Ayer";
  if (d < 30) return `Hace ${d} días`;
  const m = Math.round(d / 30);
  return m === 1 ? "Hace 1 mes" : `Hace ${m} meses`;
}

// Hora actual del servidor (en milisegundos)
export function ahoraMs() {
  return Date.now();
}
