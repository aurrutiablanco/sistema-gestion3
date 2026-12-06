import {
  Package,
  ShoppingBag,
  Truck,
  ReceiptText,
  Users,
  Building2,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

export const SECCIONES = ["Operaciones", "Contactos", "Finanzas", "Administración"] as const;

export type Modulo = {
  key: string;
  nombre: string;
  seccion: (typeof SECCIONES)[number];
  href: string;
  icono: LucideIcon;
  permiso: [recurso: string, accion: string]; // permiso necesario para verlo
  disponible: boolean; // false = aparece como "Pronto"
};

export const MODULOS: Modulo[] = [
  { key: "inventario", nombre: "Inventario", seccion: "Operaciones", href: "/inventario", icono: Package, permiso: ["inventario", "ver"], disponible: true },
  { key: "compras", nombre: "Compras", seccion: "Operaciones", href: "/compras", icono: ShoppingBag, permiso: ["compras", "ver"], disponible: true },
  { key: "despachos", nombre: "Despachos", seccion: "Operaciones", href: "/despachos", icono: Truck, permiso: ["despachos", "ver"], disponible: false },
  { key: "facturacion", nombre: "Facturación", seccion: "Operaciones", href: "/facturacion", icono: ReceiptText, permiso: ["facturacion", "ver"], disponible: false },
  { key: "clientes", nombre: "Clientes", seccion: "Contactos", href: "/clientes", icono: Users, permiso: ["clientes", "ver"], disponible: false },
  { key: "proveedores", nombre: "Proveedores", seccion: "Contactos", href: "/proveedores", icono: Building2, permiso: ["proveedores", "ver"], disponible: false },
  { key: "cxc", nombre: "Cuentas por cobrar", seccion: "Finanzas", href: "/cxc", icono: ArrowDownLeft, permiso: ["cxc", "ver"], disponible: false },
  { key: "cxp", nombre: "Cuentas por pagar", seccion: "Finanzas", href: "/cxp", icono: ArrowUpRight, permiso: ["cxp", "ver"], disponible: false },
  { key: "usuarios", nombre: "Usuarios y roles", seccion: "Administración", href: "/usuarios", icono: ShieldCheck, permiso: ["user", "list"], disponible: true },
];
