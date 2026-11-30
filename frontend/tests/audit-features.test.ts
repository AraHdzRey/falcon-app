import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchAuditEvents } from '../src/api/client';

const previousFetch = globalThis.fetch;
const previousUrl = process.env.EXPO_PUBLIC_API_URL;

afterEach(() => {
  globalThis.fetch = previousFetch;

  if (previousUrl === undefined) {
    delete process.env.EXPO_PUBLIC_API_URL;
  } else {
    process.env.EXPO_PUBLIC_API_URL = previousUrl;
  }
});

test('auditoría se consulta con token y paginación', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000';

  let requestedUrl = '';
  let authorization = '';

  globalThis.fetch = async (input, init) => {
    requestedUrl = String(input);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';

    return new Response(
      JSON.stringify({
        status: 'ok',
        items: [{
          id: 'event-1',
          event: 'LOGIN_SUCCESS',
          actorEmployeeNumber: 'TI001',
          entity: 'auth',
          entityId: 'internal-id',
          details: { secret: 'no-propagar' },
          createdAt: '2026-11-26T12:00:00Z',
        }],
        total: 12,
        page: 2,
        pageSize: 5,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  };

  const result = await fetchAuditEvents('token-de-prueba', 2, 5);

  assert.equal(
    requestedUrl,
    'http://192.168.1.20:3000/admin/audit?page=2&pageSize=5',
  );
  assert.equal(authorization, 'Bearer token-de-prueba');
  assert.equal(result.total, 12);
  assert.equal(result.page, 2);
  assert.equal(result.pageSize, 5);
  assert.deepEqual(result.items, [{
    id: 'event-1',
    event: 'LOGIN_SUCCESS',
    actorEmployeeNumber: 'TI001',
    entity: 'auth',
    createdAt: '2026-11-26T12:00:00Z',
  }]);

  assert.equal('details' in result.items[0], false);
  assert.equal('entityId' in result.items[0], false);
});

test('rechaza paginación inválida antes de consultar la API', async () => {
  let called = false;

  globalThis.fetch = async () => {
    called = true;
    throw new Error('No debe ejecutarse.');
  };

  await assert.rejects(
    fetchAuditEvents('token', 0, 10),
    /Paginación de auditoría inválida/,
  );

  await assert.rejects(
    fetchAuditEvents('token', 1, 101),
    /Paginación de auditoría inválida/,
  );

  assert.equal(called, false);
});

test('distingue sesión expirada y acceso prohibido', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000';

  for (const [status, message] of [
    [401, /sesión ha expirado/],
    [403, /No tienes permisos/],
  ] as const) {
    globalThis.fetch = async () => new Response(
      JSON.stringify({ status: 'error' }),
      { status },
    );

    await assert.rejects(fetchAuditEvents('token'), message);
  }
});

test('rechaza respuestas inválidas del servidor', async () => {
  process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000';

  globalThis.fetch = async () => new Response(
    JSON.stringify({
      status: 'ok',
      items: [{
        id: 'event-1',
        event: 'LOGIN_SUCCESS',
        entity: 'auth',
        createdAt: '2026-11-26T12:00:00Z',
      }],
      total: 1,
      page: 1,
      pageSize: 10,
    }),
    { status: 200 },
  );

  await assert.rejects(
    fetchAuditEvents('token'),
    /Evento de auditoría inválido/,
  );
});