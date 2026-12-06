CREATE TABLE `proveedor` (
	`id` text PRIMARY KEY NOT NULL,
	`codigo` text NOT NULL,
	`rif` text,
	`nombre` text NOT NULL,
	`telefono` text,
	`correo` text,
	`direccion` text,
	`dias_credito` integer DEFAULT 0 NOT NULL,
	`notas` text,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer NOT NULL,
	`actualizado_en` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `proveedor_codigo_unique` ON `proveedor` (`codigo`);--> statement-breakpoint
CREATE INDEX `proveedor_nombre_idx` ON `proveedor` (`nombre`);--> statement-breakpoint
CREATE INDEX `proveedor_rif_idx` ON `proveedor` (`rif`);--> statement-breakpoint
CREATE TABLE `cliente` (
	`id` text PRIMARY KEY NOT NULL,
	`codigo` text NOT NULL,
	`rif_cedula` text,
	`nombre` text NOT NULL,
	`telefono` text,
	`correo` text,
	`direccion` text,
	`limite_credito` integer DEFAULT 0 NOT NULL,
	`dias_credito` integer DEFAULT 0 NOT NULL,
	`notas` text,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer NOT NULL,
	`actualizado_en` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cliente_codigo_unique` ON `cliente` (`codigo`);--> statement-breakpoint
CREATE INDEX `cliente_nombre_idx` ON `cliente` (`nombre`);--> statement-breakpoint
CREATE INDEX `cliente_rif_idx` ON `cliente` (`rif_cedula`);--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `numero_factura` text;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `proveedor_codigo` text;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `tasa_cambio` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `monto_bs` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `moneda_pago` text DEFAULT 'USD' NOT NULL;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `estado_pago` text DEFAULT 'pendiente' NOT NULL;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `monto_pagado` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `monto_pagado_usd` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `saldo_pendiente_usd` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `compra` ADD COLUMN `observacion_final` text;--> statement-breakpoint
CREATE INDEX `compra_proveedor_idx` ON `compra` (`proveedor_id`);
