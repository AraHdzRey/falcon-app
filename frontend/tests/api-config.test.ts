import assert from 'node:assert/strict';
import test from 'node:test';
import { apiFetch, apiTimeoutMs, getMe, login, normalizeApiUrl } from '../src/api/client';

test('acepta HTTPS y direcciones HTTP privadas con puerto', () => {
  assert.equal(normalizeApiUrl(' https://falcon-api-demo.onrender.com/ '), 'https://falcon-api-demo.onrender.com');
  for (const url of ['http://10.0.0.1:3000', 'http://172.16.0.1:3000', 'http://172.31.255.255:65535', 'http://192.168.1.20:3000', 'http://127.0.0.1:3000']) assert.equal(normalizeApiUrl(url), url);
});

test('rechaza URL públicas HTTP, credenciales, rutas, puertos o dominios inválidos', () => {
  for (const url of [undefined, '', 'http://localhost:3000', 'http://8.8.8.8:3000', 'http://192.0.2.1:3000', 'http://172.32.0.1:3000', 'http://10.0.0.999:3000', 'http://10.0.0.1:0', 'http://10.0.0.1:65536', 'ftp://example.com', 'https://user:pass@example.com', 'https://example.com/a', 'https://example.com?x=1', 'https://example.com/#fragment', 'https://-bad.example', 'https://127.0.0.1', 'https://example.com:99999']) assert.throws(() => normalizeApiUrl(url));
});

test('elige y valida los tiempos para local y HTTPS', () => {
  assert.equal(apiTimeoutMs('http://10.0.0.1:3000', undefined), 5000);
  assert.equal(apiTimeoutMs('https://example.com', undefined), 75000);
  assert.equal(apiTimeoutMs('https://example.com', '120000'), 120000);
  for (const v of ['abc', '-1', '0', '999', '180001', '1.5']) assert.throws(() => apiTimeoutMs('https://example.com', v));
});

test('HTTPS conserva Bearer para sesión y no reintenta escrituras', async () => {
  const oldFetch = globalThis.fetch; const oldUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'https://falcon-api-demo.onrender.com';
  const seen: {url: string; authorization: string | null; method: string | undefined}[] = [];
  globalThis.fetch = async (input, init) => {
    seen.push({url: String(input), authorization: new Headers(init?.headers).get('Authorization'), method: init?.method});
    if (String(input).endsWith('/auth/login')) return Response.json({ token: 'test-token', expiresIn: 600, user: { id: 1 } });
    return Response.json({user: {id: 1}});
  };
  try {
    const session = await login('TI001', 'synthetic'); await getMe(session.token);
    assert.deepEqual(seen.map((x) => x.url), ['https://falcon-api-demo.onrender.com/auth/login', 'https://falcon-api-demo.onrender.com/auth/me']);
    assert.equal(seen[0]!.method, 'POST'); assert.equal(seen[1]!.authorization, 'Bearer test-token');
  } finally { globalThis.fetch = oldFetch; if (oldUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = oldUrl; }
});

test('timeout y error de conexión son claros y no reintentan POST', async () => {
  const oldFetch = globalThis.fetch; const oldTimeout = process.env.EXPO_PUBLIC_API_TIMEOUT_MS;
  process.env.EXPO_PUBLIC_API_TIMEOUT_MS = '1000'; let calls = 0;
  try {
    globalThis.fetch = async (_input, init) => { calls += 1; return new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), {once:true})); };
    await assert.rejects(apiFetch('https://example.com/test', {method:'POST'}), /tardó demasiado/); assert.equal(calls, 1);
    globalThis.fetch = async () => { throw new TypeError('network'); };
    await assert.rejects(apiFetch('https://example.com/test'), /No se pudo conectar/);
  } finally { globalThis.fetch = oldFetch; if (oldTimeout === undefined) delete process.env.EXPO_PUBLIC_API_TIMEOUT_MS; else process.env.EXPO_PUBLIC_API_TIMEOUT_MS = oldTimeout; }
});
