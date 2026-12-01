import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createPool } from '../src/config/database';
import { loadConfig } from '../src/config/env';
import { assertSeedTarget } from '../src/database/safety';
import { runMigrations } from '../src/scripts/migrate';
import { runSeed } from '../src/scripts/seed-dev';

test('seed sintético real: integridad, idempotencia y conservación de cambios',
  { skip: process.env.RUN_PHASE10_SEED !== '1', timeout: 180000 }, async () => {
    const config = loadConfig();
    if (process.env.FALCON_SEED_VALIDATION !== 'AUTHORIZED') throw new Error('Validación temporal no autorizada');
    assertSeedTarget(config);
    const pool = createPool(config);
    try {
      const identity = await pool.query<{ name: string }>('SELECT current_database() AS name');
      assert.equal(identity.rows[0]?.name, process.env.FALCON_SEED_VALIDATION_DATABASE);
      const empty = await pool.query<{ n: string }>("SELECT COUNT(*)::text AS n FROM pg_catalog.pg_tables WHERE schemaname='public'");
      assert.equal(empty.rows[0]?.n, '0');
      await runMigrations();
      await runSeed();
      const counts = await pool.query<{ users: string; news: string; complaints: string; audit: string }>(`SELECT
        (SELECT COUNT(*)::text FROM usuarios) AS users,
        (SELECT COUNT(*)::text FROM noticias) AS news,
        (SELECT COUNT(*)::text FROM quejas) AS complaints,
        (SELECT COUNT(*)::text FROM auditoria_eventos) AS audit`);
      assert.deepEqual(counts.rows[0], { users: '20', news: '10', complaints: '20', audit: '15' });
      const problems = await pool.query<{ n: string }>(`SELECT (
        (SELECT COUNT(*) FROM quejas q LEFT JOIN usuarios u ON u.id=q.remitente_usuario_id WHERE u.id IS NULL OR q.anonima) +
        (SELECT COUNT(*) FROM noticias n LEFT JOIN usuarios u ON u.id=n.creado_por WHERE u.id IS NULL) +
        (SELECT COUNT(*) FROM auditoria_eventos a LEFT JOIN usuarios u ON u.id=a.actor_usuario_id WHERE u.id IS NULL) +
        (SELECT COUNT(*) FROM colaboradores WHERE correo NOT LIKE '%@example.test')
      )::text AS n`);
      assert.equal(problems.rows[0]?.n, '0');
      const categoryCoverage = await pool.query<{ n: string }>(`SELECT COUNT(DISTINCT c.codigo)::text AS n
        FROM quejas q JOIN categorias_queja c ON c.id=q.categoria_id
        WHERE c.codigo = ANY($1::text[])`, [[
        'COMEDOR', 'RESPONSABILIDAD_SOCIAL', 'SERVICIOS_INTERNOS', 'LIDERAZGO_TRATO', 'CONDICIONES_LABORALES',
      ]]);
      assert.equal(categoryCoverage.rows[0]?.n, '5');
      const author = await pool.query<{ employee: string }>(`SELECT c.numero_empleado AS employee
        FROM noticias n JOIN usuarios u ON u.id=n.creado_por JOIN colaboradores c ON c.id=u.colaborador_id
        WHERE n.id='20000000-0000-4000-8000-000000000003'`);
      assert.equal(author.rows[0]?.employee, 'TI011');
      const user = await pool.query<{ id: string }>("SELECT u.id::text AS id FROM usuarios u JOIN colaboradores c ON c.id=u.colaborador_id WHERE c.numero_empleado='TI002'");
      const userId = user.rows[0]?.id;
      assert.ok(userId);
      const client = await pool.connect();
      await client.query('BEGIN');
      try {
        await client.query('UPDATE usuarios SET token_version=7 WHERE id=$1', [userId]);
        await client.query('DELETE FROM usuario_roles WHERE usuario_id=$1', [userId]);
        await client.query("INSERT INTO usuario_roles (usuario_id,rol_id,es_principal) SELECT $1,id,TRUE FROM roles WHERE codigo='auditor'", [userId]);
        await client.query(`UPDATE quejas SET categoria_id=(SELECT id FROM categorias_queja WHERE codigo='PROCESOS')
          WHERE id='10000000-0000-4000-8000-000000000001'`);
        const next = await pool.query<{ version: string }>('UPDATE sync_state SET version=version+1 WHERE id=1 RETURNING version::text');
        await client.query("UPDATE noticias SET activo=FALSE, version=$1 WHERE id='20000000-0000-4000-8000-000000000001'", [next.rows[0]!.version]);
        await client.query('COMMIT');
      } catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
      const snapshot = async () => {
        const digest = createHash('sha256');
        for (const table of ['roles', 'colaboradores', 'usuarios', 'usuario_roles', 'categorias_queja', 'estados_queja', 'noticias', 'quejas', 'auditoria_eventos', 'sync_state']) {
          const rows = await pool.query<{ data: string }>(`SELECT COALESCE(jsonb_agg(to_jsonb(t) ORDER BY to_jsonb(t)::text), '[]'::jsonb)::text AS data FROM ${table} t`);
          digest.update(rows.rows[0]!.data);
        }
        const sequences = await pool.query<{ name: string; value: string | null }>(
          "SELECT sequencename AS name, last_value::text AS value FROM pg_sequences WHERE schemaname='public' ORDER BY sequencename",
        );
        digest.update(JSON.stringify(sequences.rows));
        return digest.digest('hex');
      };
      const before = await snapshot();
      await runSeed();
      assert.equal(await snapshot(), before, 'El segundo seed alteró datos existentes');
      const versions = await pool.query<{ version: string; maximum: string }>('SELECT (SELECT version::text FROM sync_state WHERE id=1) AS version, (SELECT MAX(version)::text FROM noticias) AS maximum');
      assert.equal(Number(versions.rows[0]!.version) >= Number(versions.rows[0]!.maximum), true);
      console.log('PHASE10: migrations, synthetic seed, referential integrity, idempotence including sequences, session and news preservation PASS');
    } finally { await pool.end(); }
  });
