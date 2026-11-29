import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import test from 'node:test';
import { Pool } from 'pg';
import { loadConfig } from '../src/config/env';
import { createModulesRepository } from '../src/repositories/modules.repository';
import { createPostgresRepository } from '../src/repositories/postgres.repository';
import type { SessionUser } from '../src/types/auth';

test('PostgreSQL: cortes consistentes, baja concurrente y conflicto offline',
  { skip: process.env.RUN_NEWS_ISOLATED !== '1', timeout: 90000 }, async () => {
    const config = loadConfig();
    const name = process.env.FALCON_NEWS_CREATED_DATABASE;
    if (config.nodeEnv !== 'test' || process.env.FALCON_NEWS_ISOLATED !== 'AUTHORIZED' ||
        !/^falcon_news_validation_[a-f0-9]{16}$/.test(name ?? '') ||
        config.databaseUrl.database !== name || config.databaseUrl.host !== '127.0.0.1' || config.databaseUrl.port !== 5432) {
      throw new Error('Destino temporal no autorizado');
    }
    const pool = new Pool(config.databaseUrl);
    try {
      const identity = await pool.query<{ name: string }>('SELECT current_database() AS name');
      assert.equal(identity.rows[0]?.name, name);
      for (const file of ['001_auth.sql', '002_offline_sync.sql', '003_complaints_audit.sql']) {
        await pool.query(await readFile(path.resolve(__dirname, '../migrations', file), 'utf8'));
      }
      await pool.query("INSERT INTO colaboradores(id,numero_empleado,nombre) VALUES (1,'SYN01','Sintético')");
      await pool.query("INSERT INTO usuarios(id,colaborador_id,password_hash) VALUES (1,1,'$2synthetic')");
      const actor: SessionUser = { userId: 1, collaboratorId: 1, employeeNumber: 'SYN01', name: 'Sintético', role: 'administrador', tokenVersion: 0 };
      const news = createModulesRepository(pool);
      const sync = createPostgresRepository(pool);
      const item = await news.createNews({ title: 'Sintético', body: 'Prueba' }, actor);
      const initial = await sync.getChanges(actor, 0);
      assert.equal(initial.serverVersion, item.version);
      assert.ok(initial.news.some((entry) => entry.id === item.id));

      const writer = await pool.connect();
      try {
        await writer.query('BEGIN');
        const state = await writer.query<{ version: string }>('UPDATE sync_state SET version=version+1 WHERE id=1 RETURNING version::text');
        const cutoff = Number(state.rows[0]!.version);
        await writer.query('UPDATE noticias SET activo=FALSE, version=$2 WHERE id=$1', [item.id, cutoff]);
        const during = await sync.getChanges(actor, initial.serverVersion);
        assert.equal(during.serverVersion, initial.serverVersion);
        assert.deepEqual(during.removedNewsIds, []);
        await writer.query('COMMIT');
        const after = await sync.getChanges(actor, during.serverVersion);
        assert.equal(after.serverVersion, cutoff);
        assert.deepEqual(after.removedNewsIds, [item.id]);
        assert.equal(after.news.some((entry) => entry.id === item.id), false);
      } finally { await writer.query('ROLLBACK'); writer.release(); }

      const racing = await news.createNews({ title: 'Corte', body: 'Sintético' }, actor);
      let releaseQueries!: () => void;
      let versionRead!: () => void;
      const gate = new Promise<void>((resolve) => { releaseQueries = resolve; });
      const ready = new Promise<void>((resolve) => { versionRead = resolve; });
      const guardedPool = { connect: async () => {
        const connection = await pool.connect();
        return new Proxy(connection, {
          get(target, property) {
            if (property === 'query') return async (...args: unknown[]) => {
              const sql = typeof args[0] === 'string' ? args[0] : '';
              if (sql.includes('FROM colaboradores AS c') || sql.includes('FROM noticias')) await gate;
              const result: unknown = await Reflect.apply(target.query, target, args);
              if (sql.includes('SELECT version::text FROM sync_state')) versionRead();
              return result;
            };
            const value: unknown = Reflect.get(target, property, target);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
      } } as unknown as Pool;
      const pendingSnapshot = createPostgresRepository(guardedPool).getChanges(actor, 0);
      await ready;
      const retired = await news.deactivateNews(racing.id, actor).finally(releaseQueries);
      assert.ok(retired);
      const snapshot = await pendingSnapshot;
      assert.ok(snapshot.serverVersion < retired.version);
      assert.ok(snapshot.news.some((entry) => entry.id === racing.id));
      const next = await sync.getChanges(actor, snapshot.serverVersion);
      assert.ok(next.removedNewsIds.includes(racing.id));

      const second = await news.createNews({ title: 'Concurrente', body: 'Sintético' }, actor);
      const pair = await Promise.all([news.deactivateNews(second.id, actor), news.deactivateNews(second.id, actor)]);
      assert.equal(pair.filter(Boolean).length, 1);
      const audit = await pool.query<{ count: string }>("SELECT count(*)::text AS count FROM auditoria_eventos WHERE evento='NEWS_DEACTIVATED' AND entidad_id=$1", [second.id]);
      assert.equal(audit.rows[0]?.count, '1');
      const operation = { id: randomUUID(), deviceId: randomUUID(), entity: 'news' as const, operation: 'upsert' as const,
        baseVersion: second.version, payload: { id: second.id, title: 'No reactivar', body: 'Pendiente' } };
      const [conflict] = await sync.applyOperations(actor, [operation]);
      assert.equal(conflict.status, 'conflict');
      assert.equal(conflict.removed, true);
      assert.equal(conflict.current, undefined);
      assert.equal(await news.updateNews(second.id, { title: 'No', body: 'No' }, actor), null);
      const last = await sync.getChanges(actor, second.version);
      assert.ok(last.removedNewsIds.includes(second.id));
      assert.equal(last.news.some((entry) => entry.id === second.id), false);
      const stored = await pool.query<{ active: boolean; version: string }>('SELECT activo AS active, version::text FROM noticias WHERE id=$1', [second.id]);
      assert.equal(stored.rows[0]?.active, false);
      assert.equal(Number(stored.rows[0]?.version), last.serverVersion);
    } finally { await pool.end(); }
  });
