import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import bcrypt from 'bcrypt';
import { Pool } from 'pg';
import request from 'supertest';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config/env';
import { createPostgresRepository } from '../src/repositories/postgres.repository';
import { createModulesRepository } from '../src/repositories/modules.repository';
import { createTokenService } from '../src/services/token.service';

test('validación real aislada de API, identidad y PDF',
  { skip: process.env.RUN_VALIDATION_API_004 !== '1', timeout: 180000 }, async () => {
    const config = loadConfig();
    const expected = process.env.FALCON_VALIDATION_CREATED_DATABASE;
    if (process.env.FALCON_TEMP_VALIDATION !== 'AUTHORIZED' || config.nodeEnv !== 'test' ||
        expected !== config.databaseUrl.database ||
        !/^falcon_validation_004(?:_[a-f0-9]{16})?$/.test(expected ?? '') ||
        config.databaseUrl.host !== '127.0.0.1' || config.databaseUrl.port !== 5432) {
      throw new Error('Destino de validación no autorizado');
    }
    const schema = `api_validation_${randomBytes(8).toString('hex')}`;
    const pool = new Pool({ ...config.databaseUrl, max: 1, options: `-c search_path=${schema}` });
    const check = async () => {
      const result = await pool.query<{ name: string }>('SELECT current_database() AS name');
      if (result.rows[0]?.name !== expected) throw new Error('Destino conectado incorrecto');
    };
    const write = async (sql: string, params: unknown[] = []) => {
      await check();
      return pool.query(sql, params);
    };
    const sql = (file: string) => readFile(path.resolve(__dirname, '../migrations', file), 'utf8');
    try {
      await check();
      await write(`CREATE SCHEMA "${schema}"`);
      await write(await sql('001_auth.sql'));
      await write(await sql('002_offline_sync.sql'));
      await write(await sql('003_complaints_audit.sql'));
      const password = randomBytes(24).toString('hex');
      const hash = await bcrypt.hash(password, 4);
      for (const [id, role] of [[1, 'colaborador'], [2, 'colaborador'], [3, 'administrador']] as const) {
        await write('INSERT INTO colaboradores (id, numero_empleado, nombre) VALUES ($1,$2,$3)', [id, `SYN${id}`, `Synthetic ${id}`]);
        await write('INSERT INTO usuarios (id, colaborador_id, password_hash) VALUES ($1,$1,$2)', [id, hash]);
        await write('INSERT INTO usuario_roles (usuario_id, rol_id, es_principal) SELECT $1,id,TRUE FROM roles WHERE codigo=$2', [id, role]);
      }
      await write("INSERT INTO categorias_queja (id,codigo,nombre) VALUES (100,'PROCESOS','Procesos')");
      await write("INSERT INTO estados_queja (id,codigo,nombre,orden) VALUES (100,'RECEIVED','Recibida',1)");
      await write(`INSERT INTO quejas (id,folio,categoria_id,estado_id,remitente_usuario_id,anonima,asunto,descripcion)
        VALUES ('00000000-0000-4000-8000-000000000001','FLC-AAAA-1111',100,100,NULL,TRUE,'Histórico','Sintético'),
               ('00000000-0000-4000-8000-000000000002','FLC-BBBB-2222',100,100,2,FALSE,'Histórico','Sintético')`);
      await write(await sql('004_falcon_te_escucha.sql'));
      const auth = createPostgresRepository(pool);
      const modules = createModulesRepository(pool);
      const app = createApp({ authRepository: auth, healthRepository: auth, syncRepository: auth,
        modulesRepository: modules, tokens: createTokenService(config.jwtSecret) });
      const login = async (employeeId: string) => {
        const result = await request(app).post('/auth/login').send({ employeeId, password });
        assert.equal(result.status, 200);
        return String(result.body.token);
      };
      const a = await login('SYN1');
      const b = await login('SYN2');
      const admin = await login('SYN3');
      const header = (token: string) => ({ Authorization: `Bearer ${token}` });
      const created = await request(app).post('/complaints').set(header(a)).send({
        type: 'QUEJA', categoryCode: 'PROCESOS', severity: 'ALTA', subject: 'Sintético',
        description: 'Prueba', remitenteUsuarioId: 2, userId: 2,
      });
      assert.equal(created.status, 201);
      const row = await pool.query('SELECT remitente_usuario_id FROM quejas WHERE id=$1', [created.body.complaint.id]);
      assert.equal(row.rows[0].remitente_usuario_id, '1');
      assert.equal((await request(app).get(`/complaints/track/${created.body.complaint.folio}`).set(header(b))).status, 404);
      assert.equal((await request(app).get('/admin/complaints').set(header(b))).status, 403);
      assert.equal((await request(app).get(`/admin/complaints/${created.body.complaint.id}/report.pdf`).set(header(b))).status, 403);
      const mine = await request(app).get('/complaints/mine').set(header(a));
      assert.equal(mine.status, 200);
      assert.equal(mine.body.items.length, 1);
      const list = await request(app).get('/admin/complaints').set(header(admin));
      assert.equal(list.status, 200);
      const historic = list.body.items.find((item: { folio: string }) => item.folio === 'FLC-AAAA-1111');
      assert.ok(historic);
      assert.equal(historic.submitter, null);
      assert.equal(historic.type, null);
      assert.equal(historic.severity, null);
      const updatedHistoric = await request(app).patch(`/admin/complaints/${historic.id}/status`)
        .set(header(admin)).send({ statusCode: 'UNDER_REVIEW' });
      assert.equal(updatedHistoric.status, 200);
      assert.equal(updatedHistoric.body.complaint.submitter, null);
      assert.equal(updatedHistoric.body.complaint.severity, null);
      const adminCreated = await request(app).post('/complaints').set(header(admin)).send({
        type: 'SUGERENCIA', categoryCode: 'PROCESOS', severity: 'MEDIA', subject: 'Administración', description: 'Sintético',
      });
      assert.equal(adminCreated.status, 201);
      const download = '/admin/complaints/report.pdf';
      assert.equal((await request(app).get(`${download}?ticket=stolen`)).status, 401);
      assert.equal((await request(app).get(download).set('Authorization', 'Bearer invalid')).status, 401);
      const pdf = await request(app).get(download).set(header(admin));
      assert.equal(pdf.status, 200);
      assert.match(pdf.headers['content-type'], /application\/pdf/);
      await write("UPDATE usuario_roles SET rol_id=(SELECT id FROM roles WHERE codigo='colaborador') WHERE usuario_id=3");
      assert.equal((await request(app).get(download).set(header(admin))).status, 403);
      await write("UPDATE usuario_roles SET rol_id=(SELECT id FROM roles WHERE codigo='administrador') WHERE usuario_id=3");
      await write('UPDATE usuarios SET activo=FALSE WHERE id=3');
      assert.equal((await request(app).get(download).set(header(admin))).status, 401);
      await write('UPDATE usuarios SET activo=TRUE WHERE id=3');
      await write('UPDATE usuarios SET token_version=token_version+1 WHERE id=3');
      assert.equal((await request(app).get(download).set(header(admin))).status, 401);
      console.log('Real API: JWT, aislamiento, históricos, PDF y revocación PASS');
    } finally {
      await pool.end();
    }
  });
