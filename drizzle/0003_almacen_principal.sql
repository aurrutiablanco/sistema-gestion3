-- Almacén inicial para empezar a registrar inventario
INSERT OR IGNORE INTO `almacen` (`id`, `nombre`, `descripcion`, `activo`, `creado_en`)
VALUES ('principal', 'Principal', 'Almacén principal', 1, CAST(strftime('%s','now') AS INTEGER) * 1000);
