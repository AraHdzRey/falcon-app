import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { loadConfig } from '../src/config/env';
import { parseRenderDemoTarget } from '../src/scripts/render-init';

test('configuración admite URL de base y conserva variables locales', () => {
  const original = { ...process.env };
  try {
    process.env.JWT_SECRET = 'x'.repeat(64);
    process.env.DB_PASSWORD = 'synthetic';
    process.env.NODE_ENV = 'test';
    delete process.env.DATABASE_URL;
    delete process.env.DB_SSL_MODE;
    process.env.DB_HOST = '127.0.0.1';
    process.env.DB_NAME = 'local_dummy';
    assert.equal(loadConfig().databaseUrl.database, 'local_dummy');
    process.env.DATABASE_URL = 'postgresql://dummy:p%40ss@db.example:5433/demo';
    process.env.DB_SSL_MODE = 'verify-full';
    assert.deepEqual(loadConfig().databaseUrl, { host: 'db.example', port: 5433, database: 'demo', user: 'dummy', password: 'p@ss', ssl: { rejectUnauthorized: true } });
    process.env.DATABASE_URL = 'https://invalid';
    assert.throws(() => loadConfig(), /DATABASE_URL/);
    process.env.DATABASE_URL = 'postgresql://dummy:p%40ss@db.example/demo?sslmode=disable';
    assert.throws(() => loadConfig(), /DATABASE_URL/);
    process.env.DB_SSL_MODE = 'unsafe';
    assert.throws(() => loadConfig(), /DB_SSL_MODE/);
  } finally { process.env = original; }
});

test('inicializador acepta solo el host Render confirmado y la base demo con TLS', () => {
  const host = 'dpg-synthetic.oregon-postgres.render.com';
  const target = parseRenderDemoTarget(`postgresql://dummy:synthetic@${host}/falcon_render_demo?sslmode=require`, host);
  assert.equal(target.database, 'falcon_render_demo');
  assert.deepEqual(target.ssl, { rejectUnauthorized: true });
  for (const url of [`postgresql://dummy:synthetic@${host}/falcon_db`, `postgresql://dummy:synthetic@${host}/falcon_test`,
    `postgresql://dummy:synthetic@${host}/falcon_render_demo?sslmode=disable`,
    'postgresql://dummy:synthetic@127.0.0.1/falcon_render_demo',
    'postgresql://dummy:synthetic@render.com.attacker.invalid/falcon_render_demo']) {
    assert.throws(() => parseRenderDemoTarget(url, host));
  }
  assert.throws(() => parseRenderDemoTarget(`postgresql://dummy:synthetic@${host}/falcon_render_demo`, 'different.oregon-postgres.render.com'));
});

test('seed Docker rechaza bases locales protegidas antes de conectar', () => {
  for (const name of ['falcon_db', 'falcon_test']) {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'src/scripts/seed-docker.ts'], {
      env: { ...process.env, NODE_ENV: 'development', DATABASE_URL: '', DB_SSL_MODE: 'disable',
        DB_HOST: '127.0.0.1', DB_PORT: '5432', DB_NAME: name, DB_USER: 'dummy', DB_PASSWORD: 'dummy',
        JWT_SECRET: 'x'.repeat(64), DEMO_PASSWORD: 'synthetic-only', FALCON_DOCKER_SEED: 'YES' },
      encoding: 'utf8', timeout: 15000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /No se pudo crear el seed sintético/);
  }
});
