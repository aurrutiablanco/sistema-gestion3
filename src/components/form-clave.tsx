"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

const etiqueta = "mb-1.5 mt-4 text-[13px] font-medium text-ink";

function Campo({
  id,
  valor,
  onChange,
  autoComplete,
}: {
  id: string;
  valor: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div className="flex h-12 items-center rounded-md border border-line-strong bg-card focus-within:ring-2 focus-within:ring-cyan">
      <input
        id={id}
        type={ver ? "text" : "password"}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        className="h-full flex-1 rounded-md bg-transparent px-3.5 text-base text-ink outline-none"
      />
      <button type="button" onClick={() => setVer(!ver)} className="h-full px-3.5 text-[13px] text-warm">
        {ver ? "Ocultar" : "Ver"}
      </button>
    </div>
  );
}

// Reglas de una contraseña segura
function revisar(nueva: string, actual: string, repetir: string) {
  if (nueva.length < 8) return "La nueva contraseña debe tener al menos 8 caracteres.";
  if (!/[a-zA-Z]/.test(nueva) || !/[0-9]/.test(nueva))
    return "La nueva contraseña debe tener letras y números.";
  if (nueva === actual) return "La nueva contraseña debe ser distinta a la actual.";
  if (nueva !== repetir) return "Las contraseñas nuevas no coinciden.";
  return "";
}

//Formulario para cambiar la contraseña propia.
// primerIngreso = true: la "actual" es la temporal que le dio el administrador.
export function FormClave({
  primerIngreso = false,
  onListo,
}: {
  primerIngreso?: boolean;
  onListo: () => void;
}) {
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const problema = revisar(nueva, actual, repetir);
    if (problema) return setError(problema);

    setError("");
    setGuardando(true);
    const { error } = await authClient.changePassword({
      currentPassword: actual,
      newPassword: nueva,
      revokeOtherSessions: true, // cierra la sesión en los demás dispositivos
    });
    setGuardando(false);

    if (error) {
      if (error.code === "INVALID_PASSWORD")
        return setError(
          primerIngreso ? "La contraseña temporal no es correcta." : "La contraseña actual no es correcta."
        );
      if (error.status === 429) return setError("Demasiados intentos. Espera un minuto.");
      return setError(error.message ?? "No se pudo cambiar la contraseña.");
    }
    setActual("");
    setNueva("");
    setRepetir("");
    onListo();
  }

  return (
    <form onSubmit={guardar} className="flex flex-col">
      <label htmlFor="fc-actual" className={etiqueta}>
        {primerIngreso ? "Contraseña temporal" : "Contraseña actual"}
      </label>
      <Campo id="fc-actual" valor={actual} onChange={setActual} autoComplete="current-password" />

      <label htmlFor="fc-nueva" className={etiqueta}>Nueva contraseña</label>
      <Campo id="fc-nueva" valor={nueva} onChange={setNueva} autoComplete="new-password" />

      <label htmlFor="fc-repetir" className={etiqueta}>Repite la nueva contraseña</label>
      <Campo id="fc-repetir" valor={repetir} onChange={setRepetir} autoComplete="new-password" />

      <p className="mt-2 text-[12px]">Mínimo 8 caracteres, con letras y números.</p>

      {error && (
        <p role="alert" className="mt-4 rounded-md border border-line bg-canvas px-3 py-2.5 text-[13px] text-ink">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={guardando}
        className="mt-6 h-[50px] rounded-full border border-cyan-edge bg-cyan font-medium text-white disabled:opacity-60"
      >
        {guardando ? "Guardando…" : primerIngreso ? "Guardar y entrar" : "Cambiar contraseña"}
      </button>
    </form>
  );
}

