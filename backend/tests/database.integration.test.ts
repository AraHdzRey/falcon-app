import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app';
import { createPool } from '../src/config/database';
import { loadConfig } from '../src/config/env';
import { assertTestDatabase } from '../src/database/safety';
import { createPostgresRepository } from '../src/repositories/postgres.repository';
import { createModulesRepository } from '../src/repositories/modules.repository';
import { createTokenService } from '../src/services/token.service';

test(
  'falcon_test valida autenticación, roles y privacidad',
  { skip: process.env.RUN_DB_INTEGRATION !== '1' },
  async () => {
  const password = process.env.DEMO_PASSWORD;
  assert.ok(password, 'DEMO_PASSWORD es obligatorio para test:db');

  const config = loadConfig();
  assertTestDatabase(config);
  const pool = createPool(config);
  const repository = createPostgresRepository(pool);
  const modulesRepository = createModulesRepository(pool);
  const appDependencies = {
    authRepository: repository,
    healthRepository: repository,
    syncRepository: repository,
    modulesRepository,
    tokens: createTokenService(config.jwtSecret),
  };

  let app = createApp(appDependencies);

  try {
    const validAdmin = await request(app)
      .post('/auth/login')
      .send({ employeeId: 'TI001', password })
      .expect(200);
    assert.equal(validAdmin.body.user.role, 'administrador');
    assert.equal('passwordHash' in validAdmin.body.user, false);
    const adminToken = String(validAdmin.body.token);
    const adminUserId = Number(validAdmin.body.user.id);
    const adminLoginAudit = await pool.query<{
      actorUserId: string;
      entityId: string;
    }>(
      `SELECT actor_usuario_id::text AS "actorUserId",
              entidad_id AS "entityId"
       FROM auditoria_eventos
       WHERE evento = 'ADMIN_LOGIN' AND actor_usuario_id = $1
       ORDER BY creado_en DESC
       LIMIT 1`,
      [adminUserId],
    );
    assert.equal(adminLoginAudit.rows[0]?.actorUserId, String(adminUserId));
    assert.equal(adminLoginAudit.rows[0]?.entityId, String(adminUserId));

    await request(app)
      .post('/auth/login')
      .send({ employeeId: 'TI001', password: 'incorrecta-sintetica' })
      .expect(401);
    await request(app)
      .post('/auth/login')
      .send({ employeeId: 'NO_EXISTE', password })
      .expect(401);

    const inactive = await pool.query<{ id: number }>(`
      SELECT u.id
      FROM usuarios u
      JOIN colaboradores c ON c.id = u.colaborador_id
      WHERE c.numero_empleado = 'TI002'
    `);
    const inactiveId = inactive.rows[0]?.id;
    assert.ok(inactiveId);
    await pool.query('UPDATE usuarios SET activo = FALSE WHERE id = $1', [
      inactiveId,
    ]);
    try {
      await request(app)
        .post('/auth/login')
        .send({ employeeId: 'TI002', password })
        .expect(401);
    } finally {
      await pool.query('UPDATE usuarios SET activo = TRUE WHERE id = $1', [
        inactiveId,
      ]);
    }

    const validCollaborator = await request(app)
      .post('/auth/login')
      .send({ employeeId: 'TI002', password })
      .expect(200);
    const collaboratorToken = String(validCollaborator.body.token);

    await request(app)
      .get('/admin/ping')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app)
      .get('/admin/ping')
      .set('Authorization', `Bearer ${collaboratorToken}`)
      .expect(403);

    const changes = await request(app)
      .get('/sync/changes?sinceVersion=0')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const serializedDirectory = JSON.stringify(changes.body.directory);
    assert.doesNotMatch(serializedDirectory, /curp|rfc|passwordHash/i);

    const directory = await request(app)
      .get('/directory?area=TI')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.ok(directory.body.items.length > 0);
    assert.ok(
      directory.body.items.every(
        (item: { area?: unknown }) =>
          typeof item.area === 'string' && item.area.toLowerCase().includes('ti'),
      ),
    );
    assert.doesNotMatch(JSON.stringify(directory.body), /password|tokenVersion|curp|rfc/i);

    const syntheticEmployee = `QA${Date.now().toString(36).toUpperCase()}`;
    const createdCollaborator = await request(app)
      .post('/admin/collaborators')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        employeeNumber: syntheticEmployee,
        name: 'Integración Sintética',
        email: `${syntheticEmployee.toLowerCase()}@example.test`,
        position: 'Analista QA',
        area: 'TI',
        role: 'colaborador',
        temporaryPassword: password,
      })
      .expect(201);
    const collaboratorId = Number(createdCollaborator.body.collaborator.id);
    assert.ok(collaboratorId > 0);
    assert.equal('temporaryPassword' in createdCollaborator.body.collaborator, false);

    const readSyntheticTokenVersion = async (): Promise<number> => {
      const result = await pool.query<{ version: number }>(
        `SELECT token_version AS version
         FROM usuarios
         WHERE colaborador_id = $1`,
        [collaboratorId],
      );
      const row = result.rows[0];
      assert.ok(row);
      return row.version;
    };

    const initialVersion = await readSyntheticTokenVersion();
    assert.equal(initialVersion, 0);

    // El sexto intento debe activar el limitador real.
    await request(app)
      .post('/auth/login')
      .send({ employeeId: syntheticEmployee, password })
      .expect(429);

    console.log('Rate limiter de autenticacion: OK');

    // Nueva instancia para aislar el contador de solicitudes.
    // Se conservan PostgreSQL y el servicio de tokens.
    app = createApp(appDependencies);

    const syntheticLogin = await request(app)
      .post('/auth/login')
      .send({ employeeId: syntheticEmployee, password })
      .expect(200);

    assert.equal(syntheticLogin.body.user.role, 'colaborador');

    const originalToken = String(syntheticLogin.body.token);

    const updatedProfile = {
      name: 'Integración Sintética Actualizada',
      email: `${syntheticEmployee.toLowerCase()}@example.test`,
      position: 'Especialista QA',
      area: 'TI',
    };

    // Editar datos personales no debe revocar sesiones.
    await request(app)
      .put(`/admin/collaborators/${collaboratorId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...updatedProfile, role: 'colaborador' })
      .expect(200);

    assert.equal(await readSyntheticTokenVersion(), initialVersion);

    await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${originalToken}`)
      .expect(200);

    // Cambiar el rol debe revocar el token anterior.
    await request(app)
      .put(`/admin/collaborators/${collaboratorId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...updatedProfile, role: 'ti' })
      .expect(200);

    assert.equal(await readSyntheticTokenVersion(), initialVersion + 1);

    await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${originalToken}`)
      .expect(401);

    const technicalLogin = await request(app)
      .post('/auth/login')
      .send({ employeeId: syntheticEmployee, password })
      .expect(200);

    assert.equal(technicalLogin.body.user.role, 'ti');

    const technicalToken = String(technicalLogin.body.token);

    // Confidencialidad real de auditoria en PostgreSQL.
    const auditDatabaseCheck = await pool.query<{ name: string }>(
      'SELECT current_database() AS name',
    );

    assert.equal(auditDatabaseCheck.rows[0]?.name, 'falcon_test');

    // Instancia independiente para no alterar el limitador
    // de las pruebas de revocacion.
    const auditApp = createApp(appDependencies);

    const auditorLogin = await request(auditApp)
      .post('/auth/login')
      .send({ employeeId: 'TI006', password })
      .expect(200);

    assert.equal(auditorLogin.body.user.role, 'auditor');

    const auditorToken = String(auditorLogin.body.token);

    const { randomUUID } = await import('node:crypto');

    const auditFixtures = [
      { event: 'ADMIN_LOGIN', entity: 'session', allowed: true },
      { event: 'ROLE_CHANGED', entity: 'collaborator', allowed: true },
      { event: 'NEWS_PUBLISHED', entity: 'news', allowed: true },
      { event: 'COMPLAINT_CREATED', entity: 'complaint', allowed: false },
      { event: 'COMPLAINT_STATUS_CHANGED', entity: 'complaint', allowed: false },
      { event: 'COMPLAINT_REPORT_EXPORTED', entity: 'complaint', allowed: false },
      { event: 'QA_UNKNOWN_EVENT', entity: 'news', allowed: false },
      { event: 'NEWS_PUBLISHED', entity: 'complaint', allowed: false },
    ].map((fixture) => ({
      ...fixture,
      id: randomUUID(),
    }));

    const fixtureIds = auditFixtures.map((fixture) => fixture.id);

    const privateMarker = `QA_PRIVATE_${randomUUID()}`;

    const fixtureDate = '2026-01-15T18:30:45.123Z';

    const allowedPairs = new Set([
      'session:ADMIN_LOGIN',
      'collaborator:COLLABORATOR_CREATED',
      'collaborator:COLLABORATOR_UPDATED',
      'collaborator:COLLABORATOR_DEACTIVATED',
      'collaborator:COLLABORATOR_REACTIVATED',
      'collaborator:ROLE_CHANGED',
      'news:NEWS_PUBLISHED',
      'news:NEWS_UPDATED',
    ]);

    const readAllAuditPages = async (token: string) => {
      const pageSize = 5;
      const items: Array<{
        id: string;
        event: string;
        entity: string;
        actorEmployeeNumber: string | null;
        entityId: string | null;
        details: Record<string, unknown>;
        createdAt: string;
      }> = [];

      let expectedTotal: number | undefined;

      for (let page = 1; ; page += 1) {
        const response = await request(auditApp)
          .get(`/admin/audit?page=${page}&pageSize=${pageSize}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);

        assert.equal(response.body.status, 'ok');
        assert.equal(response.body.page, page);
        assert.equal(response.body.pageSize, pageSize);
        assert.ok(Array.isArray(response.body.items));

        const total = Number(response.body.total);

        assert.ok(Number.isSafeInteger(total));
        assert.ok(total >= 0);

        if (expectedTotal === undefined) {
          expectedTotal = total;
        }

        assert.equal(total, expectedTotal);
        assert.ok(response.body.items.length <= pageSize);

        items.push(...response.body.items);

        assert.ok(items.length <= total);

        if (page >= Math.max(1, Math.ceil(total / pageSize))) {
          break;
        }

        assert.equal(response.body.items.length, pageSize);
      }

      assert.equal(items.length, expectedTotal);
      assert.equal(new Set(items.map((item) => item.id)).size, items.length);

      return { items, total: expectedTotal };
    };

    try {
      // Registros exclusivamente sinteticos.
      for (const fixture of auditFixtures) {
        await pool.query(
          `INSERT INTO auditoria_eventos (
             id,
             evento,
             actor_usuario_id,
             entidad,
             entidad_id,
             detalles,
             creado_en
           )
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::timestamptz)`,
          [
            fixture.id,
            fixture.event,
            adminUserId,
            fixture.entity,
            fixture.id,
            JSON.stringify({
              synthetic: true,
              marker: privateMarker,
            }),
            fixtureDate,
          ],
        );
      }

      // Referencia independiente del resultado de la API.
      const databaseEvents = await pool.query<{
        id: string;
        event: string;
        entity: string;
      }>(`
        SELECT id::text,
               evento AS event,
               entidad AS entity
        FROM auditoria_eventos
        ORDER BY creado_en DESC, id
      `);

      const expectedFullIds = databaseEvents.rows.map(
        (item) => item.id,
      );

      const expectedTechnicalIds = databaseEvents.rows
        .filter((item) =>
          allowedPairs.has(`${item.entity}:${item.event}`),
        )
        .map((item) => item.id);

      assert.ok(expectedFullIds.length > expectedTechnicalIds.length);

      // Administrador: acceso completo.
      const fullAudit = await readAllAuditPages(adminToken);

      assert.equal(fullAudit.total, expectedFullIds.length);

      assert.deepEqual(
        fullAudit.items.map((item) => item.id),
        expectedFullIds,
      );

      for (const fixture of auditFixtures) {
        const item = fullAudit.items.find(
          (event) => event.id === fixture.id,
        );

        assert.ok(item);
        assert.equal(item.actorEmployeeNumber, 'TI001');
        assert.equal(item.entityId, fixture.id);
        assert.equal(item.details.marker, privateMarker);
        assert.equal(item.createdAt, fixtureDate);
      }

      console.log('Auditoria completa de Administrador: OK');

      // TI y auditor: mismo alcance tecnico restringido.
      for (const [role, token] of [
        ['TI', technicalToken],
        ['Auditor', auditorToken],
      ] as const) {
        const technicalAudit = await readAllAuditPages(token);

        assert.equal(
          technicalAudit.total,
          expectedTechnicalIds.length,
        );

        assert.deepEqual(
          technicalAudit.items.map((item) => item.id),
          expectedTechnicalIds,
        );

        for (const item of technicalAudit.items) {
          assert.ok(
            allowedPairs.has(`${item.entity}:${item.event}`),
          );

          assert.equal(item.actorEmployeeNumber, null);
          assert.equal(item.entityId, null);
          assert.deepEqual(item.details, {});

          assert.equal(
            new Date(item.createdAt).toISOString(),
            item.createdAt,
          );
        }

        for (const fixture of auditFixtures) {
          const item = technicalAudit.items.find(
            (event) => event.id === fixture.id,
          );

          assert.equal(Boolean(item), fixture.allowed);

          if (item) {
            assert.equal(item.createdAt, fixtureDate);
          }
        }

        assert.equal(
          JSON.stringify(technicalAudit).includes(privateMarker),
          false,
        );

        const outsidePage =
          Math.ceil(technicalAudit.total / 5) + 1;

        const emptyPage = await request(auditApp)
          .get(`/admin/audit?page=${outsidePage}&pageSize=5`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200);

        assert.deepEqual(emptyPage.body.items, []);
        assert.equal(emptyPage.body.total, technicalAudit.total);

        console.log(`Confidencialidad PostgreSQL ${role}: OK`);
        console.log(`Conteo y paginacion ${role}: OK`);
      }

      // Validar tambien las fechas del historial completo.
      for (const item of fullAudit.items) {
        assert.equal(
          new Date(item.createdAt).toISOString(),
          item.createdAt,
        );
      }

      console.log('Fechas ISO 8601 en PostgreSQL: OK');

      await request(auditApp)
        .get('/admin/audit')
        .expect(401);

      await request(auditApp)
        .get('/admin/audit')
        .set('Authorization', `Bearer ${collaboratorToken}`)
        .expect(403);

      // Los parametros externos no pueden ampliar el alcance.
      const attemptedFullAccess = await request(auditApp)
        .get('/admin/audit?page=1&pageSize=5&scope=full&role=administrador')
        .set('Authorization', `Bearer ${technicalToken}`)
        .expect(200);

      assert.equal(
        attemptedFullAccess.body.total,
        expectedTechnicalIds.length,
      );

      assert.deepEqual(
        attemptedFullAccess.body.items.map(
          (item: { id: string }) => item.id,
        ),
        expectedTechnicalIds.slice(0, 5),
      );

      console.log('Elevacion de permisos por parametros bloqueada: OK');
    } finally {
      // Eliminar exclusivamente los eventos creados por esta prueba.
      await pool.query(
        'DELETE FROM auditoria_eventos WHERE id = ANY($1::uuid[])',
        [fixtureIds],
      );

      const remainingFixtures = await pool.query<{ total: string }>(
        `SELECT COUNT(*)::text AS total
         FROM auditoria_eventos
         WHERE id = ANY($1::uuid[])`,
        [fixtureIds],
      );

      assert.equal(remainingFixtures.rows[0]?.total, '0');

      console.log('Eventos sinteticos temporales eliminados: OK');
    }

    await request(app)
      .get('/admin/collaborators')
      .set('Authorization', `Bearer ${technicalToken}`)
      .expect(403);

    // Guardar el mismo rol no debe revocar la sesión.
    await request(app)
      .put(`/admin/collaborators/${collaboratorId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...updatedProfile, role: 'ti' })
      .expect(200);

    assert.equal(await readSyntheticTokenVersion(), initialVersion + 1);

    await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${technicalToken}`)
      .expect(200);

    // Restaurar el perfil Usuario debe revocar el token de TI.
    await request(app)
      .put(`/admin/collaborators/${collaboratorId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...updatedProfile, role: 'colaborador' })
      .expect(200);

    assert.equal(await readSyntheticTokenVersion(), initialVersion + 2);

    await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${technicalToken}`)
      .expect(401);

    const restoredLogin = await request(app)
      .post('/auth/login')
      .send({ employeeId: syntheticEmployee, password })
      .expect(200);

    assert.equal(restoredLogin.body.user.role, 'colaborador');

    const restoredToken = String(restoredLogin.body.token);

    await request(app)
      .get('/admin/audit')
      .set('Authorization', `Bearer ${restoredToken}`)
      .expect(403);

    // Desactivar debe revocar la sesión vigente.
    await request(app)
      .patch(`/admin/collaborators/${collaboratorId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(await readSyntheticTokenVersion(), initialVersion + 3);

    await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${restoredToken}`)
      .expect(401);

    await request(app)
      .post('/auth/login')
      .send({ employeeId: syntheticEmployee, password })
      .expect(401);

    // Reactivar no debe recuperar los tokens anteriores.
    await request(app)
      .patch(`/admin/collaborators/${collaboratorId}/reactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    assert.equal(await readSyntheticTokenVersion(), initialVersion + 4);

    for (const staleToken of [originalToken, technicalToken, restoredToken]) {
      await request(app)
        .get('/auth/me')
        .set('Authorization', `Bearer ${staleToken}`)
        .expect(401);
    }

    const reactivatedLogin = await request(app)
      .post('/auth/login')
      .send({ employeeId: syntheticEmployee, password })
      .expect(200);

    assert.equal(reactivatedLogin.body.user.role, 'colaborador');

    console.log('Revocacion de sesiones y permisos: OK');

    const news = await request(app)
      .post('/news')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Noticia de integración sintética',
        body: 'Contenido ficticio para validar REST y sincronización.',
      })
      .expect(201);
    const newsId = String(news.body.news.id);
    const firstVersion = Number(news.body.news.version);
    assert.ok(firstVersion > 0);
    const syncedNews = await request(app)
      .get(`/sync/changes?sinceVersion=${firstVersion - 1}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.ok(syncedNews.body.news.some((item: { id: string }) => item.id === newsId));
    const updatedNews = await request(app)
      .patch(`/news/${newsId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Noticia de integración actualizada',
        body: 'Contenido ficticio actualizado.',
      })
      .expect(200);
    assert.ok(Number(updatedNews.body.news.version) > firstVersion);

    await request(app).get('/complaint-categories').expect(401);
    await request(app).get('/complaints/mine').expect(401);
    await request(app)
      .post('/complaints')
      .send({
        type: 'QUEJA',
        categoryCode: 'PROCESOS',
        severity: 'MEDIA',
        subject: 'Sin sesión',
        description: 'Debe rechazarse con 401.',
      })
      .expect(401);

    await request(app)
      .post('/complaints')
      .set('Authorization', `Bearer ${collaboratorToken}`)
      .send({
        type: 'QUEJA',
        categoryCode: 'PROCESOS',
        severity: 'MEDIA',
        anonymous: true,
        subject: 'Queja anónima prohibida',
        description: 'El módulo Falcón te escucha no admite anonimato.',
      })
      .expect(400);

    const identifiedComplaint = await request(app)
      .post('/complaints')
      .set('Authorization', `Bearer ${collaboratorToken}`)
      .send({
        type: 'INCIDENCIA',
        categoryCode: 'PROCESOS',
        severity: 'ALTA',
        subject: 'Incidencia identificada sintética',
        description: 'Descripción ficticia para integración de Falcón te escucha.',
      })
      .expect(201);
    const identifiedFolio = String(identifiedComplaint.body.complaint.folio);
    assert.equal(identifiedComplaint.body.complaint.type, 'INCIDENCIA');
    assert.equal(identifiedComplaint.body.complaint.reportedSeverity, 'ALTA');
    assert.equal(identifiedComplaint.body.complaint.severity, 'ALTA');
    assert.equal(identifiedComplaint.body.complaint.status, 'RECEIVED');

    const identifiedRow = await pool.query<{
      id: string;
      submitter: number | null;
      anonymous: boolean;
      type: string;
      reportedSeverity: string;
      severity: string;
    }>(
      `SELECT id::text,
              remitente_usuario_id::int AS submitter,
              anonima AS anonymous,
              tipo AS type,
              gravedad_reportada AS "reportedSeverity",
              gravedad AS severity
       FROM quejas WHERE folio = $1`,
      [identifiedFolio],
    );
    assert.ok(identifiedRow.rows[0]?.submitter);
    assert.equal(identifiedRow.rows[0]?.anonymous, false);
    assert.equal(identifiedRow.rows[0]?.type, 'INCIDENCIA');
    assert.equal(identifiedRow.rows[0]?.reportedSeverity, 'ALTA');
    assert.equal(identifiedRow.rows[0]?.severity, 'ALTA');

    const mine = await request(app)
      .get('/complaints/mine')
      .set('Authorization', `Bearer ${collaboratorToken}`)
      .expect(200);
    assert.ok(
      mine.body.items.some(
        (item: { folio: string; submitter: { employeeNumber: string } }) =>
          item.folio === identifiedFolio &&
          item.submitter.employeeNumber === 'TI002',
      ),
    );

    const tracking = await request(app)
      .get(`/complaints/track/${identifiedFolio}`)
      .set('Authorization', `Bearer ${collaboratorToken}`)
      .expect(200);
    assert.deepEqual(Object.keys(tracking.body.complaint).sort(), [
      'folio',
      'followUpNote',
      'reportedSeverity',
      'resolvedAt',
      'severity',
      'status',
      'statusName',
      'type',
      'updatedAt',
    ]);

    // Las pruebas de privacidad tienen su propio contador.
    app = createApp(appDependencies);

    const otherLogin = await request(app)
      .post('/auth/login')
      .send({ employeeId: 'TI004', password })
      .expect(200);
    const otherToken = String(otherLogin.body.token);

    await request(app)
      .get(`/complaints/track/${identifiedFolio}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(404);

    await request(app)
      .get('/admin/complaints')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(403);

    const resolvedComplaint = await request(app)
      .patch(`/admin/complaints/${identifiedRow.rows[0]!.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        statusCode: 'RESOLVED',
        severity: 'CRITICA',
        followUpNote: 'Incidencia atendida y reclasificada por Administración.',
      })
      .expect(200);
    assert.equal(resolvedComplaint.body.complaint.status.code, 'RESOLVED');
    assert.equal(resolvedComplaint.body.complaint.reportedSeverity, 'ALTA');
    assert.equal(resolvedComplaint.body.complaint.severity, 'CRITICA');
    assert.ok(resolvedComplaint.body.complaint.resolvedAt);

    const closedComplaint = await request(app)
      .patch(`/admin/complaints/${identifiedRow.rows[0]!.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ statusCode: 'CLOSED' })
      .expect(200);
    assert.equal(
      closedComplaint.body.complaint.resolvedAt,
      resolvedComplaint.body.complaint.resolvedAt,
    );

    const adminList = await request(app)
      .get('/admin/complaints?severity=CRITICA&type=INCIDENCIA&status=CLOSED')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.ok(adminList.body.total >= 1);
    assert.ok(adminList.body.summary.bySeverity.CRITICA >= 1);
    assert.ok(adminList.body.summary.byStatus.CLOSED >= 1);

    const summaryPdf = await request(app)
      .get('/admin/complaints/report.pdf?severity=CRITICA')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.match(String(summaryPdf.headers['content-type']), /^application\/pdf/);
    assert.equal(summaryPdf.headers['cache-control'], 'no-store');

    const detailPdf = await request(app)
      .get(`/admin/complaints/${identifiedRow.rows[0]!.id}/report.pdf`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.match(String(detailPdf.headers['content-type']), /^application\/pdf/);
    assert.equal(
      detailPdf.headers['content-disposition'],
      `attachment; filename="falcon-te-escucha-${identifiedFolio}.pdf"`,
    );

    await request(app)
      .get('/admin/audit?page=1&pageSize=100')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const privacy = await pool.query<{
      anonymous_count: string;
      unlinked_complaints: string;
      sensitive_audit_details: string;
    }>(`
      SELECT
        (SELECT COUNT(*) FROM quejas WHERE anonima = TRUE)::text
          AS anonymous_count,
        (SELECT COUNT(*) FROM quejas WHERE remitente_usuario_id IS NULL)::text
          AS unlinked_complaints,
        (SELECT COUNT(*) FROM auditoria_eventos
          WHERE detalles::text ~* '(password|jwt|secret|token)')::text
          AS sensitive_audit_details
    `);
    assert.deepEqual(privacy.rows[0], {
      anonymous_count: '0',
      unlinked_complaints: '0',
      sensitive_audit_details: '0',
    });

    await request(app)
      .post('/auth/logout')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(401);

    // Concurrencia administrativa: exclusivamente falcon_test.
    const databaseCheck = await pool.query<{ name: string }>(
      'SELECT current_database() AS name',
    );
    assert.equal(databaseCheck.rows[0]?.name, 'falcon_test');

    const readActiveAdmins = async () => {
      const result = await pool.query<{
        collaboratorId: number;
        employeeNumber: string;
      }>(`
        SELECT c.id::int AS "collaboratorId",
               c.numero_empleado AS "employeeNumber"
        FROM colaboradores c
        JOIN usuarios u ON u.colaborador_id = c.id
        JOIN usuario_roles ur ON ur.usuario_id = u.id
        JOIN roles r ON r.id = ur.rol_id
        WHERE c.activo = TRUE
          AND u.activo = TRUE
          AND ur.es_principal = TRUE
          AND r.codigo = 'administrador'
        ORDER BY c.numero_empleado
      `);
      return result.rows;
    };

    const initialAdmins = await readActiveAdmins();

    assert.deepEqual(
      initialAdmins.map((item) => item.employeeNumber),
      ['TI001', 'TI007', 'TI013', 'TI019'],
    );

    const adminIds = initialAdmins.map(
      (item) => item.collaboratorId,
    );

    const firstAdmin = initialAdmins[0]!;
    const secondAdmin = initialAdmins[1]!;

    const temporaryInactiveIds = [
      initialAdmins[2]!.collaboratorId,
      initialAdmins[3]!.collaboratorId,
    ];

    try {
      // Preparar exactamente dos administradores activos.
      await pool.query(
        `UPDATE usuarios
         SET activo = FALSE,
             token_version = token_version + 1
         WHERE colaborador_id = ANY($1::bigint[])`,
        [temporaryInactiveIds],
      );

      assert.equal((await readActiveAdmins()).length, 2);

      app = createApp(appDependencies);

      const firstLogin = await request(app)
        .post('/auth/login')
        .send({ employeeId: firstAdmin.employeeNumber, password })
        .expect(200);

      const secondLogin = await request(app)
        .post('/auth/login')
        .send({ employeeId: secondAdmin.employeeNumber, password })
        .expect(200);

      const firstToken = String(firstLogin.body.token);
      const secondToken = String(secondLogin.body.token);

      // Dos administradores intentan desactivarse mutuamente.
      const results = await Promise.all([
        request(app)
          .patch(`/admin/collaborators/${secondAdmin.collaboratorId}/deactivate`)
          .set('Authorization', `Bearer ${firstToken}`)
          .timeout({ deadline: 10000 }),

        request(app)
          .patch(`/admin/collaborators/${firstAdmin.collaboratorId}/deactivate`)
          .set('Authorization', `Bearer ${secondToken}`)
          .timeout({ deadline: 10000 }),
      ]);

      const statuses = results.map((result) => result.status);

      console.log(
        'Desactivaciones concurrentes: HTTP',
        statuses.join(' / '),
      );

      assert.equal(
        statuses.filter((status) => status === 200).length,
        1,
      );

      assert.equal(
        statuses.filter((status) =>
          [401, 403, 409].includes(status),
        ).length,
        1,
      );

      const remainingAdmins = await readActiveAdmins();

      assert.equal(remainingAdmins.length, 1);

      console.log('Administradores activos restantes: 1');
      console.log('Proteccion concurrente del ultimo administrador: OK');
    } finally {
      // Restaurar las cuentas sin recuperar tokens revocados.
      const cleanupClient = await pool.connect();

      try {
        await cleanupClient.query('BEGIN');

        await cleanupClient.query(
          'LOCK TABLE usuarios, colaboradores, usuario_roles IN SHARE ROW EXCLUSIVE MODE',
        );

        await cleanupClient.query(
          `UPDATE colaboradores
           SET activo = TRUE,
               actualizado_en = NOW()
           WHERE id = ANY($1::bigint[])`,
          [adminIds],
        );

        await cleanupClient.query(
          `UPDATE usuarios
           SET activo = TRUE,
               token_version = token_version + 1,
               actualizado_en = NOW()
           WHERE colaborador_id = ANY($1::bigint[])`,
          [adminIds],
        );

        await cleanupClient.query('COMMIT');
      } catch (error) {
        await cleanupClient.query('ROLLBACK');
        throw error;
      } finally {
        cleanupClient.release();
      }

      assert.equal((await readActiveAdmins()).length, 4);

      console.log('Cuatro administradores de prueba restaurados: OK');
    }
  } finally {
    await pool.end();
  }
  },
);
