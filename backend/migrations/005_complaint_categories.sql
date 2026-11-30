-- Catálogo aditivo: conserva categorías y referencias históricas.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM categorias_queja c
    JOIN (VALUES
      ('COMEDOR', 'Comedor'),
      ('RESPONSABILIDAD_SOCIAL', 'Responsabilidad social'),
      ('SERVICIOS_INTERNOS', 'Servicios internos'),
      ('LIDERAZGO_TRATO', 'Liderazgo y trato'),
      ('CONDICIONES_LABORALES', 'Condiciones laborales')
    ) AS propuesta(codigo, nombre) ON c.codigo = propuesta.codigo
    WHERE c.nombre IS DISTINCT FROM propuesta.nombre OR c.activo IS DISTINCT FROM TRUE
  ) THEN
    RAISE EXCEPTION 'El catálogo contiene un código de categoría incompatible; revisar antes de aplicar 005';
  END IF;
END $$;

INSERT INTO categorias_queja (codigo, nombre, activo)
VALUES
  ('COMEDOR', 'Comedor', TRUE),
  ('RESPONSABILIDAD_SOCIAL', 'Responsabilidad social', TRUE),
  ('SERVICIOS_INTERNOS', 'Servicios internos', TRUE),
  ('LIDERAZGO_TRATO', 'Liderazgo y trato', TRUE),
  ('CONDICIONES_LABORALES', 'Condiciones laborales', TRUE)
ON CONFLICT (codigo) DO NOTHING;
