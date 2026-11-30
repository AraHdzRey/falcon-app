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
      for (const [id, role] of [[1, 'colaborador'], [2, 'colaborador'], [3, 'administrador'], [4, 'auditor']] as const) {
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
      process.env.FALCON_CORPORATE_EMAIL_DOMAINS = 'example.test';
      await write("UPDATE colaboradores SET correo='corporate@example.test' WHERE id=2");
      await write("UPDATE colaboradores SET correo='personal@private.test' WHERE id=4");
      const publicDirectory = await request(app).get('/directory').set(header(a)).expect(200);
      assert.equal(publicDirectory.body.items.length, 4);
      assert.equal(publicDirectory.body.items.find((person: { id: number }) => person.id === 2).email, 'corporate@example.test');
      assert.equal(publicDirectory.body.items.find((person: { id: number }) => person.id === 4).email, null);
      assert.equal((await request(app).get('/directory?search=personal@private.test').set(header(a))).body.items.length, 0);
      for (const person of publicDirectory.body.items) {
        assert.deepEqual(Object.keys(person).sort(), ['area', 'email', 'id', 'name', 'position']);
      }
      assert.equal((await request(app).get('/directory?search=SYN2').set(header(a))).body.items.length, 0);
      const syncDirectory = await request(app).get('/sync/changes?sinceVersion=0').set(header(b)).expect(200);
      assert.deepEqual(syncDirectory.body.directory, publicDirectory.body.items);
      const adminDirectory = await request(app).get('/admin/collaborators').set(header(admin)).expect(200);
      assert.ok(adminDirectory.body.items.some((person: { employeeNumber: string }) => person.employeeNumber === 'SYN2'));
      await write('UPDATE usuarios SET activo=FALSE WHERE id=2');
      const afterDeactivation = await request(app).get('/directory').set(header(a)).expect(200);
      assert.equal(afterDeactivation.body.items.some((person: { id: number }) => person.id === 2), false);
      const afterSync = await request(app).get('/sync/changes?sinceVersion=0').set(header(a)).expect(200);
      assert.equal(afterSync.body.directory.some((person: { id: number }) => person.id === 2), false);
      await write('UPDATE usuarios SET activo=TRUE WHERE id=2');
      console.log('DIRECTORY_PRIVACY: public fields, admin access, search, deactivation and sync PASS');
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
      const auditor = await login('SYN4');
      await write(`INSERT INTO auditoria_eventos (id, actor_usuario_id, evento, entidad, entidad_id, detalles)
        VALUES ('00000000-0000-4000-8000-000000000009',3,'CONFIDENTIAL_TEST','complaint','private-id', '{"private":"secret-fixture"}')`);
      const technicalAudit = await request(app).get('/admin/audit?pageSize=100&scope=full').set(header(auditor));
      assert.equal(technicalAudit.status, 200);
      assert.equal(technicalAudit.body.items.some((item: { event: string }) => item.event === 'CONFIDENTIAL_TEST'), false);
      assert.ok(technicalAudit.body.items.every((item: { actorEmployeeNumber: unknown; entityId: unknown; details: unknown }) =>
        item.actorEmployeeNumber === null && item.entityId === null && JSON.stringify(item.details) === '{}'));
      const fullAudit = await request(app).get('/admin/audit?pageSize=100').set(header(admin));
      assert.ok(fullAudit.body.items.some((item: { event: string }) => item.event === 'CONFIDENTIAL_TEST'));
      const changedRole = await request(app).put('/admin/collaborators/1').set(header(admin))
        .send({ name: 'Synthetic 1', email: null, position: null, area: null, role: 'auditor' });
      assert.equal(changedRole.status, 200);
      assert.equal((await request(app).get('/auth/me').set(header(a))).status, 401);
      assert.equal((await request(app).get('/admin/complaints').set(header(auditor))).status, 403);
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
      for (const id of [5, 6]) {
        await write('INSERT INTO colaboradores (id, numero_empleado, nombre) VALUES ($1,$2,$3)', [id, `SYN${id}`, `Synthetic ${id}`]);
        await write('INSERT INTO usuarios (id, colaborador_id, password_hash) VALUES ($1,$1,$2)', [id, hash]);
        await write("INSERT INTO usuario_roles (usuario_id, rol_id, es_principal) SELECT $1,id,TRUE FROM roles WHERE codigo='administrador'", [id]);
      }
      await write('UPDATE usuarios SET activo=FALSE WHERE id=3');
      const racePool = new Pool({ ...config.databaseUrl, max: 5, options: `-c search_path=${schema}` });
      try {
        const raceAuth = createPostgresRepository(racePool);
        const raceApp = createApp({ authRepository: raceAuth, healthRepository: raceAuth, syncRepository: raceAuth,
          modulesRepository: createModulesRepository(racePool), tokens: createTokenService(config.jwtSecret) });
        const loginRace = async (id: number) => {
          const result = await request(raceApp).post('/auth/login').send({ employeeId: `SYN${id}`, password });
          assert.equal(result.status, 200);
          return String(result.body.token);
        };
        const token5 = await loginRace(5);
        const token6 = await loginRace(6);
        const body = { name: 'Synthetic', email: null, position: null, area: null, role: 'colaborador' };
        const outcomes = await Promise.all([
          request(raceApp).put('/admin/collaborators/6').set(header(token5)).send(body),
          request(raceApp).put('/admin/collaborators/5').set(header(token6)).send(body),
        ]);
        assert.equal(outcomes.filter((result) => result.status === 200).length, 1);
        assert.ok(outcomes.every((result) => [200, 401, 403, 409].includes(result.status)));
        const active = await pool.query<{ n: string }>(`SELECT COUNT(*)::text AS n FROM usuarios u JOIN usuario_roles ur ON ur.usuario_id=u.id JOIN roles r ON r.id=ur.rol_id JOIN colaboradores c ON c.id=u.colaborador_id WHERE u.activo AND c.activo AND r.codigo='administrador'`);
        assert.equal(active.rows[0]?.n, '1');
        console.log('ARA_SECURITY: auditor redaction, JWT role revocation, concurrent last administrator PASS');
      } finally { await racePool.end(); }
      console.log('Real API: JWT, aislamiento, históricos, PDF y revocación PASS');
    } finally {
      await pool.end();
    }
  });
