import assert from 'node:assert/strict';
import test from 'node:test';
import { complaintNavigation } from '../src/features/complaints/navigation';

test('navegación del buzón separa bandeja administrativa y reportes propios', () => {
  assert.deepEqual(complaintNavigation('administrador'), {
    initial: 'bandeja', tabs: ['bandeja', 'nuevo', 'mis-casos'],
  });
  for (const role of ['colaborador', 'editor_noticias', 'capital_humano', 'TI', '']) {
    assert.deepEqual(complaintNavigation(role), { initial: 'nuevo', tabs: ['nuevo', 'mis-casos'] });
  }
});
