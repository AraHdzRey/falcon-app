-- Actualiza únicamente el nombre visible del rol técnico manteniendo el código interno 'auditor'.
UPDATE roles
SET nombre = 'Administrador Técnico (TI)'
WHERE codigo = 'auditor';
