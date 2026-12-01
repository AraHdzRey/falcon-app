import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import type { Pool } from 'pg';
import request from 'supertest';
import { createApp } from '../src/app';
import { createModulesRepository } from '../src/repositories/modules.repository';
import { createTokenService } from '../src/services/token.service';
import type { AuthRepository, HealthRepository, SessionUser } from '../src/types/auth';
import type { AdminComplaintCategoryView } from '../src/types/modules';
import type { SyncRepository } from '../src/types/sync';

test('migración 006 actualiza el nombre visible de auditor a Administrador Técnico (TI) sin cambiar su código', async () => {
  const sql = await readFile(
    path.resolve(__dirname, '../migrations/006_technical_admin_catalogs.sql'),
    'utf8',
  );
  assert.match(sql, /UPDATE\s+roles/i);
  assert.match(sql, /SET\s+nombre\s*=\s*'Administrador Técnico \(TI\)'/i);
  assert.match(sql, /WHERE\s+codigo\s*=\s*'auditor'/i);
  assert.doesNotMatch(sql, /SET\s+codigo\s*=/i);
});

test('repositorio de catálogos registra auditoría COMPLAINT_CATEGORY_* e impide desactivar la última categoría activa', async () => {
  const queries: Array<{ sql: string; params: unknown[] | undefined }> = [];
  let activeCount = 2;

  const fakePool = {
    async connect() {
      return {
        async query(sql: string, params?: unknown[]) {
          queries.push({ sql, params });
          if (sql.includes('INSERT INTO categorias_queja')) {
            return {
              rows: [
                {
                  id: 12,
                  code: params?.[0],
                  name: params?.[1],
                  active: true,
                  createdAt: '2026-12-01T15:00:00.000Z',
                  updatedAt: '2026-12-01T15:00:00.000Z',
                },
              ],
            };
          }
          if (sql.includes('FROM categorias_queja') && sql.includes('WHERE id = $1')) {
            return {
              rows: [{ id: 12, code: 'SEGURIDAD_HIGIENE', name: 'Seguridad e higiene', active: true }],
            };
          }
          if (sql.includes('FROM categorias_queja WHERE activo = TRUE FOR UPDATE')) {
            return {
              rows: activeCount > 1 ? [{ id: 1 }, { id: 12 }] : [{ id: 12 }],
            };
          }
          if (sql.includes('UPDATE categorias_queja')) {
            return {
              rows: [
                {
                  id: 12,
                  code: 'SEGURIDAD_HIGIENE',
                  name: params?.[1],
                  active: params?.[2],
                  createdAt: '2026-12-01T15:00:00.000Z',
                  updatedAt: '2026-12-01T15:05:00.000Z',
                },
              ],
            };
          }
          return { rows: [] };
        },
        release() {},
      };
    },
    async query(sql: string) {
      queries.push({ sql, params: undefined });
      if (sql.includes('COUNT(*)::text AS total')) return { rows: [{ total: '1' }] };
      return { rows: [] };
    },
  } as unknown as Pool;

  const repo = createModulesRepository(fakePool);
  const tiUser: SessionUser = {
    userId: 6,
    collaboratorId: 6,
    employeeNumber: 'TI006',
    name: 'Andrea Salgado Reyes',
    role: 'auditor',
    tokenVersion: 0,
  };

  const created = await repo.createComplaintCategory(
    { code: 'SEGURIDAD_HIGIENE', name: 'Seguridad e higiene' },
    tiUser,
  );
  assert.equal(created.status, 'ok');
  const createAudit = queries.find(
    (entry) => entry.sql.includes('INSERT INTO auditoria_eventos') && entry.params?.[1] === 'COMPLAINT_CATEGORY_CREATED',
  );
  assert.ok(createAudit);
  assert.equal(createAudit.params?.[2], 6);
  assert.equal(createAudit.params?.[3], 'categoria_queja');
  assert.equal(createAudit.params?.[4], '12');
  assert.deepEqual(JSON.parse(String(createAudit.params?.[5])), {
    codigo: 'SEGURIDAD_HIGIENE',
    nombre: 'Seguridad e higiene',
    activo: true,
  });

  const updated = await repo.updateComplaintCategory(12, { active: false }, tiUser);
  assert.equal(updated.status, 'ok');
  const updateAudit = queries.find(
    (entry) => entry.sql.includes('INSERT INTO auditoria_eventos') && entry.params?.[1] === 'COMPLAINT_CATEGORY_UPDATED',
  );
  assert.ok(updateAudit);
  assert.equal(updateAudit.params?.[3], 'categoria_queja');
  assert.deepEqual(JSON.parse(String(updateAudit.params?.[5])), {
    codigo: 'SEGURIDAD_HIGIENE',
    nombre: 'Seguridad e higiene',
    activo: false,
  });

  activeCount = 1;
  const blockedLast = await repo.updateComplaintCategory(12, { active: false }, tiUser);
  assert.equal(blockedLast.status, 'last_active');

  await repo.listAudit(1, 10, 'technical');
  const auditSelect = queries.find((entry) => entry.sql.includes('FROM auditoria_eventos a'))?.sql ?? '';
  assert.match(auditSelect, /COMPLAINT_CATEGORY_CREATED/);
  assert.match(auditSelect, /COMPLAINT_CATEGORY_UPDATED/);
  assert.doesNotMatch(auditSelect, /COMPLAINT_CREATED|COMPLAINT_STATUS_CHANGED|COMPLAINT_REPORT_EXPORTED/);
});

test('endpoints de catálogos en caliente y bloqueo RBAC de TI006 sobre quejas y dashboard', async () => {
  const tiUser: SessionUser = {
    userId: 6,
    collaboratorId: 6,
    employeeNumber: 'TI006',
    name: 'Andrea Salgado Reyes',
    role: 'auditor',
    tokenVersion: 0,
  };
  let activeUser: SessionUser = tiUser;

  const categories: AdminComplaintCategoryView[] = [
    {
      id: 1,
      code: 'COMEDOR',
      name: 'Comedor',
      active: true,
      createdAt: '2026-11-30T12:00:00.000Z',
      updatedAt: '2026-11-30T12:00:00.000Z',
    },
  ];
  const auditEvents: Array<{
    id: string;
    event: string;
    entity: string;
    actorEmployeeNumber: string | null;
    entityId: string | null;
    details: Record<string, unknown>;
    createdAt: string;
  }> = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      event: 'COMPLAINT_CREATED',
      entity: 'complaint',
      actorEmployeeNumber: 'TI002',
      entityId: '10000000-0000-4000-8000-000000000001',
      details: { folio: 'FLC-SECRET-0001' },
      createdAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  const tokens = createTokenService('x'.repeat(64));
  const authRepository: AuthRepository = {
    async verifyCredentials() { return null; },
    async getSessionUser() { return activeUser; },
    async revokeSessions() {},
  };
  const healthRepository: HealthRepository = {
    async check() { return { database: 'falcon_test' }; },
  };
  const syncRepository = {
    async getChanges() { throw new Error('unused'); },
    async applyOperations() { return []; },
  } as unknown as SyncRepository;

  const realPoolStub = {
    async query() { return { rows: [] }; },
    async connect() { throw new Error('unused'); },
  } as unknown as Pool;
  const repoBase = createModulesRepository(realPoolStub);
  const modulesRepository = {
    ...repoBase,
    async listComplaintCategories() {
      return categories.filter((c) => c.active).map(({ code, name }) => ({ code, name }));
    },
    async listAllComplaintCategories() {
      return [...categories];
    },
    async createComplaintCategory(input: { code: string; name: string }, actor: SessionUser) {
      if (categories.some((c) => c.code === input.code)) return { status: 'conflict' as const };
      const created: AdminComplaintCategoryView = {
        id: categories.length + 1,
        code: input.code,
        name: input.name,
        active: true,
        createdAt: '2026-12-01T15:10:00.000Z',
        updatedAt: '2026-12-01T15:10:00.000Z',
      };
      categories.push(created);
      auditEvents.unshift({
        id: `bbbbbbbb-bbbb-4bbb-8bbb-${String(auditEvents.length + 1).padStart(12, '0')}`,
        event: 'COMPLAINT_CATEGORY_CREATED',
        entity: 'categoria_queja',
        actorEmployeeNumber: actor.employeeNumber,
        entityId: String(created.id),
        details: { codigo: created.code, nombre: created.name, activo: created.active },
        createdAt: created.createdAt,
      });
      return { status: 'ok' as const, value: created };
    },
    async updateComplaintCategory(id: number, input: { name?: string; active?: boolean }, actor: SessionUser) {
      const idx = categories.findIndex((c) => c.id === id);
      if (idx < 0) return { status: 'not_found' as const };
      const current = categories[idx]!;
      if (input.active === false && current.active && categories.filter((c) => c.active).length <= 1) {
        return { status: 'last_active' as const };
      }
      const updated: AdminComplaintCategoryView = {
        ...current,
        name: input.name ?? current.name,
        active: input.active ?? current.active,
        updatedAt: '2026-12-01T15:20:00.000Z',
      };
      categories[idx] = updated;
      auditEvents.unshift({
        id: `cccccccc-cccc-4ccc-8ccc-${String(auditEvents.length + 1).padStart(12, '0')}`,
        event: 'COMPLAINT_CATEGORY_UPDATED',
        entity: 'categoria_queja',
        actorEmployeeNumber: actor.employeeNumber,
        entityId: String(updated.id),
        details: { codigo: updated.code, nombre: updated.name, activo: updated.active },
        createdAt: updated.updatedAt,
      });
      return { status: 'ok' as const, value: updated };
    },
    async listAudit(_page: number, _pageSize: number, scope = 'technical') {
      const visible = scope === 'full'
        ? auditEvents
        : auditEvents.filter((item) => item.entity === 'categoria_queja');
      return { items: visible, total: visible.length };
    },
  };

  const app = createApp({
    authRepository,
    healthRepository,
    syncRepository,
    modulesRepository,
    tokens,
  });

  const token = tokens.sign({ userId: 6, tokenVersion: 0 });

  // TI006 bloqueado (403) en quejas, PDFs, dashboard y colaboradores
  for (const blockedPath of [
    '/admin/dashboard',
    '/admin/complaints',
    '/admin/complaints/10000000-0000-4000-8000-000000000001',
    '/admin/complaints/report.pdf',
    '/admin/complaints/10000000-0000-4000-8000-000000000001/report.pdf',
    '/admin/collaborators',
  ]) {
    const res = await request(app).get(blockedPath).set('Authorization', `Bearer ${token}`);
    assert.equal(res.status, 403, `Esperaba 403 para TI006 en ${blockedPath}`);
  }
  const patchBlocked = await request(app)
    .patch('/admin/complaints/10000000-0000-4000-8000-000000000001/status')
    .set('Authorization', `Bearer ${token}`)
    .send({ statusCode: 'UNDER_REVIEW' });
  assert.equal(patchBlocked.status, 403);

  // Gestión en caliente exclusiva de auditor (TI)
  activeUser = { ...tiUser, role: 'administrador' };
  const adminList = await request(app).get('/admin/complaint-categories').set('Authorization', `Bearer ${token}`);
  assert.equal(adminList.status, 200);
  const adminCreateDenied = await request(app)
    .post('/admin/complaint-categories')
    .set('Authorization', `Bearer ${token}`)
    .send({ code: 'NUEVA_CAT', name: 'Nueva' });
  assert.equal(adminCreateDenied.status, 403);

  activeUser = { ...tiUser, role: 'colaborador' };
  const colabListDenied = await request(app).get('/admin/complaint-categories').set('Authorization', `Bearer ${token}`);
  assert.equal(colabListDenied.status, 403);

  activeUser = tiUser;
  const badCode = await request(app)
    .post('/admin/complaint-categories')
    .set('Authorization', `Bearer ${token}`)
    .send({ code: 'seguridad_higiene', name: 'Seguridad' });
  assert.equal(badCode.status, 400);

  const createdRes = await request(app)
    .post('/admin/complaint-categories')
    .set('Authorization', `Bearer ${token}`)
    .send({ code: 'SEGURIDAD_HIGIENE', name: 'Seguridad e higiene' });
  assert.equal(createdRes.status, 201);
  assert.equal(createdRes.body.category.code, 'SEGURIDAD_HIGIENE');
  assert.equal(createdRes.body.category.active, true);

  const duplicateRes = await request(app)
    .post('/admin/complaint-categories')
    .set('Authorization', `Bearer ${token}`)
    .send({ code: 'SEGURIDAD_HIGIENE', name: 'Duplicada' });
  assert.equal(duplicateRes.status, 409);

  // Reflejo inmediato en GET /complaint-categories
  const publicCats = await request(app).get('/complaint-categories').set('Authorization', `Bearer ${token}`);
  assert.equal(publicCats.status, 200);
  assert.equal(publicCats.body.items.some((c: { code: string }) => c.code === 'SEGURIDAD_HIGIENE'), true);

  // Desactivar nueva categoría OK (aún queda COMEDOR activa)
  const deactivateSecond = await request(app)
    .patch(`/admin/complaint-categories/${createdRes.body.category.id}`)
    .set('Authorization', `Bearer ${token}`)
    .send({ active: false });
  assert.equal(deactivateSecond.status, 200);
  assert.equal(deactivateSecond.body.category.active, false);

  // Impedir desactivar la última categoría activa (id 1 = COMEDOR)
  const deactivateLast = await request(app)
    .patch('/admin/complaint-categories/1')
    .set('Authorization', `Bearer ${token}`)
    .send({ active: false });
  assert.equal(deactivateLast.status, 400);

  // Bitácora técnica muestra COMPLAINT_CATEGORY_* pero oculta COMPLAINT_CREATED
  const auditRes = await request(app).get('/admin/audit').set('Authorization', `Bearer ${token}`);
  assert.equal(auditRes.status, 200);
  const events = auditRes.body.items.map((item: { event: string }) => item.event);
  assert.ok(events.includes('COMPLAINT_CATEGORY_CREATED'));
  assert.ok(events.includes('COMPLAINT_CATEGORY_UPDATED'));
  assert.equal(events.includes('COMPLAINT_CREATED'), false);
});
