import assert from 'node:assert/strict';
import test from 'node:test';
import { downloadWebPdf } from '../src/features/complaints/pdf-web';

test('PDF web usa Bearer, descarga Blob y libera URL temporal', async () => {
  const originalFetch = globalThis.fetch;
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  const originalTimer = globalThis.setTimeout;
  let clicked = false; let removed = false; let revoked = false;
  const link = { href: '', download: '', click: () => { clicked = true; }, remove: () => { removed = true; } };
  try {
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), 'https://demo.example/admin/complaints/report.pdf');
      assert.equal((init?.headers as Record<string, string>).Authorization, 'Bearer synthetic');
      return new Response('%PDF-synthetic', { headers: { 'content-type': 'application/pdf' } });
    };
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => link, body: { appendChild: () => undefined } } });
    URL.createObjectURL = () => 'blob:synthetic';
    URL.revokeObjectURL = (url) => { assert.equal(url, 'blob:synthetic'); revoked = true; };
    globalThis.setTimeout = ((fn: () => void) => { fn(); return 0; }) as typeof setTimeout;
    await downloadWebPdf('https://demo.example/admin/complaints/report.pdf', 'synthetic');
    assert.equal(link.href, 'blob:synthetic');
    assert.equal(clicked && removed && revoked, true);
    for (const status of [401, 403, 500]) {
      globalThis.fetch = async () => new Response('', { status });
      await assert.rejects(downloadWebPdf('https://demo.example/report.pdf', 'synthetic'));
    }
    globalThis.fetch = async () => new Response('not pdf', { headers: { 'content-type': 'text/html' } });
    await assert.rejects(downloadWebPdf('https://demo.example/report.pdf', 'synthetic'));
  } finally {
    globalThis.fetch = originalFetch; URL.createObjectURL = originalCreate; URL.revokeObjectURL = originalRevoke;
    globalThis.setTimeout = originalTimer;
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
