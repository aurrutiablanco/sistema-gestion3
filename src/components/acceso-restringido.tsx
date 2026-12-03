import Link from "next/link";
import { Lock } from "lucide-react";

export function AccesoRestringido({ rol }: { rol: string }) {
  return (
    <div className="flex min-h-[70dvh] flex-col items-center justify-center gap-3 px-5 text-center">
      <span className="mb-2 grid size-20 place-items-center rounded-full border border-line bg-card text-ink shadow-card">
        <Lock size={32} strokeWidth={1.4} />
      </span>
      <h2 className="font-display text-[22px] tracking-[-0.025em] text-ink">
        Acceso <span className="rounded bg-wash px-1.5 text-cyan-edge">restringido</span>
      </h2>
      <p>
        Tu rol <b className="font-medium text-ink">{rol}</b> no tiene permiso para ver este
        módulo. Si lo necesitas, pídele acceso al administrador.
      </p>
      <Link
        href="/"
        className="mt-3 grid h-[50px] w-full place-items-center rounded-full border border-line bg-card text-ink"
      >
        Volver al inicio
      </Link>
    </div>
  );
}
