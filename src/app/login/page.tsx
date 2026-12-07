"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Box, Lock, ShieldCheck, User } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const router = useRouter();
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function ingresar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCargando(true);

    const { error } = await authClient.signIn.username({
      username: usuario.trim().toLowerCase(),
      password: clave,
    });

    setCargando(false);

    if (error) {
      if (error.status === 429) {
        setError("Demasiados intentos. Espera un minuto e inténtalo de nuevo.");
      } else if (error.code === "BANNED_USER") {
        setError(error.message ?? "Tu usuario está desactivado.");
      } else {
        setError("Usuario o contraseña incorrectos.");
      }
      return;
    }

    router.replace("/");
    router.refresh();
  }

  return (
    <main
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-canvas px-4 py-10"
      style={{
        backgroundImage: "radial-gradient(#d6d3d1 0.85px, transparent 0.85px)",
        backgroundSize: "24px 24px",
      }}
    >
      {/* Halo cian difuminado detrás de la tarjeta */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(193,225,247,0.72)_0%,rgba(250,250,249,0)_68%)]"
      />

      {/* Tarjeta central elevada */}
      <section className="relative z-10 w-full max-w-[420px] overflow-hidden rounded-[24px] border border-line bg-card shadow-float">
        <div className="px-6 pb-6 pt-8 sm:px-8">
          {/* Emblema */}
          <div className="flex items-center justify-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-xl bg-soot text-white shadow-card">
              <Box size={20} strokeWidth={1.8} />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
              Sistema de Gestión
            </span>
          </div>

          {/* Título */}
          <h1 className="mt-6 text-center font-display text-[30px] font-medium leading-[1.15] tracking-[-0.025em] text-ink">
            Ingresa a tu{" "}
            <span className="rounded-md bg-wash px-2 py-0.5 text-cyan-edge">cuenta</span>
          </h1>
          <p className="mt-2 text-center text-[13.5px] text-warm">
            Usa las credenciales que te asignó el administrador.
          </p>

          {/* Formulario */}
          <form onSubmit={ingresar} className="mt-6 flex flex-col">
            <label htmlFor="usuario" className="mb-1.5 text-[13px] font-medium text-ink">
              Usuario
            </label>
            <div className="flex h-11 items-center gap-2.5 rounded-lg border border-line-strong bg-card px-3 focus-within:border-cyan focus-within:ring-2 focus-within:ring-cyan/30">
              <User size={16} strokeWidth={1.7} className="shrink-0 text-ash" />
              <input
                id="usuario"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Tu usuario"
                required
                className="h-full flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ash"
              />
            </div>

            <label htmlFor="clave" className="mb-1.5 mt-4 text-[13px] font-medium text-ink">
              Contraseña
            </label>
            <div className="flex h-11 items-center gap-2.5 rounded-lg border border-line-strong bg-card pl-3 focus-within:border-cyan focus-within:ring-2 focus-within:ring-cyan/30">
              <Lock size={16} strokeWidth={1.7} className="shrink-0 text-ash" />
              <input
                id="clave"
                type={verClave ? "text" : "password"}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
                required
                className="h-full flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ash"
              />
              <button
                type="button"
                onClick={() => setVerClave(!verClave)}
                className="h-full px-3.5 text-[13px] font-medium text-warm transition-colors hover:text-ink"
                aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                {verClave ? "Ocultar" : "Ver"}
              </button>
            </div>

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-line-strong bg-canvas px-3.5 py-2.5 text-[13px] text-ink"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={cargando}
              className="mt-6 h-12 rounded-full border border-cyan-edge bg-cyan text-[15px] font-medium text-white shadow-card transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {cargando ? "Ingresando…" : "Ingresar"}
            </button>
          </form>

          <p className="mt-5 text-center text-[12.5px] leading-relaxed text-warm">
            ¿Olvidaste tu contraseña? Pídele al administrador que la restablezca.
          </p>
        </div>

        {/* Pie de seguridad dentro de la tarjeta */}
        <div className="flex items-center justify-center gap-1.5 border-t border-line bg-canvas/70 px-6 py-3 text-[12px] text-warm">
          <ShieldCheck size={14} strokeWidth={1.8} className="shrink-0 text-ash" />
          <span>Acceso protegido por roles · Auditoría activa</span>
        </div>
      </section>

      {/* Pie discreto */}
      <p className="relative z-10 mt-6 text-[12px] text-ash">
        Sistema de Gestión ERP · v1.2
      </p>
    </main>
  );
}
