import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import { hashPassword } from '../services/password.service';
import { insertSyntheticDemo } from '../database/demo-fixtures';

export const RENDER_DEMO_MIGRATIONS = [
  '001_auth.sql', '002_offline_sync.sql', '003_complaints_audit.sql',
  '004_falcon_te_escucha.sql', '005_complaint_categories.sql',
  '006_technical_admin_catalogs.sql',
] as const;

export async function applyRenderDemoMigrations(
  readMigration: (file: string) => Promise<string>,
  execute: (sql: string, parameters?: string[]) => Promise<unknown>,
): Promise<void> {
  for (const file of RENDER_DEMO_MIGRATIONS) {
    await execute(await readMigration(file));
    await execute('INSERT INTO schema_migrations(nombre) VALUES ($1)', [file]);
  }
}

export function parseRenderDemoTarget(raw: string, expectedHost: string) {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('URL de PostgreSQL inválida'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.username || !url.password ||
      !/^[a-z0-9-]+\.[a-z0-9-]+-postgres\.render\.com$/i.test(url.hostname) ||
      url.hostname !== expectedHost.toLowerCase() || url.pathname !== '/falcon_render_demo' || url.hash ||
      [...url.searchParams.keys()].some((key) => key !== 'sslmode') || url.searchParams.getAll('sslmode').length > 1 ||
      (url.searchParams.has('sslmode') && url.searchParams.get('sslmode') !== 'require')) {
    throw new Error('Destino Render demo no autorizado');
  }
  return { host: url.hostname, port: url.port ? Number(url.port) : 5432, database: 'falcon_render_demo',
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password), ssl: { rejectUnauthorized: true as const } };
}

async function main() {
  if (process.env.FALCON_RENDER_INIT !== 'AUTORIZAR_DEMO') throw new Error('Autorización de demo ausente');
  const target = parseRenderDemoTarget(process.env.FALCON_RENDER_EXTERNAL_URL ?? '', process.env.FALCON_RENDER_EXPECTED_HOST ?? '');
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12 || password.length > 128) throw new Error('DEMO_PASSWORD inválida');
  const hash = await hashPassword(password);
  const client = new Client({ ...target, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    const identity = await client.query<{ name: string; encrypted: boolean }>('SELECT current_database() AS name, (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()) AS encrypted');
    if (identity.rows[0]?.name !== 'falcon_render_demo' || identity.rows[0]?.encrypted !== true) throw new Error('Conexión o TLS incorrectos');
    const tables = await client.query<{ count: string }>("SELECT count(*)::text AS count FROM pg_catalog.pg_tables WHERE schemaname='public'");
    if (tables.rows[0]?.count !== '0') throw new Error('La base no está vacía');
    await client.query('BEGIN');
    await client.query('CREATE TABLE schema_migrations (nombre TEXT PRIMARY KEY, aplicado_en TIMESTAMPTZ NOT NULL DEFAULT NOW())');
    await applyRenderDemoMigrations(
      (file) => readFile(path.resolve(__dirname, '../../migrations', file), 'utf8'),
      (sql, parameters) => client.query(sql, parameters),
    );
    await insertSyntheticDemo(client, hash);
    const verify = await client.query<{ migrations: string; users: string; news: string; complaints: string }>(`SELECT
      (SELECT count(*)::text FROM schema_migrations) AS migrations,
      (SELECT count(*)::text FROM usuarios) AS users, (SELECT count(*)::text FROM noticias) AS news,
      (SELECT count(*)::text FROM quejas) AS complaints`);
    if (JSON.stringify(verify.rows[0]) !== JSON.stringify({ migrations: String(RENDER_DEMO_MIGRATIONS.length), users: '1', news: '1', complaints: '1' })) throw new Error('Verificación de datos falló');
    await client.query('COMMIT');
    console.log('Inicialización demo: migraciones y datos sintéticos verificados');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { await client.end(); }
}

if (require.main === module) void main().catch(() => { console.error('Inicialización detenida: compruebe destino, TLS y que la base demo esté vacía'); process.exitCode = 1; });
