import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcrypt';
import { Pool } from 'pg';
import request from 'supertest';
import { loadConfig } from '../src/config/env';
import { createApp } from '../src/app';
import { createPostgresRepository } from '../src/repositories/postgres.repository';
import { createModulesRepository } from '../src/repositories/modules.repository';
import { createTokenService } from '../src/services/token.service';

test('005 conserva históricos y habilita las cinco categorías en API y PDF', { skip: process.env.RUN_PHASE12_CATEGORIES !== '1', timeout: 180000 }, async () => {
  const config = loadConfig();
  const expected = process.env.FALCON_SEED_VALIDATION_DATABASE ?? '';
  if (process.env.FALCON_SEED_VALIDATION !== 'AUTHORIZED' || config.nodeEnv !== 'test' ||
      config.databaseUrl.host !== '127.0.0.1' || config.databaseUrl.port !== 5432 ||
      config.databaseUrl.database !== expected || !/^falcon_seed_validation_[a-f0-9]{16}$/.test(expected)) throw new Error('Destino temporal no autorizado');
  const schema = `phase12_${randomBytes(8).toString('hex')}`;
  const pool = new Pool({ ...config.databaseUrl, max: 1, options: `-c search_path=${schema}` });
  const checked = async (sql: string, params: unknown[] = []) => {
    const identity = await pool.query<{ name: string }>('SELECT current_database() AS name');
    assert.equal(identity.rows[0]?.name, expected);
    return pool.query(sql, params);
  };
  const file = (name: string) => readFile(path.resolve(__dirname, '../migrations', name), 'utf8');
  try {
    await checked(`CREATE SCHEMA "${schema}"`);
    for (const name of ['001_auth.sql', '002_offline_sync.sql', '003_complaints_audit.sql', '004_falcon_te_escucha.sql']) await checked(await file(name));
    const password = randomBytes(24).toString('hex');
    await checked("INSERT INTO colaboradores(id,numero_empleado,nombre) VALUES (1,'SYN001','Usuario sintético')");
    await checked('INSERT INTO usuarios(id,colaborador_id,password_hash) VALUES (1,1,$1)', [await bcrypt.hash(password, 4)]);
    await checked("INSERT INTO usuario_roles(usuario_id,rol_id,es_principal) SELECT 1,id,TRUE FROM roles WHERE codigo='administrador'");
    await checked(`INSERT INTO quejas(id,folio,categoria_id,estado_id,remitente_usuario_id,anonima,tipo,gravedad_reportada,asunto,descripcion)
      SELECT '00000000-0000-4000-8000-000000000001','FLC-AAAA-1111',c.id,e.id,1,FALSE,'QUEJA','BAJA','Histórico','Sintético'
      FROM categorias_queja c, estados_queja e WHERE c.codigo='PROCESOS' AND e.codigo='RECEIVED'`);
    const beforeCategories = (await checked('SELECT id,codigo,nombre,activo FROM categorias_queja ORDER BY id')).rows;
    const beforeReports = (await checked('SELECT * FROM quejas ORDER BY id')).rows;
    await checked(await file('005_complaint_categories.sql'));
    await checked(await file('005_complaint_categories.sql'));
    assert.deepEqual((await checked('SELECT id,codigo,nombre,activo FROM categorias_queja WHERE codigo = ANY($1::text[]) ORDER BY id', [beforeCategories.map((row) => row.codigo)])).rows, beforeCategories);
    assert.deepEqual((await checked('SELECT * FROM quejas ORDER BY id')).rows, beforeReports);
    const codes = ['COMEDOR','RESPONSABILIDAD_SOCIAL','SERVICIOS_INTERNOS','LIDERAZGO_TRATO','CONDICIONES_LABORALES'];
    assert.equal(Number((await checked('SELECT count(*) AS n FROM categorias_queja WHERE codigo = ANY($1::text[]) AND activo', [codes])).rows[0].n), 5);
    await checked('BEGIN');
    await checked("UPDATE categorias_queja SET nombre='Otro significado' WHERE codigo='COMEDOR'");
    await assert.rejects(checked(await file('005_complaint_categories.sql')), /código de categoría incompatible/);
    await pool.query('ROLLBACK');
    const auth = createPostgresRepository(pool);
    const app = createApp({ authRepository: auth, healthRepository: auth, syncRepository: auth,
      modulesRepository: createModulesRepository(pool), tokens: createTokenService(config.jwtSecret) });
    const login = await request(app).post('/auth/login').send({ employeeId: 'SYN001', password }).expect(200);
    const header = { Authorization: `Bearer ${login.body.token}` };
    const catalog = await request(app).get('/complaint-categories').set(header).expect(200);
    for (const code of codes) assert.ok(catalog.body.items.some((item: { code: string }) => item.code === code));
    for (const code of codes) {
      const created = await request(app).post('/complaints').set(header).send({ type: 'QUEJA', categoryCode: code, severity: 'BAJA', subject: 'Sintético', description: 'Prueba' }).expect(201);
      const filtered = await request(app).get(`/admin/complaints?category=${code}`).set(header).expect(200);
      assert.ok(filtered.body.items.some((item: { id: string; category: { code: string } }) => item.id === created.body.complaint.id && item.category.code === code));
      const pdf = await request(app).get(`/admin/complaints/${created.body.complaint.id}/report.pdf`).set(header).expect(200);
      assert.match(pdf.headers['content-type'], /application\/pdf/);
    }
    const historical = await request(app).get('/admin/complaints?category=PROCESOS').set(header).expect(200);
    assert.ok(historical.body.items.some((item: { category: { code: string } }) => item.category.code === 'PROCESOS'));
    console.log('PHASE12: historical IDs, API categories, filters and PDFs PASS');
  } finally { await pool.end(); }
});
