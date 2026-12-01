import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { Pool } from 'pg';
import { loadConfig } from '../src/config/env';
import { createModulesRepository } from '../src/repositories/modules.repository';

test('PostgreSQL: indicadores administrativos agregados y sin datos personales', { skip: process.env.RUN_ADMIN_DASHBOARD_TEST !== '1' }, async () => {
  const config = loadConfig();
  const name = process.env.FALCON_ADMIN_CREATED_DATABASE ?? '';
  if (config.nodeEnv !== 'test' || process.env.FALCON_ADMIN_ISOLATED !== 'AUTHORIZED' ||
      !/^falcon_admin_validation_[a-f0-9]{16}$/.test(name) || config.databaseUrl.database !== name ||
      config.databaseUrl.host !== '127.0.0.1' || config.databaseUrl.port !== 5432) throw new Error('Destino temporal no autorizado');
  const pool = new Pool(config.databaseUrl);
  try {
    assert.equal((await pool.query<{ name: string }>('SELECT current_database() AS name')).rows[0]?.name, name);
    for (const file of ['001_auth.sql', '002_offline_sync.sql', '003_complaints_audit.sql', '004_falcon_te_escucha.sql', '005_complaint_categories.sql']) {
      await pool.query(await readFile(path.resolve(__dirname, '../migrations', file), 'utf8'));
    }
    await pool.query("INSERT INTO colaboradores(id,numero_empleado,nombre) VALUES (1,'SYN01','Sintético')");
    await pool.query("INSERT INTO usuarios(id,colaborador_id,password_hash) VALUES (1,1,'$2synthetic')");
    const repo = createModulesRepository(pool);
    const actor = { userId: 1, collaboratorId: 1, employeeNumber: 'SYN01', name: 'Sintético', role: 'administrador' as const, tokenVersion: 0 };
    await repo.createNews({ title: 'Activa', body: 'Sintética' }, actor);
    const retired = await repo.createNews({ title: 'Retirada', body: 'Sintética' }, actor);
    await repo.deactivateNews(retired.id, actor);
    await pool.query(`INSERT INTO quejas(id,folio,categoria_id,estado_id,remitente_usuario_id,anonima,tipo,gravedad_reportada,gravedad,asunto,descripcion)
      SELECT '00000000-0000-4000-8000-000000000001','FLC-AAAA-1111', (SELECT id FROM categorias_queja WHERE codigo <> 'COMEDOR' ORDER BY id LIMIT 1),
      (SELECT id FROM estados_queja WHERE codigo='RECEIVED'),1,FALSE,'QUEJA','ALTA','ALTA','Sintético','Sintético'`);
    await pool.query(`INSERT INTO quejas(id,folio,categoria_id,estado_id,remitente_usuario_id,anonima,tipo,gravedad_reportada,gravedad,asunto,descripcion)
      SELECT '00000000-0000-4000-8000-000000000002','FLC-BBBB-2222', (SELECT id FROM categorias_queja WHERE codigo='COMEDOR'),
      (SELECT id FROM estados_queja WHERE codigo='CLOSED'),1,FALSE,'QUEJA','ALTA','ALTA','Sintético','Sintético'`);
    const result = await repo.getAdminDashboard();
    assert.deepEqual(result.news, { published: 1, retired: 1 });
    assert.equal(result.directory.active, 1);
    assert.equal(result.complaints.open, 1);
    assert.equal(result.complaints.total, 2);
    assert.equal(result.complaints.categories.reduce((n, item) => n + item.count, 0), 2);
    assert.equal(result.complaints.categories.find((item) => item.code === 'COMEDOR')?.count, 1);
    assert.equal(result.complaints.responseTime.averageMinutes, null);
    assert.equal(result.complaints.businessDeadline.provisional, true);
    assert.equal(result.complaints.businessDeadline.active, 1);
    assert.equal(result.complaints.businessDeadline.overdue + result.complaints.businessDeadline.within, 1);
    assert.equal(result.complaints.severity.high, 2);
    assert.equal(JSON.stringify(result).includes('Sintético'), false);
  } finally { await pool.end(); }
});
