import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canManageCollaborators, canViewAudit } from '../src/features/administration/access';

test('navegación reserva administración y auditoría a roles canónicos', () => {
  assert.equal(canManageCollaborators('administrador'), true);
  assert.equal(canViewAudit('administrador'), true);
  assert.equal(canManageCollaborators('auditor'), false);
  assert.equal(canViewAudit('auditor'), true);
  for (const role of ['ti', 'colaborador', 'editor_noticias', 'capital_humano']) {
    assert.equal(canManageCollaborators(role), false);
    assert.equal(canViewAudit(role), false);
  }
});
