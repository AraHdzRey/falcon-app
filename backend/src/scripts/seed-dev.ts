import { createPool } from '../config/database';
import { loadConfig } from '../config/env';
import {
  seedAuditEvents,
  seedCollaborators,
  seedComplaintCategories,
  seedComplaintCategories005,
  seedComplaints,
  seedComplaintStatuses,
  seedNews,
  seedRoles,
} from '../database/seed-data';
import { assertSeedTarget } from '../database/safety';
import { hashPassword } from '../services/password.service';

export const runSeed = async (): Promise<void> => {
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error('DEMO_PASSWORD debe contener entre 12 y 128 caracteres');
  }

  const config = loadConfig();
  assertSeedTarget(config);
  const passwordHash = await hashPassword(password);
  const pool = createPool(config);
  const client = await pool.connect();

  try {
    const identity = await client.query<{ name: string }>('SELECT current_database() AS name');
    if (identity.rows[0]?.name !== config.databaseUrl.database) throw new Error('Base conectada inesperada');
    await client.query('BEGIN');

    for (const [code, name] of seedRoles) {
      await client.query(
        `INSERT INTO roles (codigo, nombre)
         SELECT $1::varchar, $2::varchar WHERE NOT EXISTS (SELECT 1 FROM roles WHERE codigo = $1::varchar)
         ON CONFLICT (codigo) DO NOTHING`,
        [code, name],
      );
    }

    const userIds = new Map<string, number>();
    for (const collaborator of seedCollaborators) {
      const collaboratorResult = await client.query<{ id: number }>(
        `INSERT INTO colaboradores
           (numero_empleado, nombre, correo, puesto, area, activo)
         SELECT $1::varchar, $2::varchar, $3::varchar, $4::varchar, $5::varchar, TRUE
         WHERE NOT EXISTS (SELECT 1 FROM colaboradores WHERE numero_empleado = $1::varchar)
         ON CONFLICT (numero_empleado) DO NOTHING
         RETURNING id`,
        [
          collaborator.employeeNumber,
          collaborator.name,
          collaborator.email,
          collaborator.position,
          collaborator.area,
        ],
      );
      const existingCollaborator = collaboratorResult.rows[0] ? null : await client.query<{ id: number }>(
        'SELECT id FROM colaboradores WHERE numero_empleado = $1 AND correo = $2',
        [collaborator.employeeNumber, collaborator.email],
      );
      const collaboratorId = collaboratorResult.rows[0]?.id ?? existingCollaborator?.rows[0]?.id;
      if (!collaboratorId) throw new Error('Identificador de fixture ocupado por otro colaborador');

      const userResult = await client.query<{ id: number }>(
        `INSERT INTO usuarios
           (colaborador_id, password_hash, activo, token_version)
         SELECT $1::bigint, $2::varchar, TRUE, 0
         WHERE NOT EXISTS (SELECT 1 FROM usuarios WHERE colaborador_id = $1::bigint)
         ON CONFLICT (colaborador_id) DO NOTHING
         RETURNING id`,
        [collaboratorId, passwordHash],
      );
      const existingUser = userResult.rows[0] ? null : await client.query<{ id: number }>(
        'SELECT id FROM usuarios WHERE colaborador_id = $1', [collaboratorId],
      );
      const userId = userResult.rows[0]?.id ?? existingUser?.rows[0]?.id;
      if (!userId) throw new Error('No se pudo crear cuenta dummy');
      userIds.set(collaborator.employeeNumber, userId);

      if (userResult.rows[0]) {
        await client.query(
          `INSERT INTO usuario_roles (usuario_id, rol_id, es_principal)
           SELECT $1, id, TRUE FROM roles WHERE codigo = $2`,
          [userId, collaborator.role],
        );
      }
    }

    const categoryIds = new Map<string, number>();
    for (const [code, name] of seedComplaintCategories) {
      const result = await client.query<{ id: number }>(
        `INSERT INTO categorias_queja (codigo, nombre, activo)
         SELECT $1::varchar, $2::varchar, TRUE WHERE NOT EXISTS (SELECT 1 FROM categorias_queja WHERE codigo = $1::varchar)
         ON CONFLICT (codigo) DO NOTHING
         RETURNING id`,
        [code, name],
      );
      const existing = result.rows[0] ? null : await client.query<{ id: number }>(
        'SELECT id FROM categorias_queja WHERE codigo = $1', [code],
      );
      const id = result.rows[0]?.id ?? existing?.rows[0]?.id;
      if (!id) throw new Error('Categoría sintética no disponible');
      categoryIds.set(code, id);
    }
    // 005 es requisito previo: nunca crear ni reasignar categorías desde el seed.
    for (const code of seedComplaintCategories005) {
      const existing = await client.query<{ id: number }>(
        'SELECT id FROM categorias_queja WHERE codigo = $1 AND activo = TRUE', [code],
      );
      if (!existing.rows[0]) throw new Error(`Categoría 005 ausente: ${code}; aplica primero las migraciones autorizadas`);
      categoryIds.set(code, existing.rows[0].id);
    }
    await client.query(
      `INSERT INTO categorias_queja (codigo, nombre, activo)
       SELECT 'SUGERENCIA', 'Sugerencia', FALSE
       WHERE NOT EXISTS (SELECT 1 FROM categorias_queja WHERE codigo = 'SUGERENCIA')
       ON CONFLICT (codigo) DO NOTHING`,
    );

    const statusIds = new Map<string, number>();
    for (const [code, name, order] of seedComplaintStatuses) {
      const result = await client.query<{ id: number }>(
        `INSERT INTO estados_queja (codigo, nombre, orden)
         SELECT $1::varchar, $2::varchar, $3::integer WHERE NOT EXISTS (SELECT 1 FROM estados_queja WHERE codigo = $1::varchar)
         ON CONFLICT (codigo) DO NOTHING
         RETURNING id`,
        [code, name, order],
      );
      const existing = result.rows[0] ? null : await client.query<{ id: number }>(
        'SELECT id FROM estados_queja WHERE codigo = $1', [code],
      );
      const id = result.rows[0]?.id ?? existing?.rows[0]?.id;
      if (!id) throw new Error('Estado sintético no disponible');
      statusIds.set(code, id);
    }

    // Mismo orden que las operaciones de Noticias: primero bloquear la versión central.
    const syncState = await client.query('SELECT version FROM sync_state WHERE id = 1 FOR UPDATE');
    if (syncState.rowCount !== 1) throw new Error('Estado de sincronización ausente');
    for (const news of seedNews) {
      const newsAuthorId = userIds.get(news.authorEmployeeNumber);
      if (!newsAuthorId) throw new Error('Autor sintético no disponible');
      const existing = await client.query('SELECT 1 FROM noticias WHERE id = $1', [news.id]);
      if (existing.rowCount) continue;
      const next = await client.query<{ version: string }>(
        'UPDATE sync_state SET version = version + 1, actualizado_en = NOW() WHERE id = 1 RETURNING version::text',
      );
      await client.query(
        `INSERT INTO noticias
           (id, titulo, contenido, activo, version, creado_por, creado_en, actualizado_en)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
        [news.id, news.title, news.body, news.active, Number(next.rows[0]!.version), newsAuthorId, news.createdAt],
      );
    }

    for (const complaint of seedComplaints) {
      const submitterId = userIds.get(complaint.employeeNumber);
      if (!submitterId) {
        throw new Error(`No existe el remitente dummy ${complaint.employeeNumber}`);
      }
      await client.query(
        `INSERT INTO quejas
           (id, folio, tipo, categoria_id, gravedad_reportada, gravedad,
            estado_id, remitente_usuario_id, anonima, asunto, descripcion,
            nota_seguimiento, creado_en, actualizado_en, resuelto_en)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, $9, $10, $11, $12, $12, $13)
         ON CONFLICT (id) DO NOTHING`,
        [
          complaint.id,
          complaint.folio,
          complaint.type,
          categoryIds.get(complaint.category),
          complaint.reportedSeverity,
          complaint.severity,
          statusIds.get(complaint.status),
          submitterId,
          complaint.subject,
          complaint.description,
          complaint.followUpNote,
          complaint.createdAt,
          complaint.resolvedAt,
        ],
      );
    }

    for (const event of seedAuditEvents) {
      const actorId = event.actorEmployeeNumber
        ? userIds.get(event.actorEmployeeNumber)
        : null;
      await client.query(
        `INSERT INTO auditoria_eventos
           (id, evento, actor_usuario_id, entidad, entidad_id, detalles,
            creado_en)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
         ON CONFLICT (id) DO NOTHING`,
        [
          event.id,
          event.event,
          actorId,
          event.entity,
          event.entityId,
          JSON.stringify(event.details),
          event.createdAt,
        ],
      );
    }

    await client.query('COMMIT');
    console.log(
      `Seed sintético listo en ${config.databaseUrl.database}: ` +
        `${seedCollaborators.length} cuentas, ${seedComplaints.length} quejas, ` +
        `${seedNews.length} noticias y ${seedAuditEvents.length} eventos`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
};

if (require.main === module) {
  void runSeed().catch((error: unknown) => {
    console.error('No se pudo aplicar el seed sintético:', error);
    process.exitCode = 1;
  });
}
