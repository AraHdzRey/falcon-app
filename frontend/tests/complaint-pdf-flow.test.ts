import assert from 'node:assert/strict';
import { test } from 'node:test';
import { downloadAndSharePdf, PDF_RETENTION_MS, type PdfFlowAdapter } from '../src/features/complaints/pdf-flow';

test('descarga Bearer en caché privada, comparte y programa limpieza diferida', async () => {
  const calls: string[] = [];
  let cleanup: (() => void) | undefined;
  const adapter: PdfFlowAdapter = {
    cacheDirectory: 'file:///private-cache/', randomId: () => 'abc-123',
    download: async (url, uri, token) => {
      assert.equal(url, 'http://127.0.0.1:3000/admin/complaints/report.pdf');
      assert.equal(token, 'test-token');
      assert.equal(url.includes(token), false);
      calls.push(`download:${uri}`);
      return { status: 200, headers: { 'Content-Type': 'application/pdf' } };
    },
    share: async (uri) => { calls.push(`share:${uri}`); },
    remove: async (uri) => { calls.push(`remove:${uri}`); },
    schedule: (fn, delay) => { assert.equal(delay, PDF_RETENTION_MS); cleanup = fn; },
  };
  await downloadAndSharePdf(adapter, 'http://127.0.0.1:3000/admin/complaints/report.pdf', 'test-token');
  assert.equal(calls.length, 2);
  assert.ok(cleanup);
  cleanup();
  await Promise.resolve();
  assert.equal(calls.length, 3);
  assert.match(calls[2]!, /^remove:file:\/\/\/private-cache\/falcon-complaint-abc-123\.pdf$/);
});

test('fallos 401, 403, red y contenido no PDF eliminan el temporal sin compartir', async () => {
  for (const mode of ['401', '403', 'network', 'html'] as const) {
    let removed = 0;
    let shared = 0;
    const adapter: PdfFlowAdapter = {
      cacheDirectory: 'file:///private-cache/', randomId: () => 'abc',
      download: async () => {
        if (mode === 'network') throw new Error('network');
        return { status: mode === '401' ? 401 : mode === '403' ? 403 : 200,
          headers: { 'content-type': mode === 'html' ? 'text/html' : 'application/pdf' } };
      },
      share: async () => { shared += 1; },
      remove: async () => { removed += 1; },
      schedule: () => { throw new Error('No debe programar limpieza tras error'); },
    };
    await assert.rejects(downloadAndSharePdf(adapter, 'http://localhost/pdf', 'test-token'));
    assert.equal(removed, 1);
    assert.equal(shared, 0);
  }
});
