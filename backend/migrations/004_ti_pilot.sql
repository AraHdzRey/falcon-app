-- FALCON: rol TI para el piloto.
-- No modifica usuarios existentes.
-- No concede permisos de administracion.
INSERT INTO roles (codigo, nombre)
VALUES ('ti', 'Soporte tecnico TI')
ON CONFLICT (codigo) DO NOTHING;
