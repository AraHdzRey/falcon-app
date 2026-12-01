import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import { createModulesRepository } from '../src/repositories/modules.repository';

test('repositorio incluye históricos anónimos y conserva valores desconocidos en la bandeja', async () => {
  const historical = {
    id: '00000000-0000-4000-8000-000000000001', folio: 'FLC-HIST-1234',
    type: null, categoryCode: 'OTRO', categoryName: 'Otro', reportedSeverity: null,
    severity: null, statusCode: 'RECEIVED', statusName: 'Recibida', anonymous: true,
    subject: 'Histórico', description: 'Histórico', followUpNote: null,
    createdAt: '2026-01-01', updatedAt: '2026-01-01', resolvedAt: null,
    submitterUserId: null, submitterEmployeeNumber: null, submitterName: null,
    submitterEmail: null, submitterArea: null, submitterPosition: null,
  };
  const queries: string[] = [];
  const pool = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('GROUP BY q.gravedad')) return { rows: [{ severity: null, total: '1' }] };
      if (sql.includes('GROUP BY eq.codigo')) return { rows: [{ status: 'RECEIVED', total: '1' }] };
      if (sql.includes('COUNT(*)')) return { rows: [{ total: '1' }] };
      return { rows: [historical] };
    },
  } as unknown as Pool;
  const result = await createModulesRepository(pool).listComplaints(1, 20);
  assert.equal(result.total, 1);
  assert.equal(result.items[0]?.anonymous, true);
  assert.equal(result.items[0]?.submitter, null);
  assert.equal(result.items[0]?.type, null);
  assert.equal(result.items[0]?.severity, null);
  assert.equal(result.summary.byStatus.RECEIVED, 1);
  assert.ok(queries.some((sql) => /LEFT JOIN usuarios u ON u\.id = q\.remitente_usuario_id/.test(sql)));
});
