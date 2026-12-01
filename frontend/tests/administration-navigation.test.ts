import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canAccessTechnicalPanel,
  canManageCollaborators,
  canManageTechnicalCatalogs,
  canViewAudit,
} from '../src/features/administration/access';

test('navegación reserva administración, Panel Técnico TI y auditoría a roles canónicos', () => {
  assert.equal(canManageCollaborators('administrador'), true);
  assert.equal(canViewAudit('administrador'), true);
  assert.equal(canAccessTechnicalPanel('administrador'), false);
  assert.equal(canManageTechnicalCatalogs('administrador'), false);

  assert.equal(canManageCollaborators('auditor'), false);
  assert.equal(canViewAudit('auditor'), true);
  assert.equal(canAccessTechnicalPanel('auditor'), true);
  assert.equal(canManageTechnicalCatalogs('auditor'), true);

  for (const role of ['ti', 'colaborador', 'editor_noticias', 'capital_humano']) {
    assert.equal(canManageCollaborators(role), false);
    assert.equal(canViewAudit(role), false);
    assert.equal(canAccessTechnicalPanel(role), false);
    assert.equal(canManageTechnicalCatalogs(role), false);
  }
});
