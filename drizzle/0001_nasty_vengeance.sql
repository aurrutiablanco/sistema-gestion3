CREATE TABLE `bitacora` (
	`id` text PRIMARY KEY NOT NULL,
	`fecha` integer NOT NULL,
	`actor_id` text,
	`actor_nombre` text,
	`accion` text NOT NULL,
	`categoria` text NOT NULL,
	`objetivo_id` text,
	`objetivo_nombre` text,
	`detalle` text,
	`ip` text,
	FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `bitacora_fecha_idx` ON `bitacora` (`fecha`);--> statement-breakpoint
ALTER TABLE `user` ADD `must_change_password` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `user` ADD `last_login_at` integer;