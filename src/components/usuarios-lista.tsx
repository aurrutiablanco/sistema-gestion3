"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Copy, MessageCircle, Plus, Search, Sparkles, X } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { ROLE_LABELS, roles } from "@/lib/permissions";
import { MODULOS } from "@/modules";
import { tiempoRelativo } from "@/lib/tiempo";

export type UsuarioFila = {
  id: string;
  nombre: string;
  usuario: string;
  rol: string;
  activo: boolean;
  ultimoAcceso: number | null; // fecha en milisegundos
  debeCambiar: boolean; // aún usa la contraseña temporal
};

// Datos para entregarle el acceso a la persona
type Entrega = { nombre: string; usuario: string; clave: string };

type Rol = keyof typeof roles;
type ErrorApi = { code?: string; message?: string };

const campo =
  "h-11 w-full rounded-md border border-line-strong bg-card px-3.5 text-base text-ink outline-none focus:ring-2 focus:ring-cyan disabled:bg-canvas disabled:text-ash";
const etiqueta = "mb-1.5 mt-3 text-[13px] font-medium text-ink";
const seccion = "mt-6 border-t border-line pt-4 text-[10.5px] font-medium uppercase tracking-[0.06em] text-ash";
const botonSecundario =
  "h-11 w-full rounded-full border border-line bg-card text-ink disabled:text-ash disabled:opacity-60";
const botonPrincipal =
  "h-[50px] w-full rounded-full border border-cyan-edge bg-cyan font-medium text-white disabled:opacity-60";

function iniciales(nombre: string) {
  return nombre
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function modulosDelRol(rol: Rol) {
  return MODULOS.filter(
    (m) => roles[rol].authorize({ [m.permiso[0]]: [m.permiso[1]] } as never).success
  ).map((m) => m.nombre);
}

function validarUsuario(nombre: string, username: string) {
  if (nombre.trim().length < 3) return "Escribe el nombre completo.";
  if (!/^[a-z0-9._]{3,30}$/.test(username))
    return "El usuario debe tener entre 3 y 30 caracteres: letras sin tildes, números, punto o guion bajo. Sin espacios.";
  return "";
}

// Contraseña temporal segura y fácil de dictar (sin 0/O ni 1/l/I)
function generarClave() {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const numeros = "23456789";
  const todos = letras + numeros;
  const azar = new Uint32Array(12);
  for (;;) {
    crypto.getRandomValues(azar);
    const clave = Array.from(azar, (n) => todos[n % todos.length]).join("");
    if (/[a-zA-Z]/.test(clave) && /[0-9]/.test(clave)) return clave;
  }
}

function mensaje(e: ErrorApi, porDefecto: string) {
  if (e.code?.includes("ALREADY_EXISTS") || e.message?.toLowerCase().includes("unique"))
    return "Ese usuario ya existe. Elige otro nombre de usuario.";
  return e.message || porDefecto;
}

/* ───────────────────────── Lista ───────────────────────── */

const ESTADOS = [
  { clave: "todos", nombre: "Todos" },
  { clave: "activos", nombre: "Activos" },
  { clave: "inactivos", nombre: "Inactivos" },
];

export function UsuariosLista({
  usuarios,
  miId,
  ahora,
}: {
  usuarios: UsuarioFila[];
  miId: string;
  ahora: number;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [estado, setEstado] = useState("todos");
  const [filtroRol, setFiltroRol] = useState("");
  const [entrega, setEntrega] = useState<Entrega | null>(null);
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [sel, setSel] = useState<UsuarioFila | null>(null);
  const [editando, setEditando] = useState(false);
  const [aviso, setAviso] = useState("");

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return usuarios.filter(
      (u) =>
        (!q || u.nombre.toLowerCase().includes(q) || u.usuario.toLowerCase().includes(q)) &&
        (estado === "todos" || (estado === "activos") === u.activo) &&
        (!filtroRol || u.rol === filtroRol)
    );
  }, [busqueda, estado, filtroRol, usuarios]);

  const activos = usuarios.filter((u) => u.activo).length;
  const adminsActivos = usuarios.filter((u) => u.rol === "administrador" && u.activo).length;

  function listo(msg: string, datos?: Entrega) {
    setNuevoAbierto(false);
    setEditando(false);
    setAviso(msg);
    if (datos) setEntrega(datos); // abre "Entregar acceso"
    router.refresh();
  }

  return (
    <div className="pb-24">
      {aviso && (
        <p role="status" className="mb-3 rounded-md border border-line bg-card px-3 py-2.5 text-[13px] text-ink">
          {aviso}
        </p>
      )}

      <div className="flex h-11 items-center gap-2.5 rounded-md border border-line-strong bg-card px-3.5 focus-within:ring-2 focus-within:ring-cyan">
        <Search size={18} className="text-ash" />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar usuario"
          className="h-full flex-1 bg-transparent text-base text-ink outline-none placeholder:text-warm"
        />
      </div>

      {/* Filtros */}
      <div className="mt-3 flex items-center gap-1.5">
        {ESTADOS.map((e) => (
          <button
            key={e.clave}
            onClick={() => setEstado(e.clave)}
            className={`h-8 shrink-0 rounded-full border px-3 text-[12.5px] ${
              estado === e.clave ? "border-soot bg-soot text-white" : "border-line bg-card text-ink"
            }`}
          >
            {e.nombre}
          </button>
        ))}
        <select
          value={filtroRol}
          onChange={(e) => setFiltroRol(e.target.value)}
          aria-label="Filtrar por rol"
          className="h-8 min-w-0 flex-1 rounded-full border border-line bg-card px-2.5 text-[12.5px] text-inkoutline-none"
        >
          <option value="">Todos los roles</option>
          {(Object.keys(roles) as Rol[]).map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
      </div>

      <p className="mt-3 text-[12.5px]">
        {usuarios.length} {usuarios.length === 1 ? "usuario" : "usuarios"} · {activos}{" "}
        {activos === 1 ? "activo" : "activos"}
        {filtrados.length !== usuarios.length && ` · mostrando ${filtrados.length}`} · Toca uno para editarlo
      </p>

      <ul className="mt-2 rounded-[10px] border border-line bg-card px-3.5 shadow-card">
        {filtrados.map((u) => (
          <li key={u.id} className="border-b border-line last:border-b-0">
            <button
              onClick={() => {
                setAviso("");
                setSel(u);
                setEditando(true);
              }}
              className="flex w-full items-center gap-3 py-3 text-left"
            >
              <div
                className={`grid size-9 shrink-0 place-items-center rounded-full text-[13px] font-medium text-white ${
                  u.activo ? "bg-soot" : "bg-line-strong"
                }`}
              >
                {iniciales(u.nombre)}
              </div>
              <div className="min-w-0 flex-1 leading-tight">
                <p className={`truncate font-medium ${u.activo ? "text-ink" : "text-ash"}`}>
                  {u.nombre} {u.id === miId && <span className="font-normal text-ash">(tú)</span>}
                </p>
                <p className="truncate text-[12.5px]">@{u.usuario}</p>
                <p className="truncate text-[11.5px] text-ash">
                  {u.debeCambiar
                    ? "Pendiente de crear su contraseña"
                    : `Último acceso: ${tiempoRelativo(u.ultimoAcceso, ahora).toLowerCase()}`}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="rounded-full border border-line bg-card px-2.5 text-[11px] leading-[1.8] text-ink">
                  {ROLE_LABELS[u.rol] ?? u.rol}
                </span>
                <span className="flex items-center gap-1.5 text-[11px]">
                  <span className={`size-1.5 rounded-full ${u.activo ? "bg-cyan" : "bg-line-strong"}`} />
                  {u.activo ? "Activo" : "Inactivo"}
                </span>
              </div>
              <ChevronRight size={16} className="shrink-0 text-ash" />
            </button>
          </li>
        ))}
        {filtrados.length === 0 && (
          <li className="py-6 text-center text-[13px]">No se encontraron usuarios.</li>
        )}
      </ul>

      <div className="pointer-events-none fixed inset-x-0 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-md justify-end px-4">
        <button
          onClick={() => {
            setAviso("");
            setNuevoAbierto(true);
          }}
          className="pointer-events-auto flex h-[52px] items-center gap-2 rounded-full border border-cyan-edge bg-cyan pl-4 pr-5 font-medium text-white shadow-[rgba(0,0,0,0.1)_0px_4px_6px_-1px,rgba(0,0,0,0.1)_0px_2px_4px_-2px]"
        >
          <Plus size={22} strokeWidth={2} />
          Nuevo usuario
        </button>
      </div>

      <NuevoUsuario abierto={nuevoAbierto} onCerrar={() => setNuevoAbierto(false)} onListo={listo} />

      {sel && (
        <EditarUsuario
          key={`${sel.id}-${sel.nombre}-${sel.usuario}-${sel.rol}-${sel.activo}`}
          u={sel}
          abierto={editando}
          esYo={sel.id === miId}
          ultimoAdmin={sel.rol === "administrador" && sel.activo && adminsActivos <= 1}
          ahora={ahora}
          onCerrar={() => setEditando(false)}
          onListo={listo}
        />
      )}

      <EntregarAcceso datos={entrega} onCerrar={() => setEntrega(null)} />
    </div>
  );
}

/* ───────────────────── Ventana desde abajo ───────────────────── */

function Hoja({
  abierto,
  onCerrar,
  titulo,
  resaltado,
  children,
}: {
  abierto: boolean;
onCerrar: () => void;
  titulo: string;
  resaltado: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!abierto) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [abierto]);

  return (
    <>
      <div
        onClick={onCerrar}
        aria-hidden
        className={`fixed inset-0 z-40 bg-ink/20 backdrop-blur-[3px] transition-opacity duration-300 ${
          abierto ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />
      <div
        role="dialog"
        aria-label={`${titulo} ${resaltado}`}
        inert={!abierto}
        className={`fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[92dvh] max-w-md overflow-y-auto rounded-t-2xl border-t border-line bg-card px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2 transition-transform duration-300 ${
          abierto ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-line-strong" />
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[22px] tracking-[-0.025em] text-ink">
            {titulo} <span className="rounded bg-wash px-1.5 text-cyan-edge">{resaltado}</span>
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-9 place-items-center rounded-full border border-line text-ink"
          >
            <X size={18} strokeWidth={1.6} />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

function CampoClave({
  id,
  valor,
  onChange,
}: {
  id: string;
  valor: string;
  onChange: (v: string) => void;
}) {
  const [ver, setVer] = useState(false);
  return (
    <div className="flex gap-2">
      <div className="flex h-11 min-w-0 flex-1 items-center rounded-md border border-line-strong bg-card focus-within:ring-2 focus-within:ring-cyan">
        <input
          id={id}
          type={ver ? "text" : "password"}
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="new-password"
          className="h-full min-w-0 flex-1 rounded-md bg-transparent px-3.5 text-base text-ink outline-none"
        />
        <button type="button" onClick={() => setVer(!ver)} className="h-full px-3 text-[13px] text-warm">
          {ver ? "Ocultar" : "Ver"}
        </button>
      </div>
      {/* Crea una contraseña segura al azar */}
      <button
        type="button"
        onClick={() => {
          onChange(generarClave());
          setVer(true);
        }}
        className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-[13px] text-ink"
      >
        <Sparkles size={15} strokeWidth={1.7} /> Generar
      </button>
    </div>
  );
}

function VistaPermisos({ rol }: { rol: Rol }) {
  return (
    <div className="mt-3 rounded-[10px] border border-line bg-canvas px-3.5 py-3">
      <p className="text-[12px] font-medium text-ink">El rol {ROLE_LABELS[rol]} puede ver:</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {modulosDelRol(rol).map((n) => (
          <span key={n} className="rounded-full border border-line bg-card px-2.5 text-[11px] leading-[1.8] text-ink">
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}

function Alerta({ texto }: { texto: string }) {
  if (!texto) return null;
  return (
    <p role="alert" className="mt-4 rounded-md border border-line bg-canvas px-3 py-2.5 text-[13px] text-ink">
      {texto}
    </p>
  );
}

/* ───────────────────── Nuevo usuario ───────────────────── */

function NuevoUsuario({
  abierto,
  onCerrar,
  onListo,
}: {
  abierto: boolean;
  onCerrar: () => void;
  onListo: (msg: string, datos?: Entrega) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [rol, setRol] = useState<Rol>("vendedor");
  const [error, setError] = useState("");
const [guardando, setGuardando] = useState(false);

  function limpiar() {
    setNombre("");
    setUsuario("");
    setClave("");
    setRol("vendedor");
    setError("");
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    const username = usuario.trim().toLowerCase();
    const invalido = validarUsuario(nombre, username);
    if (invalido) return setError(invalido);
    if (clave.length < 8) return setError("La contraseña debe tener al menos 8 caracteres.");

    setError("");
    setGuardando(true);
    const { error } = await authClient.admin.createUser({
      email: `${username}@sistema.local`,
      password: clave,
      name: nombre.trim(),
      role: rol,
      data: { username, displayUsername: username },
    });
    setGuardando(false);

    if (error) return setError(mensaje(error, "No se pudo crear el usuario."));
    const datos = { nombre: nombre.trim(), usuario: username, clave };
    limpiar();
    onListo(`Usuario "${username}" creado correctamente.`, datos);
  }

  return (
    <Hoja
      abierto={abierto}
      onCerrar={() => {
        limpiar();
        onCerrar();
      }}
      titulo="Nuevo"
      resaltado="usuario"
    >
      <form onSubmit={crear} className="mt-2 flex flex-col">
        <label htmlFor="nu-nombre" className={etiqueta}>Nombre completo</label>
        <input id="nu-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />

        <label htmlFor="nu-usuario" className={etiqueta}>Usuario</label>
        <input
          id="nu-usuario"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="ej. lmendoza"
          className={`${campo} placeholder:text-ash`}
        />

        <label htmlFor="nu-clave" className={etiqueta}>Contraseña temporal</label>
        <CampoClave id="nu-clave" valor={clave} onChange={setClave} />
        <p className="mt-1.5 text-[12px]">Al entrar por primera vez, el sistema le pedirá crear la suya.</p>

        <label htmlFor="nu-rol" className={etiqueta}>Rol</label>
        <select id="nu-rol" value={rol} onChange={(e) => setRol(e.target.value as Rol)} className={campo}>
          {(Object.keys(roles) as Rol[]).map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
        <VistaPermisos rol={rol} />

        <Alerta texto={error} />

        <button type="submit" disabled={guardando} className={`${botonPrincipal} mt-5`}>
          {guardando ? "Creando…" : "Crear usuario"}
        </button>
      </form>
    </Hoja>
  );
}

/* ───────────────────── Editar usuario ───────────────────── */

function EditarUsuario({
  u,
  abierto,
  esYo,
  ultimoAdmin,
  ahora,
  onCerrar,
  onListo,
}: {
  u: UsuarioFila;
  abierto: boolean;
  esYo: boolean;
  ultimoAdmin: boolean;
  ahora: number;
  onCerrar: () => void;
  onListo: (msg: string, datos?: Entrega) => void;
}) {
  const [nombre, setNombre] = useState(u.nombre);
  const [usuario, setUsuario] = useState(u.usuario);
  const [rol, setRol] = useState<Rol>((u.rol in roles ? u.rol : "vendedor") as Rol);
  const [clave, setClave] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [pedirConfirmacion, setPedirConfirmacion] = useState(false);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  // No puedes quitarte privilegios a ti mismo ni al último administrador
  const protegido = esYo || ultimoAdmin;
  const motivo = esYo
    ? "No puedes cambiar tu propio rol, desactivarte ni eliminarte."
    : "Es el único administrador activo: no se puede cambiar su rol, desactivar ni eliminar.";

  async function ejecutar(accion: () => Promise<string | null>) {
    setError("");
    setOcupado(true);
    const resultado = await accion();
    setOcupado(false);
    if (resultado) setError(resultado);
  }

  // Guarda solo lo que cambió
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    return ejecutar(async () => {
      const username = usuario.trim().toLowerCase();
      const invalido = validarUsuario(nombre, username);
      if (invalido) return invalido;

      const datos: Record<string, string> = {};
      if (nombre.trim() !== u.nombre) datos.name = nombre.trim();
      if (username !== u.usuario) {
        datos.username = username;
        datos.displayUsername = username;
        datos.email = `${username}@sistema.local`;
      }
      const cambiaRol = !protegido && rol !== u.rol;

      if (Object.keys(datos).length === 0 && !cambiaRol) return "No hay cambios para guardar.";

      if (Object.keys(datos).length > 0) {
        const { error } = await authClient.admin.updateUser({ userId: u.id, data: datos });
        if (error) return mensaje(error, "No se pudieron guardar los datos.");
      }
      if (cambiaRol) {
        const { error } = await authClient.admin.setRole({ userId: u.id, role: rol });
        if (error) return mensaje(error, "No se pudo cambiar el rol.");
      }
      onListo(`Cambios guardados para "${username}".`);
      return null;
    });
  };

  const restablecer = () =>
    ejecutar(async () => {
      if (clave.length < 8) return "La nueva contraseña debe tener al menos 8 caracteres.";
      const { error } = await authClient.admin.setUserPassword({ userId: u.id, newPassword: clave });
      if (error) return mensaje(error, "No se pudo restablecer la contraseña.");
      if (esYo) {
        onListo("Tu contraseña fue cambiada.");
        return null;
      }
      await authClient.admin.revokeUserSessions({ userId: u.id }); // cierra sus sesiones
      onListo(`Contraseña de "${u.usuario}" restablecida.`, { nombre: u.nombre, usuario: u.usuario, clave });
      return null;
    });

  const cambiarEstado = () =>
    ejecutar(async () => {
      const { error } = u.activo
        ? await authClient.admin.banUser({ userId: u.id, banReason: "Desactivado por el administrador" })
        : await authClient.admin.unbanUser({ userId: u.id });
      if (error) return mensaje(error, "No se pudo cambiar el estado.");
      onListo(u.activo ? `Usuario "${u.usuario}" desactivado.` : `Usuario "${u.usuario}" activado.`);
      return null;
    });

  const eliminar = () =>
    ejecutar(async () => {
      if (confirmar.trim().toLowerCase() !== u.usuario)
        return `Escribe "${u.usuario}" exactamente para confirmar.`;
      const { error } = await authClient.admin.removeUser({ userId: u.id });
      if (error) return mensaje(error, "No se pudo eliminar el usuario.");
      onListo(`Usuario "${u.usuario}" eliminado.`);
      return null;
    });

  return (
    <Hoja abierto={abierto} onCerrar={onCerrar} titulo="Editar" resaltado="usuario">
      {/* Resumen */}
      <div className="mt-3 flex items-center gap-3 rounded-[10px] border border-line bg-canvas p-3">
        <div
          className={`grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-medium text-white ${
            u.activo ? "bg-soot" : "bg-line-strong"
          }`}
        >
          {iniciales(u.nombre)}
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate font-medium text-ink">{u.nombre}</p>
          <p className="truncate text-[12.5px]">@{u.usuario}</p>
          <p className="truncate text-[11.5px] text-ash">
            Último acceso: {tiempoRelativo(u.ultimoAcceso, ahora).toLowerCase()}
          </p>
        </div>
        <span className="flex items-center gap-1.5 text-[11px]">
          <span className={`size-1.5 rounded-full ${u.activo ? "bg-cyan" : "bg-line-strong"}`} />
          {u.activo ? "Activo" : "Inactivo"}
        </span>
      </div>

      <Alerta texto={error} />

      {/* Datos */}
      <form onSubmit={guardar} className="flex flex-col">
        <p className={seccion}>Datos</p>
        <label htmlFor="ed-nombre" className={etiqueta}>Nombre completo</label>
        <input id="ed-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} className={campo} />

        <label htmlFor="ed-usuario"
className={etiqueta}>Usuario</label>
        <input
          id="ed-usuario"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={campo}
        />

        <label htmlFor="ed-rol" className={etiqueta}>Rol</label>
        <select
          id="ed-rol"
          value={rol}
          disabled={protegido}
          onChange={(e) => setRol(e.target.value as Rol)}
          className={campo}
        >
          {(Object.keys(roles) as Rol[]).map((r) => (
            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
          ))}
        </select>
        {protegido ? <p className="mt-1.5 text-[12px]">{motivo}</p> : <VistaPermisos rol={rol} />}

        <button type="submit" disabled={ocupado} className={`${botonPrincipal} mt-4`}>
          {ocupado ? "Guardando…" : "Guardar cambios"}
        </button>
      </form>

      {/* Contraseña */}
      <p className={seccion}>Contraseña</p>
      <label htmlFor="ed-clave" className={etiqueta}>Nueva contraseña temporal</label>
      <CampoClave id="ed-clave" valor={clave} onChange={setClave} />
      <p className="mt-1.5 text-[12px]">
        {esYo
          ? "Cambiarás tu propia contraseña."
          : "Se cerrará su sesión en todos sus dispositivos. Al entrar con la temporal, deberá crear la suya."}
      </p>
      <button onClick={restablecer} disabled={ocupado} className={`${botonSecundario} mt-3`}>
        Restablecer contraseña
      </button>

      {/* Estado */}
      <p className={seccion}>Estado</p>
      <p className="mt-2 text-[13px]">
        {u.activo
          ? "Al desactivarlo se cierra su sesión de inmediato y no podrá entrar. Sus datos se conservan."
          : "Este usuario está desactivado y no puede entrar al sistema."}
      </p>
      <button onClick={cambiarEstado} disabled={ocupado || protegido} className={`${botonSecundario} mt-3`}>
        {u.activo ? "Desactivar usuario" : "Activar usuario"}
      </button>

      {/* Eliminar */}
      <p className={seccion}>Eliminar</p>
      <p className="mt-2 text-[13px]">
        Borra al usuario de forma permanente. Si solo quieres impedir que entre, es mejor desactivarlo.
      </p>
      {!pedirConfirmacion ? (
        <button
          onClick={() => setPedirConfirmacion(true)}
          disabled={ocupado || protegido}
          className={`${botonSecundario} mt-3`}
        >
          Eliminar usuario
        </button>
      ) : (
        <div className="mt-3 rounded-[10px] border border-line bg-canvas p-3.5">
          <label htmlFor="ed-confirmar" className="text-[13px] text-ink">
            Para confirmar, escribe <b className="font-medium">{u.usuario}</b>
          </label>
          <input
            id="ed-confirmar"
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${campo} mt-2`}
          />
          <div className="mt-3 flex gap-2.5">
            <button
              onClick={() => {
                setPedirConfirmacion(false);
                setConfirmar("");
              }}
              className="h-11 flex-1 rounded-full border border-line bg-card text-ink"
            >
              Cancelar
            </button>
            <button
              onClick={eliminar}
              disabled={ocupado}
              className="h-11 flex-[1.4] rounded-full bg-soot font-medium text-white disabled:opacity-60"
            >
              Eliminar definitivamente
            </button>
          </div>
        </div>
      )}
    </Hoja>
  );
}

/* ───────────────────── Entregar acceso ───────────────────── */

function EntregarAcceso({ datos, onCerrar }: { datos: Entrega | null; onCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const enlace = typeof window === "undefined" ? "" : `${window.location.origin}/login`;
  const texto = datos
    ? `Hola ${datos.nombre.split("")[0]}, ya tienes acceso al Sistema de Gestión.\n\n` +
      `Entra en: ${enlace}\n` +
      `Usuario: ${datos.usuario}\n` +
      `Contraseña temporal: ${datos.clave}\n\n` +
      `Al entrar, el sistema te pedirá crear tu propia contraseña.`
    : "";

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <Hoja
      abierto={!!datos}
      onCerrar={() => {
        setCopiado(false);
        onCerrar();
      }}
      titulo="Entregar"
      resaltado="acceso"
    >
      <p className="mt-2 text-[13px]">
        Envíale estos datos a la persona. La contraseña es temporal: al entrar deberá crear la suya.
      </p>
      <pre className="mt-3 whitespace-pre-wrap rounded-[10px] border border-line bg-canvas p-3.5 font-sans text-[13px] leading-relaxed text-ink">
        {texto}
      </pre>
      <a
        href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={`${botonPrincipal} mt-4 flex items-center justify-center gap-2`}
      >
        <MessageCircle size={19} strokeWidth={1.8} /> Enviar por WhatsApp
      </a>
      <button onClick={copiar} className={`${botonSecundario} mt-2.5 flex items-center justify-center gap-2`}>
        <Copy size={16} strokeWidth={1.7} /> {copiado ? "¡Copiado!" : "Copiar mensaje"}
      </button>
      <p className="mt-3 text-[12px]">Por seguridad, esta contraseña no se volverá a mostrar.</p>
    </Hoja>
  );
}
