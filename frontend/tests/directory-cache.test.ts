import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { migrateDirectoryCache, replaceDirectoryCache } from '../src/storage/directory-cache';

test('SQLite purga directorio antiguo, conserva outbox y mantiene la nueva caché', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    sqlite.exec(`CREATE TABLE directory_cache (id INTEGER PRIMARY KEY, employee_id TEXT, name TEXT, role TEXT, updated_at TEXT);
      INSERT INTO directory_cache VALUES (1, 'NUMERO_PRIVADO', 'Persona', 'administrador', '2026');
      CREATE TABLE outbox (id TEXT PRIMARY KEY); INSERT INTO outbox VALUES ('operacion-conservada');`);
    const transaction = {
      execAsync: async (sql: string) => { sqlite.exec(sql); },
      getAllAsync: async <T>(sql: string) => sqlite.prepare(sql).all() as T[],
    };
    const db = { withExclusiveTransactionAsync: async (fn: (tx: typeof transaction) => Promise<void>) => {
      sqlite.exec('BEGIN'); try { await fn(transaction); sqlite.exec('COMMIT'); } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    } };
    await migrateDirectoryCache(db);
    const cols = sqlite.prepare('PRAGMA table_info(directory_cache)').all().map((column) => column.name);
    assert.deepEqual(cols, ['id', 'name', 'email', 'position', 'area']);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM directory_cache').get()?.n, 0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM outbox').get()?.n, 1);
    sqlite.exec("INSERT INTO directory_cache VALUES (2, 'Usuario', NULL, NULL, NULL)");
    await migrateDirectoryCache(db);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM directory_cache').get()?.n, 1);
  } finally { sqlite.close(); }
});


test('SQLite reemplaza snapshots, actualiza personas y retira cuentas desactivadas', async () => {
  const sqlite = new DatabaseSync(':memory:');
  try {
    sqlite.exec('CREATE TABLE directory_cache (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, position TEXT, area TEXT)');
    const transaction = { runAsync: async (sql: string, ...params: (string | number | null)[]) => sqlite.prepare(sql).run(...params) };
    const first = [
      { id: 1, name: 'Una', email: null, position: null, area: null },
      { id: 2, name: 'Otra', email: null, position: null, area: null },
    ];
    await replaceDirectoryCache(transaction, first);
    await replaceDirectoryCache(transaction, [{ ...first[0]!, name: 'Actualizada' }]);
    const rows = sqlite.prepare('SELECT * FROM directory_cache').all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.name, 'Actualizada');
    await assert.rejects(replaceDirectoryCache(transaction, [first[0]!, first[0]!]), /Directorio inválido/);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM directory_cache').get()?.n, 1);
  } finally { sqlite.close(); }
});
