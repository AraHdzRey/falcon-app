import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createPool } from '../src/config/database';
import { loadConfig } from '../src/config/env';

test('004 preserva históricos y exige identidad solo en inserciones nuevas',
  { skip: process.env.RUN_MIGRATION_004_TEST !== '1' }, async () => {
    const config = loadConfig();
    if (config.nodeEnv !== 'test' || process.env.FALCON_TEMP_VALIDATION !== 'AUTHORIZED' ||
        !/^falcon_validation_004(?:_[a-f0-9]{16})?$/.test(config.databaseUrl.database) ||
        config.databaseUrl.host !== '127.0.0.1' || config.databaseUrl.port !== 5432) {
      throw new Error('Validación temporal no autorizada o destino inválido');
    }
    const pool = createPool(config);
    const client = await pool.connect();
    const connected = await client.query<{ name: string }>('SELECT current_database() AS name');
    if (connected.rows[0]?.name !== config.databaseUrl.database) {
      client.release();
      await pool.end();
      throw new Error('La base conectada no coincide con la base temporal autorizada');
    }
    const schema = `migration_test_${randomUUID().replace(/-/g, '')}`;
    const sql = (name: string) => readFile(path.resolve(__dirname, '../migrations', name), 'utf8');
    const checked = async (query: string) => {
      const current = await client.query<{ name: string }>('SELECT current_database() AS name');
      if (current.rows[0]?.name !== config.databaseUrl.database) throw new Error('Destino temporal incorrecto');
      return client.query(query);
    };
    try {
      await checked('BEGIN');
      await checked(`CREATE SCHEMA "${schema}"`);
      await checked(`SET LOCAL search_path TO "${schema}"`);
      await checked(await sql('001_auth.sql'));
      await checked(await sql('002_offline_sync.sql'));
      await checked(await sql('003_complaints_audit.sql'));
      await checked("INSERT INTO colaboradores (id, numero_empleado, nombre) VALUES (1, 'TEST001', 'Prueba')");
      await checked("INSERT INTO usuarios (id, colaborador_id, password_hash) VALUES (1, 1, '$2test')");
      await checked("INSERT INTO categorias_queja (id, codigo, nombre) VALUES (100, 'SUGERENCIA', 'Sugerencia')");
      await checked("INSERT INTO estados_queja (id, codigo, nombre, orden) VALUES (100, 'RECEIVED', 'Recibida', 1)");
      await checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, remitente_usuario_id, anonima, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000001', 'FLC-AAAA-1111', 100, 100, NULL, TRUE, 'Anónima', 'Histórico'),
               ('00000000-0000-4000-8000-000000000002', 'FLC-BBBB-2222', 100, 100, 1, FALSE, 'Identificada', 'Histórico')`);
      await checked(`INSERT INTO auditoria_eventos (id, evento, entidad, entidad_id, actor_usuario_id)
        VALUES ('00000000-0000-4000-8000-000000000003', 'CREADA', 'complaint', '00000000-0000-4000-8000-000000000001', NULL),
               ('00000000-0000-4000-8000-000000000008', 'CREADA', 'complaint', '00000000-0000-4000-8000-000000000002', 1)`);
      const columns = 'id, folio, categoria_id, estado_id, remitente_usuario_id, anonima, asunto, descripcion, creado_en, actualizado_en, resuelto_en';
      const before = await client.query(`SELECT ${columns} FROM quejas ORDER BY id`);
      const auditBefore = await client.query('SELECT row_to_json(a)::text AS row FROM auditoria_eventos a ORDER BY id');
      await checked(await sql('004_falcon_te_escucha.sql'));
      const after = await client.query(`SELECT ${columns} FROM quejas ORDER BY id`);
      assert.equal(before.rows.length, 2);
      assert.deepEqual(after.rows, before.rows);
      assert.deepEqual((await client.query('SELECT row_to_json(a)::text AS row FROM auditoria_eventos a ORDER BY id')).rows, auditBefore.rows);
      const newFields = await client.query('SELECT tipo, gravedad_reportada, gravedad FROM quejas ORDER BY id');
      assert.deepEqual(newFields.rows, [
        { tipo: null, gravedad_reportada: null, gravedad: null },
        { tipo: null, gravedad_reportada: null, gravedad: null },
      ]);
      assert.equal(after.rows[0].remitente_usuario_id, null);
      assert.equal(after.rows[1].remitente_usuario_id, '1');
      await checked("UPDATE quejas SET asunto = 'Actualización permitida' WHERE anonima = TRUE");
      await checked("UPDATE quejas SET estado_id = (SELECT id FROM estados_queja WHERE codigo = 'UNDER_REVIEW') WHERE anonima = FALSE");
      await client.query('SAVEPOINT rejected_insert');
      await assert.rejects(checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, anonima, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000004', 'FLC-CCCC-3333', 100, 100, TRUE, 'Nueva', 'Rechazar')`));
      await client.query('ROLLBACK TO SAVEPOINT rejected_insert');
      await assert.rejects(checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, anonima, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000006', 'FLC-EEEE-6666', 100, 100, FALSE, 'Sin remitente', 'Rechazar')`));
      await client.query('ROLLBACK TO SAVEPOINT rejected_insert');
      await assert.rejects(checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, remitente_usuario_id, anonima, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000007', 'FLC-FFFF-7777', 100, 100, 1, FALSE, 'Sin clasificación', 'Rechazar')`));
      await client.query('ROLLBACK TO SAVEPOINT rejected_insert');
      await assert.rejects(checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, remitente_usuario_id, anonima, gravedad_reportada, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000009', 'FLC-GGGG-9999', 100, 100, 1, FALSE, 'MEDIA', 'Sin tipo', 'Rechazar')`));
      await client.query('ROLLBACK TO SAVEPOINT rejected_insert');
      await assert.rejects(checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, remitente_usuario_id, anonima, tipo, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000010', 'FLC-HHHH-1010', 100, 100, 1, FALSE, 'QUEJA', 'Sin gravedad', 'Rechazar')`));
      await client.query('ROLLBACK TO SAVEPOINT rejected_insert');
      await assert.rejects(checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, remitente_usuario_id, anonima, tipo, gravedad_reportada, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000011', 'FLC-IIII-1111', 100, 100, 999, FALSE, 'QUEJA', 'MEDIA', 'Remitente inexistente', 'Rechazar')`));
      await client.query('ROLLBACK TO SAVEPOINT rejected_insert');
      await checked(`INSERT INTO quejas (id, folio, categoria_id, estado_id, remitente_usuario_id, anonima, tipo, gravedad_reportada, asunto, descripcion)
        VALUES ('00000000-0000-4000-8000-000000000005', 'FLC-DDDD-4444', 100, 100, 1, FALSE, 'QUEJA', 'MEDIA', 'Nueva', 'Identificada')`);
    } finally {
      await client.query('ROLLBACK');
      client.release();
      await pool.end();
    }
  });
