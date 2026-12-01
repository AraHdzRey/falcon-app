import { isFolioCollision, retryFolioCollision } from './folio-retry';
import { businessHours, parseBusinessHolidays } from '../services/business-hours';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { FalconRole, SessionUser } from '../types/auth';
import type { DirectoryEntry } from '../types/sync';
import type {
  AdminComplaintCategoryView,
  AuditView,
  CategoryMutationResult,
  CollaboratorInput,
  CollaboratorUpdate,
  CollaboratorView,
  ComplaintCategoryView,
  ComplaintFilters,
  ComplaintReportExportDetails,
  ComplaintSeverity,
  ComplaintsSummary,
  ComplaintStatusCode,
  ComplaintStatusUpdate,
  ComplaintTrackingView,
  ComplaintType,
  ComplaintView,
  CreateComplaintCategoryInput,
  CreateComplaintInput,
  DirectoryFilters,
  ModulesRepository,
  NewsFilters,
  NewsView,
  ProfileView,
  UpdateComplaintCategoryInput,
} from '../types/modules';

interface CollaboratorRow {
  id: number;
  employeeNumber: string;
  name: string;
  email: string | null;
  position: string | null;
  area: string | null;
  active: boolean;
  userActive: boolean;
  role: FalconRole;
  updatedAt: string;
}

interface ComplaintRow {
  id: string;
  folio: string;
  type: ComplaintType | null;
  categoryCode: string;
  categoryName: string;
  reportedSeverity: ComplaintSeverity | null;
  severity: ComplaintSeverity | null;
  statusCode: string;
  statusName: string;
  anonymous: boolean;
  subject: string;
  description: string;
  followUpNote: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  submitterUserId: number | null;
  submitterEmployeeNumber: string | null;
  submitterName: string | null;
  submitterEmail: string | null;
  submitterArea: string | null;
  submitterPosition: string | null;
}

const collaboratorSelect = `
  SELECT
    c.id::int AS id,
    c.numero_empleado AS "employeeNumber",
    c.nombre AS name,
    c.correo AS email,
    c.puesto AS position,
    c.area,
    c.activo AS active,
    COALESCE(u.activo, FALSE) AS "userActive",
    u.id::int AS "userId",
    COALESCE(
      (ARRAY_AGG(r.codigo ORDER BY ur.es_principal DESC, r.id)
        FILTER (WHERE r.codigo IS NOT NULL))[1],
      'colaborador'
    ) AS role,
    c.actualizado_en::text AS "updatedAt"
  FROM colaboradores c
  LEFT JOIN usuarios u ON u.colaborador_id = c.id
  LEFT JOIN usuario_roles ur ON ur.usuario_id = u.id
  LEFT JOIN roles r ON r.id = ur.rol_id
`;

const complaintSelect = `
  SELECT
    q.id::text AS id,
    q.folio,
    q.tipo AS type,
    cq.codigo AS "categoryCode",
    cq.nombre AS "categoryName",
    q.gravedad_reportada AS "reportedSeverity",
    q.gravedad AS severity,
    eq.codigo AS "statusCode",
    eq.nombre AS "statusName",
    q.anonima AS anonymous,
    q.asunto AS subject,
    q.descripcion AS description,
    q.nota_seguimiento AS "followUpNote",
    q.creado_en::text AS "createdAt",
    q.actualizado_en::text AS "updatedAt",
    q.resuelto_en::text AS "resolvedAt",
    u.id::int AS "submitterUserId",
    c.numero_empleado AS "submitterEmployeeNumber",
    c.nombre AS "submitterName",
    c.correo AS "submitterEmail",
    c.area AS "submitterArea",
    c.puesto AS "submitterPosition"
  FROM quejas q
  JOIN categorias_queja cq ON cq.id = q.categoria_id
  JOIN estados_queja eq ON eq.id = q.estado_id
  LEFT JOIN usuarios u ON u.id = q.remitente_usuario_id
  LEFT JOIN colaboradores c ON c.id = u.colaborador_id
`;

const toComplaint = (row: ComplaintRow): ComplaintView => ({
  id: row.id,
  folio: row.folio,
  type: row.type,
  category: { code: row.categoryCode, name: row.categoryName },
  reportedSeverity: row.reportedSeverity,
  severity: row.severity,
  status: { code: row.statusCode, name: row.statusName },
  anonymous: row.anonymous,
  subject: row.subject,
  description: row.description,
  followUpNote: row.followUpNote,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
  resolvedAt: row.resolvedAt,
  submitter: row.submitterUserId !== null && row.submitterEmployeeNumber !== null && row.submitterName !== null ? {
    userId: row.submitterUserId,
    employeeNumber: row.submitterEmployeeNumber,
    name: row.submitterName,
    email: row.submitterEmail,
    area: row.submitterArea,
    position: row.submitterPosition,
  } : null,
});

const appendAudit = async (
  client: PoolClient,
  input: {
    event: string;
    actorUserId: number | null;
    entity: string;
    entityId: string | null;
    details: Record<string, unknown>;
  },
): Promise<void> => {
  await client.query(
    `INSERT INTO auditoria_eventos
       (id, evento, actor_usuario_id, entidad, entidad_id, detalles)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [
      randomUUID(),
      input.event,
      input.actorUserId,
      input.entity,
      input.entityId,
      JSON.stringify(input.details),
    ],
  );
};

const findCollaborator = async (
  client: PoolClient,
  id: number,
): Promise<CollaboratorView | null> => {
  const result = await client.query<CollaboratorRow>(
    `${collaboratorSelect}
     WHERE c.id = $1
     GROUP BY c.id, u.id`,
    [id],
  );
  return result.rows[0] ?? null;
};

const findComplaint = async (
  client: PoolClient,
  id: string,
): Promise<ComplaintView | null> => {
  const result = await client.query<ComplaintRow>(
    `${complaintSelect} WHERE q.id = $1`,
    [id],
  );
  return result.rows[0] ? toComplaint(result.rows[0]) : null;
};

const isUniqueViolation = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && 'code' in error &&
  (error as { code?: string }).code === '23505';

const countActiveAdministrators = async (client: PoolClient): Promise<number> => {
  const result = await client.query<{ total: string }>(`
    SELECT COUNT(*)::text AS total
    FROM usuarios u
    JOIN colaboradores c ON c.id = u.colaborador_id
    JOIN usuario_roles ur ON ur.usuario_id = u.id AND ur.es_principal = TRUE
    JOIN roles r ON r.id = ur.rol_id
    WHERE u.activo = TRUE AND c.activo = TRUE
      AND r.codigo = 'administrador'
  `);
  return Number(result.rows[0]?.total ?? 0);
};

const generateFolio = (): string => {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const code = Array.from(
    randomBytes(8),
    (value) => alphabet[value & 31],
  ).join('');
  return `FLC-${code.slice(0, 4)}-${code.slice(4)}`;
};

const withClient = async <T>(
  pool: Pool,
  action: (client: PoolClient) => Promise<T>,
): Promise<T> => {
  const client = await pool.connect();
  try {
    return await action(client);
  } finally {
    client.release();
  }
};

const withTransaction = async <T>(
  pool: Pool,
  action: (client: PoolClient) => Promise<T>,
): Promise<T> =>
  withClient(pool, async (client) => {
    await client.query('BEGIN');
    try {
      const result = await action(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });

export const createModulesRepository = (pool: Pool): ModulesRepository => ({
  async getAdminDashboard() {
    const result = await pool.query<{
      newsPublished: number; newsRetired: number; directoryActive: number;
      total: number; categories: { code: string; name: string; count: number }[];
      byArea: { area: string; total: number; active: number; highOrCritical: number }[];
      activeCreatedAt: Date[]; asOf: Date;
      open: number; inProgress: number; resolved: number; closed: number;
      low: number; medium: number; high: number; critical: number; unclassified: number;
    }>(`
      SELECT
        (SELECT COUNT(*)::int FROM noticias WHERE activo = TRUE) AS "newsPublished",
        (SELECT COUNT(*)::int FROM noticias WHERE activo = FALSE) AS "newsRetired",
        (SELECT COUNT(*)::int FROM colaboradores WHERE activo = TRUE) AS "directoryActive",
        COUNT(*)::int AS total,
        NOW() AS "asOf",
        COALESCE(array_agg(q.creado_en) FILTER (WHERE e.codigo <> 'CLOSED'), ARRAY[]::timestamptz[]) AS "activeCreatedAt",
        (SELECT COALESCE(json_agg(json_build_object('code', c.codigo, 'name', c.nombre, 'count', c.n) ORDER BY c.nombre, c.codigo), '[]'::json)
         FROM (SELECT cat.codigo, cat.nombre, COUNT(*)::int AS n FROM quejas qc
           JOIN categorias_queja cat ON cat.id = qc.categoria_id GROUP BY cat.id) c) AS categories,
        (SELECT COALESCE(json_agg(json_build_object('area', a.area, 'total', a.total, 'active', a.active, 'highOrCritical', a."highOrCritical") ORDER BY a.total DESC, a.area ASC), '[]'::json)
         FROM (
           SELECT
             COALESCE(NULLIF(TRIM(c.area), ''), 'Sin área / Histórico') AS area,
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE e.codigo IN ('RECEIVED', 'UNDER_REVIEW'))::int AS active,
             COUNT(*) FILTER (WHERE q.gravedad IN ('ALTA', 'CRITICA'))::int AS "highOrCritical"
           FROM quejas q
           JOIN estados_queja e ON e.id = q.estado_id
           LEFT JOIN usuarios u ON q.remitente_usuario_id = u.id
           LEFT JOIN colaboradores c ON u.colaborador_id = c.id
           GROUP BY COALESCE(NULLIF(TRIM(c.area), ''), 'Sin área / Histórico')
         ) a) AS "byArea",
        COUNT(*) FILTER (WHERE e.codigo = 'RECEIVED')::int AS open,
        COUNT(*) FILTER (WHERE e.codigo = 'UNDER_REVIEW')::int AS "inProgress",
        COUNT(*) FILTER (WHERE e.codigo = 'RESOLVED')::int AS resolved,
        COUNT(*) FILTER (WHERE e.codigo = 'CLOSED')::int AS closed,
        COUNT(*) FILTER (WHERE q.gravedad = 'BAJA')::int AS low,
        COUNT(*) FILTER (WHERE q.gravedad = 'MEDIA')::int AS medium,
        COUNT(*) FILTER (WHERE q.gravedad = 'ALTA')::int AS high,
        COUNT(*) FILTER (WHERE q.gravedad = 'CRITICA')::int AS critical,
        COUNT(*) FILTER (WHERE q.gravedad IS NULL)::int AS unclassified
      FROM quejas q JOIN estados_queja e ON e.id = q.estado_id
    `);
    const row = result.rows[0];
    if (!row) throw new Error('No se pudieron obtener los indicadores');
    const holidays = parseBusinessHolidays(process.env.FALCON_BUSINESS_HOLIDAYS);
    const deadlines = row.activeCreatedAt.map((created) => businessHours(new Date(created), new Date(row.asOf), holidays));
    const overdue = deadlines.filter((item) => item.overdue).length;
    const nextDueAt = deadlines.filter((item) => !item.overdue).map((item) => item.dueAt).sort()[0] ?? null;
    return {
      news: { published: row.newsPublished, retired: row.newsRetired },
      complaints: { total: row.total, categories: row.categories, byArea: row.byArea,
        responseTime: { averageMinutes: null, sampleSize: 0, definition: 'Primera respuesta: no existe una fecha verificable.' },
        businessDeadline: { provisional: true, active: deadlines.length, overdue, within: deadlines.length - overdue,
          nextDueAt, asOf: new Date(row.asOf).toISOString() },
        open: row.open, inProgress: row.inProgress, resolved: row.resolved, closed: row.closed,
        severity: { low: row.low, medium: row.medium, high: row.high, critical: row.critical, unclassified: row.unclassified } },
      directory: { active: row.directoryActive },
    };
  },

  async listDirectory(filters: DirectoryFilters): Promise<DirectoryEntry[]> {
    const search = filters.search ? `%${filters.search}%` : null;
    const area = filters.area ? `%${filters.area}%` : null;
    const result = await pool.query<DirectoryEntry>(
      `SELECT c.id::int AS id, c.nombre AS name, c.correo AS email,
              c.puesto AS position, c.area AS area
       FROM colaboradores c
       JOIN usuarios u ON u.colaborador_id = c.id AND u.activo = TRUE
       WHERE c.activo = TRUE
         AND ($1::text IS NULL OR c.nombre ILIKE $1 OR
              COALESCE(c.puesto, '') ILIKE $1)
         AND ($2::text IS NULL OR c.area ILIKE $2)
       ORDER BY c.nombre, c.id LIMIT 200`,
      [search, area],
    );
    return result.rows;
  },

  async getProfile(userId: number): Promise<ProfileView | null> {
    const result = await pool.query<CollaboratorRow & { userId: number }>(
      `${collaboratorSelect}
       WHERE u.id = $1 AND c.activo = TRUE AND u.activo = TRUE
       GROUP BY c.id, u.id`,
      [userId],
    );
    return result.rows[0] ?? null;
  },

  async listCollaborators(page, pageSize) {
    const [items, count] = await Promise.all([
      pool.query<CollaboratorRow>(
        `${collaboratorSelect}
         GROUP BY c.id, u.id
         ORDER BY c.nombre, c.id
         LIMIT $1 OFFSET $2`,
        [pageSize, (page - 1) * pageSize],
      ),
      pool.query<{ total: string }>(
        'SELECT COUNT(*)::text AS total FROM colaboradores',
      ),
    ]);
    return { items: items.rows, total: Number(count.rows[0]?.total ?? 0) };
  },

  async createCollaborator(input: CollaboratorInput, actor: SessionUser) {
    try {
      return await withTransaction(pool, async (client) => {
        await client.query(
          'LOCK TABLE usuarios, colaboradores, usuario_roles IN SHARE ROW EXCLUSIVE MODE',
        );

        const role = await client.query<{ id: number }>(
          'SELECT id::int FROM roles WHERE codigo = $1',
          [input.role],
        );
        if (!role.rows[0]) return { status: 'conflict' } as const;
        const collaborator = await client.query<{ id: number }>(
          `INSERT INTO colaboradores
             (numero_empleado, nombre, correo, puesto, area)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id::int`,
          [
            input.employeeNumber,
            input.name,
            input.email,
            input.position,
            input.area,
          ],
        );
        const collaboratorId = collaborator.rows[0]!.id;
        const user = await client.query<{ id: number }>(
          `INSERT INTO usuarios (colaborador_id, password_hash)
           VALUES ($1, $2) RETURNING id::int`,
          [collaboratorId, input.passwordHash],
        );
        await client.query(
          `INSERT INTO usuario_roles (usuario_id, rol_id, es_principal)
           VALUES ($1, $2, TRUE)`,
          [user.rows[0]!.id, role.rows[0].id],
        );
        await appendAudit(client, {
          event: 'COLLABORATOR_CREATED',
          actorUserId: actor.userId,
          entity: 'collaborator',
          entityId: String(collaboratorId),
          details: { employeeNumber: input.employeeNumber, role: input.role },
        });
        return {
          status: 'ok',
          value: (await findCollaborator(client, collaboratorId))!,
        } as const;
      });
    } catch (error) {
      if (isUniqueViolation(error)) return { status: 'conflict' };
      throw error;
    }
  },

  async updateCollaborator(id, input: CollaboratorUpdate, actor) {
    try {
      return await withTransaction(pool, async (client) => {
        await client.query(
          'LOCK TABLE usuarios, colaboradores, usuario_roles IN SHARE ROW EXCLUSIVE MODE',
        );

        const current = await findCollaborator(client, id);
        if (!current) return { status: 'not_found' } as const;

        const role = await client.query<{ id: number }>(
          'SELECT id::int FROM roles WHERE codigo = $1',
          [input.role],
        );
        if (!role.rows[0]) return { status: 'conflict' } as const;

        const user = await client.query<{ id: number }>(
          'SELECT id::int FROM usuarios WHERE colaborador_id = $1',
          [id],
        );
        if (!user.rows[0]) return { status: 'not_found' } as const;

        const roleChanged = current.role !== input.role;

        if (
          roleChanged &&
          current.active &&
          current.userActive &&
          current.role === 'administrador' &&
          input.role !== 'administrador'
        ) {
          if (await countActiveAdministrators(client) <= 1) {
            return { status: 'last_admin' } as const;
          }
        }

        await client.query(
          `UPDATE colaboradores
           SET nombre = $2, correo = $3, puesto = $4, area = $5,
               actualizado_en = NOW()
           WHERE id = $1`,
          [id, input.name, input.email, input.position, input.area],
        );

        if (roleChanged) {
          await client.query(
            'DELETE FROM usuario_roles WHERE usuario_id = $1',
            [user.rows[0].id],
          );

          await client.query(
            `INSERT INTO usuario_roles (usuario_id, rol_id, es_principal)
             VALUES ($1, $2, TRUE)`,
            [user.rows[0].id, role.rows[0].id],
          );

          await client.query(
            `UPDATE usuarios
             SET token_version = token_version + 1,
                 actualizado_en = NOW()
             WHERE id = $1`,
            [user.rows[0].id],
          );
        }

        await appendAudit(client, {
          event: roleChanged
            ? 'ROLE_CHANGED'
            : 'COLLABORATOR_UPDATED',
          actorUserId: actor.userId,
          entity: 'collaborator',
          entityId: String(id),
          details: { fromRole: current.role, toRole: input.role },
        });

        return {
          status: 'ok',
          value: (await findCollaborator(client, id))!,
        } as const;
      });
    } catch (error) {
      if (isUniqueViolation(error)) return { status: 'conflict' };
      throw error;
    }
  },

  async deactivateCollaborator(id, actor) {
    return withTransaction(pool, async (client) => {
      await client.query(
        'LOCK TABLE usuarios, colaboradores, usuario_roles IN SHARE ROW EXCLUSIVE MODE',
      );

      const current = await findCollaborator(client, id);
      if (!current) return { status: 'not_found' } as const;
      if (current.id === actor.collaboratorId) return { status: 'self_action' } as const;
      if (
        current.active &&
        current.userActive &&
        current.role === 'administrador'
      ) {
        if (await countActiveAdministrators(client) <= 1) {
          return { status: 'last_admin' } as const;
        }
      }
      await client.query(
        `UPDATE colaboradores SET activo = FALSE, actualizado_en = NOW()
         WHERE id = $1`,
        [id],
      );
      await client.query(
        `UPDATE usuarios SET activo = FALSE, token_version = token_version + 1,
                            actualizado_en = NOW()
         WHERE colaborador_id = $1`,
        [id],
      );
      await appendAudit(client, {
        event: 'COLLABORATOR_DEACTIVATED',
        actorUserId: actor.userId,
        entity: 'collaborator',
        entityId: String(id),
        details: { employeeNumber: current.employeeNumber },
      });
      return {
        status: 'ok',
        value: (await findCollaborator(client, id))!,
      } as const;
    });
  },

  async reactivateCollaborator(id, actor) {
    return withTransaction(pool, async (client) => {
      await client.query(
        'LOCK TABLE usuarios, colaboradores, usuario_roles IN SHARE ROW EXCLUSIVE MODE',
      );

      const current = await findCollaborator(client, id);
      if (!current) return { status: 'not_found' } as const;
      await client.query(
        `UPDATE colaboradores SET activo = TRUE, actualizado_en = NOW()
         WHERE id = $1`,
        [id],
      );
      await client.query(
        `UPDATE usuarios SET activo = TRUE, token_version = token_version + 1,
                            actualizado_en = NOW()
         WHERE colaborador_id = $1`,
        [id],
      );
      await appendAudit(client, {
        event: 'COLLABORATOR_REACTIVATED',
        actorUserId: actor.userId,
        entity: 'collaborator',
        entityId: String(id),
        details: { employeeNumber: current.employeeNumber },
      });
      return {
        status: 'ok',
        value: (await findCollaborator(client, id))!,
      } as const;
    });
  },

  async listNews(filters: NewsFilters = {}) {
    const escapedSearch = filters.search
      ? `%${filters.search.replace(/[\\%_]/g, '\\$&')}%`
      : null;
    const result = await pool.query<NewsView>(
      `SELECT id::text, titulo AS title, contenido AS body, activo AS active,
              version::int, creado_en::text AS "createdAt",
              actualizado_en::text AS "updatedAt"
       FROM noticias
       WHERE activo = TRUE
         AND ($1::text IS NULL OR
              titulo ILIKE $1 ESCAPE '\\' OR
              contenido ILIKE $1 ESCAPE '\\')
       ORDER BY actualizado_en DESC, id`,
      [escapedSearch],
    );
    return result.rows;
  },

  async getNews(id) {
    const result = await pool.query<NewsView>(
      `SELECT id::text, titulo AS title, contenido AS body, activo AS active,
              version::int, creado_en::text AS "createdAt",
              actualizado_en::text AS "updatedAt"
       FROM noticias WHERE id = $1 AND activo = TRUE`,
      [id],
    );
    return result.rows[0] ?? null;
  },

  async createNews(input, actor) {
    return withTransaction(pool, async (client) => {
      const state = await client.query<{ version: string }>(
        `UPDATE sync_state SET version = version + 1, actualizado_en = NOW()
         WHERE id = 1 RETURNING version::text`,
      );
      const id = randomUUID();
      const result = await client.query<NewsView>(
        `INSERT INTO noticias
           (id, titulo, contenido, version, creado_por)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id::text, titulo AS title, contenido AS body,
                   activo AS active, version::int,
                   creado_en::text AS "createdAt",
                   actualizado_en::text AS "updatedAt"`,
        [id, input.title, input.body, Number(state.rows[0]!.version), actor.userId],
      );
      await appendAudit(client, {
        event: 'NEWS_PUBLISHED',
        actorUserId: actor.userId,
        entity: 'news',
        entityId: id,
        details: { version: result.rows[0]!.version },
      });
      return result.rows[0]!;
    });
  },

  async updateNews(id, input, actor) {
    return withTransaction(pool, async (client) => {
      await client.query('SELECT version FROM sync_state WHERE id = 1 FOR UPDATE');
      const existing = await client.query('SELECT 1 FROM noticias WHERE id = $1 AND activo = TRUE FOR UPDATE', [id]);
      if (!existing.rows[0]) return null;
      const state = await client.query<{ version: string }>(
        `UPDATE sync_state SET version = version + 1, actualizado_en = NOW()
         WHERE id = 1 RETURNING version::text`,
      );
      const result = await client.query<NewsView>(
        `UPDATE noticias
         SET titulo = $2, contenido = $3, version = $4,
             actualizado_en = NOW()
         WHERE id = $1
         RETURNING id::text, titulo AS title, contenido AS body,
                   activo AS active, version::int,
                   creado_en::text AS "createdAt",
                   actualizado_en::text AS "updatedAt"`,
        [id, input.title, input.body, Number(state.rows[0]!.version)],
      );
      await appendAudit(client, {
        event: 'NEWS_UPDATED',
        actorUserId: actor.userId,
        entity: 'news',
        entityId: id,
        details: { version: result.rows[0]!.version },
      });
      return result.rows[0]!;
    });
  },

  async deactivateNews(id, actor) {
    return withTransaction(pool, async (client) => {
      await client.query('SELECT version FROM sync_state WHERE id = 1 FOR UPDATE');
      const existing = await client.query(
        'SELECT 1 FROM noticias WHERE id = $1 AND activo = TRUE FOR UPDATE',
        [id],
      );
      if (!existing.rows[0]) return null;
      const state = await client.query<{ version: string }>(
        `UPDATE sync_state SET version = version + 1, actualizado_en = NOW()
         WHERE id = 1 RETURNING version::text`,
      );
      const result = await client.query<NewsView>(
        `UPDATE noticias
         SET activo = FALSE, version = $2, actualizado_en = NOW()
         WHERE id = $1
         RETURNING id::text, titulo AS title, contenido AS body,
                   activo AS active, version::int,
                   creado_en::text AS "createdAt",
                   actualizado_en::text AS "updatedAt"`,
        [id, Number(state.rows[0]!.version)],
      );
      await appendAudit(client, {
        event: 'NEWS_DEACTIVATED',
        actorUserId: actor.userId,
        entity: 'news',
        entityId: id,
        details: { version: result.rows[0]!.version },
      });
      return result.rows[0]!;
    });
  },

  async listComplaintCategories() {
    const result = await pool.query<ComplaintCategoryView>(`
      SELECT codigo AS code, nombre AS name
      FROM categorias_queja WHERE activo = TRUE ORDER BY nombre, id
    `);
    return result.rows;
  },

  async listAllComplaintCategories() {
    const result = await pool.query<AdminComplaintCategoryView>(`
      SELECT id::int,
             codigo AS code,
             nombre AS name,
             activo AS active,
             creado_en::text AS "createdAt",
             actualizado_en::text AS "updatedAt"
      FROM categorias_queja
      ORDER BY id ASC
    `);
    return result.rows;
  },

  async createComplaintCategory(
    input: CreateComplaintCategoryInput,
    actor: SessionUser,
  ): Promise<CategoryMutationResult> {
    try {
      return await withTransaction(pool, async (client) => {
        const inserted = await client.query<AdminComplaintCategoryView>(
          `INSERT INTO categorias_queja (codigo, nombre, activo)
           VALUES ($1, $2, TRUE)
           RETURNING id::int,
                     codigo AS code,
                     nombre AS name,
                     activo AS active,
                     creado_en::text AS "createdAt",
                     actualizado_en::text AS "updatedAt"`,
          [input.code, input.name],
        );
        const category = inserted.rows[0]!;
        await appendAudit(client, {
          event: 'COMPLAINT_CATEGORY_CREATED',
          actorUserId: actor.userId,
          entity: 'categoria_queja',
          entityId: String(category.id),
          details: {
            codigo: category.code,
            nombre: category.name,
            activo: category.active,
          },
        });
        return { status: 'ok', value: category } as const;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        return { status: 'conflict' } as const;
      }
      throw error;
    }
  },

  async updateComplaintCategory(
    id: number,
    input: UpdateComplaintCategoryInput,
    actor: SessionUser,
  ): Promise<CategoryMutationResult> {
    return withTransaction(pool, async (client) => {
      const currentRes = await client.query<{
        id: number;
        code: string;
        name: string;
        active: boolean;
      }>(
        `SELECT id::int, codigo AS code, nombre AS name, activo AS active
         FROM categorias_queja
         WHERE id = $1
         FOR UPDATE`,
        [id],
      );
      const current = currentRes.rows[0];
      if (!current) {
        return { status: 'not_found' } as const;
      }

      if (input.active === false && current.active) {
        const activeRes = await client.query<{ id: number }>(
          'SELECT id::int FROM categorias_queja WHERE activo = TRUE FOR UPDATE',
        );
        if (!activeRes.rows.some((row) => row.id !== id)) {
          return { status: 'last_active' } as const;
        }
      }

      const nextName = input.name ?? current.name;
      const nextActive = input.active ?? current.active;

      const updatedRes = await client.query<AdminComplaintCategoryView>(
        `UPDATE categorias_queja
         SET nombre = $2,
             activo = $3,
             actualizado_en = NOW()
         WHERE id = $1
         RETURNING id::int,
                   codigo AS code,
                   nombre AS name,
                   activo AS active,
                   creado_en::text AS "createdAt",
                   actualizado_en::text AS "updatedAt"`,
        [id, nextName, nextActive],
      );
      const updated = updatedRes.rows[0]!;
      await appendAudit(client, {
        event: 'COMPLAINT_CATEGORY_UPDATED',
        actorUserId: actor.userId,
        entity: 'categoria_queja',
        entityId: String(updated.id),
        details: {
          codigo: updated.code,
          nombre: updated.name,
          activo: updated.active,
        },
      });
      return { status: 'ok', value: updated } as const;
    });
  },

  async createComplaint(input: CreateComplaintInput, actor: SessionUser) {
    try {
      return await retryFolioCollision(() => withTransaction(pool, async (client) => {
        const category = await client.query<{ id: number }>(
          'SELECT id::int FROM categorias_queja WHERE codigo = $1 AND activo = TRUE',
          [input.categoryCode],
        );
        const status = await client.query<{ id: number }>(
          `SELECT id::int FROM estados_queja WHERE codigo = 'RECEIVED'`,
        );
        if (!category.rows[0] || !status.rows[0]) {
          return { status: 'conflict' } as const;
        }
        const id = randomUUID();
        const folio = generateFolio();
        const inserted = await client.query<{ createdAt: string }>(
          `INSERT INTO quejas
             (id, folio, tipo, categoria_id, gravedad_reportada, gravedad,
              estado_id, remitente_usuario_id, anonima, asunto, descripcion)
           VALUES ($1, $2, $3, $4, $5, $5, $6, $7, FALSE, $8, $9)
           RETURNING creado_en::text AS "createdAt"`,
          [
            id,
            folio,
            input.type,
            category.rows[0].id,
            input.severity,
            status.rows[0].id,
            actor.userId,
            input.subject,
            input.description,
          ],
        );
        await appendAudit(client, {
          event: 'COMPLAINT_CREATED',
          actorUserId: actor.userId,
          entity: 'complaint',
          entityId: id,
          details: {
            type: input.type,
            category: input.categoryCode,
            severity: input.severity,
            status: 'RECEIVED',
          },
        });
        return {
          status: 'ok',
          value: {
            id,
            folio,
            type: input.type,
            reportedSeverity: input.severity,
            severity: input.severity,
            status: 'RECEIVED' as const,
            createdAt: inserted.rows[0]!.createdAt,
          },
        } as const;
      }));
    } catch (error) {
      if (isFolioCollision(error)) return { status: 'conflict' };
      throw error;
    }
  },

  async listMyComplaints(userId, page, pageSize) {
    const [items, count] = await Promise.all([
      pool.query<ComplaintRow>(
        `${complaintSelect}
         WHERE q.remitente_usuario_id = $1
         ORDER BY q.creado_en DESC, q.id
         LIMIT $2 OFFSET $3`,
        [userId, pageSize, (page - 1) * pageSize],
      ),
      pool.query<{ total: string }>(
        'SELECT COUNT(*)::text AS total FROM quejas WHERE remitente_usuario_id = $1',
        [userId],
      ),
    ]);
    return {
      items: items.rows.map(toComplaint),
      total: Number(count.rows[0]?.total ?? 0),
    };
  },

  async getComplaintByFolio(folio) {
    const result = await pool.query<ComplaintTrackingView>(
      `SELECT q.folio,
              q.tipo AS type,
              q.gravedad_reportada AS "reportedSeverity",
              q.gravedad AS severity,
              e.codigo AS status,
              e.nombre AS "statusName",
              q.nota_seguimiento AS "followUpNote",
              q.actualizado_en::text AS "updatedAt",
              q.resuelto_en::text AS "resolvedAt",
              q.remitente_usuario_id::int AS "remitenteUsuarioId"
       FROM quejas q
       JOIN estados_queja e ON e.id = q.estado_id
       WHERE q.folio = $1`,
      [folio],
    );
    return result.rows[0] ?? null;
  },

  async trackComplaint(folio) {
    return this.getComplaintByFolio(folio);
  },

  async listComplaints(page, pageSize, filters: ComplaintFilters = {}) {
    const filterParams = [
      filters.status ?? null,
      filters.severity ?? null,
      filters.type ?? null,
      filters.category ?? null,
      filters.from ?? null,
      filters.to ?? null,
    ];
    const whereClause = `
      WHERE ($1::text IS NULL OR eq.codigo = $1)
        AND ($2::text IS NULL OR q.gravedad = $2)
        AND ($3::text IS NULL OR q.tipo = $3)
        AND ($4::text IS NULL OR cq.codigo = $4)
        AND ($5::timestamptz IS NULL OR q.creado_en >= $5::timestamptz)
        AND ($6::timestamptz IS NULL OR q.creado_en <= $6::timestamptz)
    `;
    const baseFrom = `
      FROM quejas q
      JOIN categorias_queja cq ON cq.id = q.categoria_id
      JOIN estados_queja eq ON eq.id = q.estado_id
    `;

    const [items, count, severityRows, statusRows] = await Promise.all([
      pool.query<ComplaintRow>(
        `${complaintSelect}
         ${whereClause}
         ORDER BY q.creado_en DESC, q.id
         LIMIT $7 OFFSET $8`,
        [...filterParams, pageSize, (page - 1) * pageSize],
      ),
      pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total ${baseFrom} ${whereClause}`,
        filterParams,
      ),
      pool.query<{ severity: ComplaintSeverity | null; total: string }>(
        `SELECT q.gravedad AS severity, COUNT(*)::text AS total
         ${baseFrom}
         ${whereClause}
         GROUP BY q.gravedad`,
        filterParams,
      ),
      pool.query<{ status: ComplaintStatusCode; total: string }>(
        `SELECT eq.codigo AS status, COUNT(*)::text AS total
         ${baseFrom}
         ${whereClause}
         GROUP BY eq.codigo`,
        filterParams,
      ),
    ]);

    const summary: ComplaintsSummary = {
      bySeverity: { BAJA: 0, MEDIA: 0, ALTA: 0, CRITICA: 0 },
      byStatus: { RECEIVED: 0, UNDER_REVIEW: 0, RESOLVED: 0, CLOSED: 0 },
    };

    for (const row of severityRows.rows) {
      if (row.severity !== null && row.severity in summary.bySeverity) {
        summary.bySeverity[row.severity] = Number(row.total);
      }
    }
    for (const row of statusRows.rows) {
      if (row.status in summary.byStatus) {
        summary.byStatus[row.status] = Number(row.total);
      }
    }

    return {
      items: items.rows.map(toComplaint),
      total: Number(count.rows[0]?.total ?? 0),
      summary,
    };
  },

  async getComplaint(id) {
    return withClient(pool, (client) => findComplaint(client, id));
  },

  async updateComplaintStatus(id, input: ComplaintStatusUpdate, actor) {
    return withTransaction(pool, async (client) => {
      const current = await findComplaint(client, id);
      if (!current) return { status: 'not_found' } as const;

      const nextStatusCode =
        input.statusCode ?? (current.status.code as ComplaintStatusCode);
      const status = await client.query<{ id: number }>(
        'SELECT id::int FROM estados_queja WHERE codigo = $1',
        [nextStatusCode],
      );
      if (!status.rows[0]) return { status: 'conflict' } as const;

      const nextSeverity = input.severity ?? current.severity;
      const nextFollowUpNote =
        input.followUpNote !== undefined
          ? input.followUpNote
          : current.followUpNote;

      await client.query(
        `UPDATE quejas
         SET estado_id = $2,
             gravedad = $3,
             nota_seguimiento = $4,
             actualizado_en = NOW(),
             resuelto_en = CASE
               WHEN $5 IN ('RESOLVED', 'CLOSED') THEN COALESCE(resuelto_en, NOW())
               ELSE NULL
             END
         WHERE id = $1`,
        [id, status.rows[0].id, nextSeverity, nextFollowUpNote, nextStatusCode],
      );
      await appendAudit(client, {
        event: 'COMPLAINT_STATUS_CHANGED',
        actorUserId: actor.userId,
        entity: 'complaint',
        entityId: id,
        details: {
          fromStatus: current.status.code,
          toStatus: nextStatusCode,
          fromSeverity: current.severity,
          toSeverity: nextSeverity,
        },
      });
      return {
        status: 'ok',
        value: (await findComplaint(client, id))!,
      } as const;
    });
  },

  async recordComplaintReportExport(
    actor: SessionUser,
    details: ComplaintReportExportDetails,
  ): Promise<void> {
    await withClient(pool, async (client) => {
      const auditDetails: Record<string, unknown> = {
        scope: details.scope,
        totalItems: details.totalItems,
      };
      if (details.folio !== undefined) {
        auditDetails.folio = details.folio;
      }
      if (details.filters !== undefined) {
        auditDetails.filters = details.filters;
      }
      await appendAudit(client, {
        event: 'COMPLAINT_REPORT_EXPORTED',
        actorUserId: actor.userId,
        entity: 'complaint',
        entityId: details.complaintId ?? null,
        details: auditDetails,
      });
    });
  },

  async listAudit(page, pageSize, scope = 'technical') {
    const fullAccess = scope === 'full';

    const allowedEvents = `
      (
        (a.entidad = 'session'
          AND a.evento = 'ADMIN_LOGIN')
        OR
        (a.entidad = 'collaborator'
          AND a.evento IN (
            'COLLABORATOR_CREATED',
            'COLLABORATOR_UPDATED',
            'COLLABORATOR_DEACTIVATED',
            'COLLABORATOR_REACTIVATED',
            'ROLE_CHANGED'
          ))
        OR
        (a.entidad = 'news'
          AND a.evento IN (
            'NEWS_PUBLISHED',
            'NEWS_UPDATED',
            'NEWS_DEACTIVATED'
          ))
        OR
        (a.entidad = 'categoria_queja'
          AND a.evento IN (
            'COMPLAINT_CATEGORY_CREATED',
            'COMPLAINT_CATEGORY_UPDATED'
          ))
      )
    `;

    const whereClause = fullAccess
      ? ''
      : `WHERE ${allowedEvents}`;

    const privateColumns = fullAccess
      ? `
          c.numero_empleado AS "actorEmployeeNumber",
          a.entidad_id AS "entityId",
          a.detalles AS details
        `
      : `
          NULL::text AS "actorEmployeeNumber",
          NULL::text AS "entityId",
          '{}'::jsonb AS details
        `;

    const actorJoins = fullAccess
      ? `
          LEFT JOIN usuarios u ON u.id = a.actor_usuario_id
          LEFT JOIN colaboradores c ON c.id = u.colaborador_id
        `
      : '';

    const [items, count] = await Promise.all([
      pool.query<AuditView>(
        `SELECT a.id::text,
                a.evento AS event,
                a.entidad AS entity,
                ${privateColumns},
                to_char(
                  a.creado_en AT TIME ZONE 'UTC',
                  'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'
                ) AS "createdAt"
         FROM auditoria_eventos a
         ${actorJoins}
         ${whereClause}
         ORDER BY a.creado_en DESC, a.id
         LIMIT $1 OFFSET $2`,
        [pageSize, (page - 1) * pageSize],
      ),
      pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM auditoria_eventos a
         ${whereClause}`,
      ),
    ]);

    return {
      items: items.rows,
      total: Number(count.rows[0]?.total ?? 0),
    };
  },
});
