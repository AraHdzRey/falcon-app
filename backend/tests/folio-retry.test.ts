import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryFolioCollision } from '../src/repositories/folio-retry';
import { createModulesRepository } from '../src/repositories/modules.repository';
import type { Pool } from 'pg';

test('reintenta colisiones de folio y devuelve el nuevo folio', async () => {
  let attempts = 0;
  const folio = await retryFolioCollision(async () => {
    attempts += 1;
    if (attempts === 1) throw { code: '23505', constraint: 'quejas_folio_key' };
    return 'FLC-ABCD-2345';
  });
  assert.equal(attempts, 2);
  assert.equal(folio, 'FLC-ABCD-2345');
});

test('reintenta la transacción completa tras la colisión sin duplicar auditoría', async () => {
  const queries: string[] = [];
  let inserts = 0;
  let audits = 0;
  const client = {
    async query(sql: string) {
      queries.push(sql);
      if (sql.includes('INSERT INTO quejas')) {
        inserts += 1;
        if (inserts === 1) throw { code: '23505', constraint: 'quejas_folio_key' };
        return { rows: [{ createdAt: '2026-01-01' }] };
      }
      if (sql.includes('INSERT INTO auditoria')) audits += 1;
      if (sql.includes('SELECT id::int')) return { rows: [{ id: 1 }] };
      return { rows: [] };
    },
    release() {},
  };
  const repository = createModulesRepository({ connect: async () => client } as unknown as Pool);
  const result = await repository.createComplaint(
    { categoryCode: 'COMEDOR', type: 'QUEJA', severity: 'BAJA', subject: 'Asunto', description: 'Descripción' },
    { userId: 10, collaboratorId: 10, employeeNumber: 'DEMO', name: 'Demo', role: 'colaborador', tokenVersion: 0 },
  );
  assert.equal(result.status, 'ok');
  assert.equal(inserts, 2);
  assert.equal(queries.filter((sql) => sql === 'ROLLBACK').length, 1);
  assert.equal(queries.filter((sql) => sql === 'BEGIN').length, 2);
  assert.equal(queries.filter((sql) => sql === 'COMMIT').length, 1);
  assert.equal(audits, 1);
});

test('limita los intentos y no oculta errores de otras restricciones', async () => {
  let attempts = 0;
  const collision = { code: '23505', constraint: 'quejas_folio_key' };
  await assert.rejects(retryFolioCollision(async () => { attempts += 1; throw collision; }), (e) => e === collision);
  assert.equal(attempts, 3);
  attempts = 0;
  const other = { code: '23505', constraint: 'quejas_pkey' };
  await assert.rejects(retryFolioCollision(async () => { attempts += 1; throw other; }), (e) => e === other);
  assert.equal(attempts, 1);
});
