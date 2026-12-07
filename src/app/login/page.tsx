"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-2 font-medium text-ink">
        <span className="size-3.5 rounded bg-ink" />
        Sistema de Gestión
      </div>

      <h1 className="mb-2.5 mt-16 font-display text-4xl font-normal leading-[1.12] tracking-[-0.021em] text-ink">
        Ingresa a tu <span className="rounded bg-wash px-2 text-cyan-edge">cuenta</span>
      </h1>
      <p className="mb-8">Usa las credenciales que te asignó el administrador.</p>

      <form onSubmit={ingresar} className="flex flex-col">
        <label htmlFor="usuario" className="mb-1.5 text-[13px] font-medium text-ink">
          Usuario
        </label>
        <input
          id="usuario"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className="h-12 rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan"
        />

        <label htmlFor="clave" className="mb-1.5 mt-4 text-[13px] font-medium text-ink">
          Contraseña
        </label>
        <div className="flex h-12 items-center rounded-md border border-line-strong bg-card focus-within:ring-2 focus-within:ring-cyan">
          <input
            id="clave"
            type={verClave ? "text" : "password"}
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            autoComplete="current-password"
            required
            className="h-full flex-1 rounded-md bg-transparent px-3.5 text-base text-ink outline-none"
          />
          <button
            type="button"
            onClick={() => setVerClave(!verClave)}
            className="h-full px-3.5 text-[13px] text-warm"
            aria-label={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
          >
            {verClave ? "Ocultar" : "Ver"}
          </button>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={cargando}
          className="mt-6 h-[50px] rounded-full border border-cyan-edge bg-cyan text-[15px] font-medium text-white disabled:opacity-60"
        >
          {cargando ? "Ingresando…" : "Ingresar"}
        </button>
      </form>

      <p className="mt-5 text-center text-[12.5px]">
        ¿Olvidaste tu contraseña? Pídele al administrador que la restablezca.
      </p>
    </main>
  );
}
