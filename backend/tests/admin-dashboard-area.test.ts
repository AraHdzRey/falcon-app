import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import request from 'supertest';
import { createApp } from '../src/app';
import { createModulesRepository } from '../src/repositories/modules.repository';
import { createTokenService } from '../src/services/token.service';
import type { AuthRepository, HealthRepository, SessionUser } from '../src/types/auth';
import type { ModulesRepository } from '../src/types/modules';
import type { SyncRepository } from '../src/types/sync';

test('getAdminDashboard consulta byArea con LEFT JOIN a usuarios/colaboradores y respaldo histórico', async () => {
  const executedSql: string[] = [];
  const fakePool = {
    async query(sql: string) {
      executedSql.push(sql);
      return {
        rows: [
          {
            newsPublished: 8,
            newsRetired: 2,
            directoryActive: 20,
            total: 5,
            asOf: new Date('2026-12-01T18:00:00.000Z'),
            activeCreatedAt: [new Date('2026-12-01T15:00:00.000Z')],
            categories: [{ code: 'COMEDOR', name: 'Comedor', count: 5 }],
            byArea: [
              { area: 'Operaciones', total: 3, active: 2, highOrCritical: 1 },
              { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 1 },
            ],
            open: 2,
            inProgress: 1,
            resolved: 1,
            closed: 1,
            low: 1,
            medium: 2,
            high: 1,
            critical: 1,
            unclassified: 0,
          },
        ],
      };
    },
  } as unknown as Pool;

  const repository = createModulesRepository(fakePool);
  const summary = await repository.getAdminDashboard();

  assert.equal(executedSql.length, 1);
  const sql = executedSql[0]!;
  assert.match(sql, /LEFT JOIN\s+usuarios\s+u\s+ON\s+q\.remitente_usuario_id\s*=\s*u\.id/i);
  assert.match(sql, /LEFT JOIN\s+colaboradores\s+c\s+ON\s+u\.colaborador_id\s*=\s*c\.id/i);
  assert.match(sql, /COALESCE\(NULLIF\(TRIM\(c\.area\),\s*''\),\s*'Sin área \/ Histórico'\)/i);
  assert.match(sql, /e\.codigo\s+IN\s*\('RECEIVED',\s*'UNDER_REVIEW'\)/i);
  assert.match(sql, /q\.gravedad\s+IN\s*\('ALTA',\s*'CRITICA'\)/i);
  assert.match(sql, /ORDER BY\s+a\.total\s+DESC,\s*a\.area\s+ASC/i);

  assert.deepEqual(summary.complaints.byArea, [
    { area: 'Operaciones', total: 3, active: 2, highOrCritical: 1 },
    { area: 'Sin área / Histórico', total: 2, active: 1, highOrCritical: 1 },
  ]);
});

test('GET /admin/dashboard y /openapi.json exponen byArea exclusivamente para administrador', async () => {
  const adminUser: SessionUser = {
    userId: 1,
    collaboratorId: 1,
    employeeNumber: 'TI001',
    name: 'Admin Demo',
    role: 'administrador',
    tokenVersion: 0,
  };
  let activeUser: SessionUser = adminUser;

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
  const modulesRepository = {
    async getAdminDashboard() {
      return {
        news: { published: 1, retired: 0 },
        directory: { active: 2 },
        complaints: {
          total: 4,
          categories: [{ code: 'COMEDOR', name: 'Comedor', count: 4 }],
          byArea: [
            { area: 'Calidad', total: 3, active: 2, highOrCritical: 1 },
            { area: 'Sin área / Histórico', total: 1, active: 1, highOrCritical: 0 },
          ],
          responseTime: { averageMinutes: null, sampleSize: 0 as const, definition: 'Sin datos' },
          businessDeadline: { provisional: true as const, active: 3, overdue: 0, within: 3, nextDueAt: null, asOf: '2026-12-01T18:00:00.000Z' },
          open: 2,
          inProgress: 1,
          resolved: 0,
          closed: 1,
          severity: { low: 1, medium: 2, high: 1, critical: 0, unclassified: 0 },
        },
      };
    },
  } as unknown as ModulesRepository;

  const app = createApp({
    authRepository,
    healthRepository,
    syncRepository,
    modulesRepository,
    tokens,
  });

  const token = tokens.sign({ userId: 1, tokenVersion: 0 });

  for (const role of ['colaborador', 'capital_humano', 'director', 'auditor', 'editor_noticias'] as const) {
    activeUser = { ...adminUser, role };
    const forbidden = await request(app).get('/admin/dashboard').set('Authorization', `Bearer ${token}`);
    assert.equal(forbidden.status, 403);
  }

  activeUser = adminUser;
  const okRes = await request(app).get('/admin/dashboard').set('Authorization', `Bearer ${token}`);
  assert.equal(okRes.status, 200);
  assert.deepEqual(okRes.body.summary.complaints.byArea, [
    { area: 'Calidad', total: 3, active: 2, highOrCritical: 1 },
    { area: 'Sin área / Histórico', total: 1, active: 1, highOrCritical: 0 },
  ]);

  const specRes = await request(app).get('/openapi.json');
  assert.equal(specRes.status, 200);
  const complaintsSchema =
    specRes.body.paths['/admin/dashboard'].get.responses['200'].content['application/json'].schema
      .properties.summary.properties.complaints;
  assert.ok(complaintsSchema.required.includes('byArea'));
  assert.deepEqual(complaintsSchema.properties.byArea.items.required, [
    'area',
    'total',
    'active',
    'highOrCritical',
  ]);
});
