INSERT INTO categorias_queja (codigo, nombre, activo)
VALUES
  ('AMBIENTE_LABORAL', 'Ambiente laboral', TRUE),
  ('PROCESOS', 'Procesos', TRUE),
  ('INFRAESTRUCTURA', 'Infraestructura', TRUE),
  ('SEGURIDAD', 'Seguridad', TRUE),
  ('SUGERENCIA', 'Sugerencia', FALSE),
  ('OTRO', 'Otro', TRUE)
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO estados_queja (codigo, nombre, orden)
VALUES
  ('RECEIVED', 'Recibida', 1),
  ('UNDER_REVIEW', 'En revisión', 2),
  ('RESOLVED', 'Resuelta', 3),
  ('CLOSED', 'Cerrada', 4)
ON CONFLICT (codigo) DO NOTHING;

ALTER TABLE quejas
  ADD COLUMN IF NOT EXISTS tipo VARCHAR(20)
    CHECK (tipo IN ('QUEJA', 'SUGERENCIA', 'INCIDENCIA')),
  ADD COLUMN IF NOT EXISTS gravedad_reportada VARCHAR(20)
    CHECK (gravedad_reportada IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
  ADD COLUMN IF NOT EXISTS gravedad VARCHAR(20)
    CHECK (gravedad IN ('BAJA', 'MEDIA', 'ALTA', 'CRITICA')),
  ADD COLUMN IF NOT EXISTS nota_seguimiento VARCHAR(2000);

-- La restricción de 003 permanece: los históricos anónimos no se reasignan.
-- Esta regla solo afecta INSERT, por lo que permite actualizar históricos.
CREATE FUNCTION exigir_remitente_queja_nueva()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.anonima IS DISTINCT FROM FALSE OR NEW.remitente_usuario_id IS NULL THEN
    RAISE EXCEPTION 'Los reportes nuevos requieren un remitente identificado';
  END IF;
  IF NEW.tipo IS NULL OR NEW.gravedad_reportada IS NULL THEN
    RAISE EXCEPTION 'Los reportes nuevos requieren tipo y gravedad reportada';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER queja_nueva_identificada
BEFORE INSERT ON quejas
FOR EACH ROW EXECUTE FUNCTION exigir_remitente_queja_nueva();

CREATE INDEX IF NOT EXISTS ix_quejas_remitente_creado
  ON quejas(remitente_usuario_id, creado_en DESC);

CREATE INDEX IF NOT EXISTS ix_quejas_gravedad_creado
  ON quejas(gravedad, creado_en DESC);
