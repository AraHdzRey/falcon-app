import assert from 'node:assert/strict';
import test from 'node:test';
import { runSynchronization } from '../src/sync/engine.web';
import { clearWebDashboard, initializeDatabase, loadLocalDashboard, queueDemoNews } from '../src/storage/database.web';
import { createNewsOnline } from '../src/api/client';

test('Web usa la API en línea, aísla usuarios y descarta datos al perder conexión', async () => {
  const oldFetch = globalThis.fetch; const oldUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://192.0.2.1:3000';
  try {
    const profile = { id: 1, collaboratorId: 1, employeeNumber: 'SYN01', name: 'Demo', role: 'administrador' };
    await initializeDatabase(1);
    globalThis.fetch = async (url, init) => {
      assert.ok(String(url).endsWith('/sync/changes?sinceVersion=0'));
      assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer synthetic');
      return new Response(JSON.stringify({ serverVersion: 1, profile, directory: [], news: [], removedNewsIds: [] }), { status: 200 });
    };
    assert.equal((await runSynchronization('synthetic', 1, () => true)).serverVersion, 1);
    assert.equal((await loadLocalDashboard(1)).profile?.id, 1);
    globalThis.fetch = async () => { throw new Error('offline'); };
    await assert.rejects(runSynchronization('synthetic', 1, () => true));
    assert.equal((await loadLocalDashboard(1)).profile, null);
    await assert.rejects(queueDemoNews(1, 'a', 'b'));
    clearWebDashboard(1);
  } finally { globalThis.fetch = oldFetch; if (oldUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = oldUrl; }
});

test('publicación Web usa POST autenticado y no crea una cola offline', async () => {
  const oldFetch = globalThis.fetch; const oldUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://192.0.2.1:3000';
  try {
    globalThis.fetch = async (url, init) => {
      assert.ok(String(url).endsWith('/news')); assert.equal(init?.method, 'POST');
      assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer synthetic');
      return new Response(JSON.stringify({ news: { id: 'x', title: 'Titulo', body: 'Contenido', version: 1, updatedAt: '2026-01-01' } }), { status: 201 });
    };
    assert.equal((await createNewsOnline('synthetic', { title: 'Titulo', body: 'Contenido' })).pending, false);
  } finally { globalThis.fetch = oldFetch; if (oldUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = oldUrl; }
});


test('Web reemplaza directorio completo y elimina cuentas retiradas', async () => {
  const { applyOnlineSnapshot } = await import('../src/storage/database.web');
  const profile = { id: 11, collaboratorId: 1, employeeNumber: 'PROPIO', name: 'Demo', role: 'colaborador' };
  const person = { id: 2, name: 'Otro', email: null, position: null, area: null, employeeId: 'AJENO', role: 'auditor' };
  await initializeDatabase(11);
  await applyOnlineSnapshot(11, { serverVersion: 1, profile, directory: [person], news: [] });
  assert.doesNotMatch(JSON.stringify((await loadLocalDashboard(11)).directory), /AJENO|auditor/);
  await applyOnlineSnapshot(11, { serverVersion: 2, profile, directory: [], news: [] });
  assert.deepEqual((await loadLocalDashboard(11)).directory, []);
  await initializeDatabase(12);
  assert.deepEqual((await loadLocalDashboard(12)).directory, []);
  clearWebDashboard(11); clearWebDashboard(12);
});
