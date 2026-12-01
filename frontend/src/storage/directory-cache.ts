import { projectDirectory } from '../features/directory/model';
import type { DirectoryEntry } from '../sync/types';

interface DirectoryTransaction {
  execAsync(sql: string): Promise<void>;
  getAllAsync<T>(sql: string): Promise<T[]>;
}

interface DirectoryDatabase {
  withExclusiveTransactionAsync(action: (transaction: DirectoryTransaction) => Promise<void>): Promise<void>;
}

/** Purga únicamente el directorio heredado; conserva perfil, noticias y outbox. */
export const migrateDirectoryCache = async (db: DirectoryDatabase): Promise<void> => {
  await db.withExclusiveTransactionAsync(async (transaction) => {
    const columns = await transaction.getAllAsync<{ name: string }>('PRAGMA table_info(directory_cache)');
    const actual = columns.map(({ name }) => name).sort();
    const expected = ['area', 'email', 'id', 'name', 'position'];
    if (JSON.stringify(actual) === JSON.stringify(expected)) return;
    await transaction.execAsync(`
      PRAGMA secure_delete = ON;
      DROP TABLE IF EXISTS directory_cache;
      CREATE TABLE directory_cache (
        id INTEGER PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        email TEXT,
        position TEXT,
        area TEXT
      );
    `);
  });
};

interface DirectoryWriter {
  runAsync(sql: string, ...params: (string | number | null)[]): Promise<unknown>;
}

/** El servidor envía un snapshot completo, aun cuando las noticias son incrementales. */
export const replaceDirectoryCache = async (transaction: DirectoryWriter, entries: DirectoryEntry[]): Promise<void> => {
  const safeEntries = projectDirectory(entries);
  await transaction.runAsync('DELETE FROM directory_cache');
  for (const entry of safeEntries) {
    await transaction.runAsync(
      `INSERT INTO directory_cache (id, name, email, position, area) VALUES (?, ?, ?, ?, ?)`,
      entry.id, entry.name, entry.email, entry.position, entry.area,
    );
  }
};
