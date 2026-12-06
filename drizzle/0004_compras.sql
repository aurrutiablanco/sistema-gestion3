CREATE TABLE `compra` (
	`id` text PRIMARY KEY NOT NULL,
	`numero` text NOT NULL,
	`fecha` integer NOT NULL,
	`fecha_entrega` integer,
	`condicion_pago` text DEFAULT 'contado' NOT NULL,
	`estado` text DEFAULT 'confirmada' NOT NULL,
	`proveedor_id` text,
	`proveedor_rif` text,
	`proveedor_nombre` text NOT NULL,
	`almacen_id` text NOT NULL,
	`descripcion` text,
	`subtotal` integer DEFAULT 0 NOT NULL,
	`descuento_pct` integer DEFAULT 0 NOT NULL,
	`descuento_monto` integer DEFAULT 0 NOT NULL,
	`recargo_monto` integer DEFAULT 0 NOT NULL,
	`iva_monto` integer DEFAULT 0 NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`usuario_id` text,
	`usuario_nombre` text,
	`creado_en` integer NOT NULL,
	`actualizado_en` integer NOT NULL,
	FOREIGN KEY (`almacen_id`) REFERENCES `almacen`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`usuario_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `compra_fecha_idx` ON `compra` (`fecha`);--> statement-breakpoint
CREATE INDEX `compra_estado_idx` ON `compra` (`estado`);--> statement-breakpoint
CREATE INDEX `compra_numero_idx` ON `compra` (`numero`);--> statement-breakpoint
CREATE TABLE `compra_item` (
	`id` text PRIMARY KEY NOT NULL,
	`compra_id` text NOT NULL,
	`renglon` integer NOT NULL,
	`producto_id` text NOT NULL,
	`producto_codigo` text NOT NULL,
	`producto_nombre` text NOT NULL,
	`medida` text DEFAULT 'unidad' NOT NULL,
	`almacen_id` text NOT NULL,
	`cantidad` integer NOT NULL,
	`cantidad_ingresada` integer NOT NULL,
	`en_empaques` integer DEFAULT false NOT NULL,
	`empaque_nombre` text,
	`costo_unitario` integer NOT NULL,
	`descuento_pct` integer DEFAULT 0 NOT NULL,
	`iva_pct` integer DEFAULT 0 NOT NULL,
	`neto` integer NOT NULL,
	`iva_monto` integer NOT NULL,
	FOREIGN KEY (`compra_id`) REFERENCES `compra`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`producto_id`) REFERENCES `producto`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`almacen_id`) REFERENCES `almacen`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `compra_item_compra_idx` ON `compra_item` (`compra_id`);
