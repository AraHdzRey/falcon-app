import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { removeRetiredNews } from '../src/storage/news-cache';

test('una baja elimina la copia SQLite pendiente y conserva otras noticias y el outbox', async () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec("CREATE TABLE news_cache(id TEXT PRIMARY KEY, pending INTEGER); CREATE TABLE outbox(id TEXT PRIMARY KEY); INSERT INTO news_cache VALUES ('retirada', 1), ('vigente', 0); INSERT INTO outbox VALUES ('retirada');");
    const writer = { runAsync: async (sql: string, id: string) => db.prepare(sql).run(id) };
    await removeRetiredNews(writer, ['retirada', 'retirada']);
    assert.deepEqual(db.prepare('SELECT id FROM news_cache').all().map((row) => row.id), ['vigente']);
    assert.equal(db.prepare('SELECT count(*) AS n FROM outbox').get()?.n, 1);
  } finally { db.close(); }
});
