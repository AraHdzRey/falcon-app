import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSingleFlight } from '../src/features/complaints/single-flight';

test('evita solicitudes simultáneas duplicadas y permite actualizar al reconectar', async () => {
  const requests = createSingleFlight<number, string>();
  let calls = 0;
  let resolve!: (value: string) => void;
  const fetchPage = () => { calls += 1; return new Promise<string>((done) => { resolve = done; }); };
  const first = requests.run(1, fetchPage);
  assert.equal(requests.run(1, fetchPage), first);
  assert.equal(calls, 1);
  resolve('página 1');
  assert.equal(await first, 'página 1');
  requests.clear();
  const second = requests.run(1, fetchPage);
  assert.equal(calls, 2);
  resolve('actualizada');
  assert.equal(await second, 'actualizada');
});

test('un error de red no impide reintentar', async () => {
  const requests = createSingleFlight<number, string>();
  await assert.rejects(requests.run(1, async () => { throw new Error('red'); }));
  assert.equal(await requests.run(1, async () => 'recuperado'), 'recuperado');
});
