CREATE TABLE `almacen` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`descripcion` text,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `almacen_nombre_unique` ON `almacen` (`nombre`);--> statement-breakpoint
CREATE TABLE `categoria` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categoria_nombre_unique` ON `categoria` (`nombre`);--> statement-breakpoint
CREATE TABLE `existencia` (
	`producto_id` text NOT NULL,
	`almacen_id` text NOT NULL,
	`cantidad` integer DEFAULT 0 NOT NULL,
	`actualizado_en` integer NOT NULL,
	PRIMARY KEY(`producto_id`, `almacen_id`),
	FOREIGN KEY (`producto_id`) REFERENCES `producto`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`almacen_id`) REFERENCES `almacen`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `movimiento` (
	`id` text PRIMARY KEY NOT NULL,
	`grupo_id` text NOT NULL,
	`fecha` integer NOT NULL,
	`creado_en` integer NOT NULL,
	`tipo` text NOT NULL,
	`motivo` text NOT NULL,
	`producto_id` text NOT NULL,
	`almacen_id` text NOT NULL,
	`cantidad` integer NOT NULL,
	`saldo` integer NOT NULL,
	`cantidad_ingresada` integer,
	`en_empaques` integer DEFAULT false NOT NULL,
	`costo_unitario` integer,
	`precio_unitario` integer,
	`nota` text,
	`origen` text DEFAULT 'manual' NOT NULL,
	`referencia_id` text,
	`anula_a` text,
	`anulado` integer DEFAULT false NOT NULL,
	`usuario_id` text,
	`usuario_nombre` text,
	FOREIGN KEY (`producto_id`) REFERENCES `producto`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`almacen_id`) REFERENCES `almacen`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`usuario_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `movimiento_producto_fecha_idx` ON `movimiento` (`producto_id`,`fecha`);--> statement-breakpoint
CREATE INDEX `movimiento_fecha_idx` ON `movimiento` (`fecha`);--> statement-breakpoint
CREATE INDEX `movimiento_grupo_idx` ON `movimiento` (`grupo_id`);--> statement-breakpoint
CREATE TABLE `producto` (
	`id` text PRIMARY KEY NOT NULL,
	`codigo` text NOT NULL,
	`nombre` text NOT NULL,
	`categoria_id` text,
	`medida` text DEFAULT 'unidad' NOT NULL,
	`empaque_nombre` text,
	`empaque_factor` integer,
	`costo_promedio` integer DEFAULT 0 NOT NULL,
	`precio_venta` integer DEFAULT 0 NOT NULL,
	`stock_minimo` integer DEFAULT 0 NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`creado_en` integer NOT NULL,
	`actualizado_en` integer NOT NULL,
	FOREIGN KEY (`categoria_id`) REFERENCES `categoria`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `producto_codigo_unique` ON `producto` (`codigo`);--> statement-breakpoint
CREATE INDEX `producto_nombre_idx` ON `producto` (`nombre`);--> statement-breakpoint
CREATE INDEX `producto_categoria_idx` ON `producto` (`categoria_id`);