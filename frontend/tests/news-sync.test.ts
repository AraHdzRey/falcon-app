import assert from 'node:assert/strict';
import test from 'node:test';
import { pullSyncChanges } from '../src/api/client';

test('sincronización acepta bajas incrementales y rechaza identificadores inválidos', async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://192.0.2.1:3000';
  let removed: unknown = ['00000000-0000-4000-8000-000000000001'];
  globalThis.fetch = async () => new Response(JSON.stringify({ serverVersion: 8, profile: {}, directory: [], news: [], removedNewsIds: removed }), { status: 200 });
  try {
    assert.deepEqual((await pullSyncChanges('synthetic-token', 7)).removedNewsIds, removed);
    removed = [123];
    await assert.rejects(pullSyncChanges('synthetic-token', 7), /sincronización inválida/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalUrl;
  }
});
