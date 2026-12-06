import { createAccessControl } from "better-auth/plugins/access";
import { defaultStatements, adminAc } from "better-auth/plugins/admin/access";

// Módulos del sistema y acciones posibles
export const statement = {
  ...defaultStatements, // permisos de gestión de usuarios y sesiones
  // inventario: "costos" = ver el costo de compra y el valor del inventario
  inventario: ["ver", "editar", "costos"],
  compras: ["ver", "editar"],
  despachos: ["ver", "editar"],
  facturacion: ["ver", "editar"],
  clientes: ["ver", "editar"],
  proveedores: ["ver", "editar"],
  cxc: ["ver", "editar"],
  cxp: ["ver", "editar"],
} as const;

export const ac = createAccessControl(statement);

// Administrador: todo, incluida la gestión de usuarios
export const administrador = ac.newRole({
  ...adminAc.statements,
  inventario: ["ver", "editar", "costos"],
  compras: ["ver", "editar"],
  despachos: ["ver", "editar"],
  facturacion: ["ver", "editar"],
  clientes: ["ver", "editar"],
  proveedores: ["ver", "editar"],
  cxc: ["ver", "editar"],
  cxp: ["ver", "editar"],
});

// Gerente: todos los módulos, sin gestión de usuarios
export const gerente = ac.newRole({
  inventario: ["ver", "editar", "costos"],
  compras: ["ver", "editar"],
  despachos: ["ver", "editar"],
  facturacion: ["ver", "editar"],
  clientes: ["ver", "editar"],
  proveedores: ["ver", "editar"],
  cxc: ["ver", "editar"],
  cxp: ["ver", "editar"],
});

// Contador: compras, facturación, cuentas, clientes y proveedores
export const contador = ac.newRole({
  compras: ["ver", "editar"],
  facturacion: ["ver", "editar"],
  cxc: ["ver", "editar"],
  cxp: ["ver", "editar"],
  clientes: ["ver", "editar"],
  proveedores: ["ver", "editar"],
});

// Vendedor: clientes, facturación e inventario (solo ver)
export const vendedor = ac.newRole({
  clientes: ["ver", "editar"],
  facturacion: ["ver", "editar"],
  inventario: ["ver"],
});

// Despachador: despachos e inventario (solo ver)
export const despachador = ac.newRole({
  despachos: ["ver", "editar"],
  inventario: ["ver"],
});

export const roles = { administrador, gerente, contador, vendedor, despachador };

// Nombres para mostrar en pantalla
export const ROLE_LABELS: Record<string, string> = {
  administrador: "Administrador",
  gerente: "Gerente",
  contador: "Contador",
  vendedor: "Vendedor",
  despachador: "Despachador",
};
