import assert from 'node:assert/strict';
import test from 'node:test';
import { getMe, listDirectory, login } from '../src/api/client';

test('login y directorio usan el contrato de la API y Bearer', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.EXPO_PUBLIC_API_URL;
  const calls: { url: string; init?: RequestInit }[] = [];
  process.env.EXPO_PUBLIC_API_URL = 'http://192.0.2.1:3000';
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    const user = { id: 1, collaboratorId: 1, employeeNumber: 'TEST01', name: 'Prueba', role: 'colaborador' };
    const body = url.endsWith('/auth/login') ? { token: 'synthetic-token', expiresIn: 60, user }
      : url.endsWith('/auth/me') ? { user } : { items: [{ id: 1, name: 'Prueba', email: null, position: null, area: null }] };
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  try {
    const session = await login(' test01 ', 'dummy');
    assert.equal((await getMe(session.token)).employeeNumber, 'TEST01');
    assert.equal((await listDirectory(session.token))[0].name, 'Prueba');
    assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { employeeId: 'TEST01', password: 'dummy' });
    assert.match(calls[0].url, /\/auth\/login$/);
    for (const call of calls.slice(1)) {
      assert.equal((call.init?.headers as Record<string, string>).Authorization, 'Bearer synthetic-token');
      assert.equal(call.url.includes('synthetic-token'), false);
    }
    assert.match(calls[2].url, /\/directory$/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalUrl;
  }
});
